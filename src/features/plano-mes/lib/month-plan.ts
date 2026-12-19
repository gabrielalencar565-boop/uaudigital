// Plano do mês: objetivo, entregas, metas e KPI de cada cliente, definidos antes do planejamento.
import { automaticMonthDate, monthKey, monthLabel, pickToReferenceMonth } from "@/features/gestao/lib/content-month";
import { computeSummary, postsWithin, resolveRange, type DateRange, type MediaInsight, type MetricSnapshot } from "@/features/resultados/lib/report-metrics";

/** A regra vale a partir deste mês; os anteriores já estavam planejados quando ela foi criada. */
export const PLAN_RULE_START = "2027-02-01";

export const OBJECTIVES = [
  { key: "servico", label: "Divulgar um serviço", kpi: "Alcance dos posts do tema", support: "Salvos e envios", example: "Divulgar mais as facetas e resinas" },
  { key: "contatos", label: "Gerar contatos", kpi: "Cliques no link da bio", support: "Visitas ao perfil", example: "Encher a agenda de avaliações" },
  { key: "seguidores", label: "Ganhar seguidores", kpi: "Novos seguidores", support: "Alcance da conta", example: "Ser mais conhecido na cidade" },
  { key: "engajar", label: "Engajar", kpi: "Interações a cada 100 pessoas alcançadas", support: "Comentários", example: "Fazer o público conversar mais" },
] as const;
export type ObjectiveType = (typeof OBJECTIVES)[number]["key"];

// Quanto cada meta sobe sobre o último período: realista e desafio.
export const METRICS = [
  // a principal: conta posts, então um post que viraliza não resolve a meta sozinho
  { key: "posts_fortes", label: "Posts que passaram do corte", realistic: 1.2, challenge: 1.5 },
  { key: "post_tipico", label: "Alcance de um post típico", realistic: 1.2, challenge: 1.5 },
  { key: "alcance", label: "Alcance da conta", realistic: 1.1, challenge: 1.25 },
  { key: "visualizacoes", label: "Visualizações", realistic: 1.1, challenge: 1.25 },
  { key: "interacoes", label: "Interações", realistic: 1.1, challenge: 1.25 },
  { key: "cliques", label: "Cliques no link da bio", realistic: 1.2, challenge: 1.5 },
  { key: "seguidores", label: "Novos seguidores", realistic: 1.1, challenge: 1.25 },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];
export type Level = "realistic" | "challenge";
/** `corte` é o alcance a partir do qual um post conta para a meta principal. */
export type Numbers = Partial<Record<MetricKey | "corte", number>>;

export const DEFAULT_CUT = 1000;
/** Um número redondo que seja pelo menos o dobro do alcance de um post típico. */
export const strongCut = (typical: number) => [200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((n) => n >= typical * 2) ?? 100000;
export const metricLabel = (key: MetricKey, cut = DEFAULT_CUT) =>
  key === "posts_fortes" ? `Posts que passaram de ${cut.toLocaleString("pt-BR")} contas` : METRICS.find((m) => m.key === key)!.label;

/** Metas de apoio sugeridas para cada tipo de objetivo. */
export const SUPPORT_BY_OBJECTIVE: Record<ObjectiveType, [MetricKey, MetricKey]> = {
  servico: ["post_tipico", "cliques"],
  contatos: ["cliques", "visualizacoes"],
  seguidores: ["seguidores", "alcance"],
  engajar: ["cliques", "post_tipico"],
};

export type Delivery = { quantity: number; label: string };

export type MonthPlan = {
  client_id: string;
  month: string;
  objective_type: ObjectiveType | null;
  objective: string | null;
  deliveries: Delivery[];
  targets: Numbers;
  baseline: Numbers;
  kpi_main: string | null;
  kpi_support: string | null;
  kpi_client: string | null;
  released_at: string | null;
};

export const isFilled = (plan: MonthPlan | null | undefined) => !!plan?.objective?.trim() && (plan.deliveries?.length ?? 0) > 0;

/** Mês bloqueado: a regra já vale, não há plano preenchido e nenhum admin liberou. */
export const isLocked = (month: string, plan: MonthPlan | null | undefined) => month >= PLAN_RULE_START && !isFilled(plan) && !plan?.released_at;

export const planTitle = (month: string) => `Plano de ${monthLabel(month).toLowerCase()}`;

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/**
 * Mês que uma tarefa de planejamento planeja. Vale o nome no título ("[Cliente] - Planejamento - Fevereiro"),
 * que é o que a equipe vê; o mês gravado na tarefa às vezes fica em outro ano.
 */
export function planMonthOfTask(task: { title: string; content_month?: string | null; due_date?: string | null; created_at?: string | null }): string | null {
  const name = task.title.match(/ - Planejamento - (\p{L}+)/u)?.[1]?.toLowerCase();
  const index = name ? MONTH_NAMES.indexOf(name) : -1;
  if (index >= 0) {
    // planeja-se com um mês de antecedência: o ano é o que deixa o mês mais perto do mês seguinte ao prazo
    const base = automaticMonthDate(task.due_date ?? task.created_at?.slice(0, 10), 1);
    return pickToReferenceMonth(String(index + 1), base) ?? monthKey(base.getFullYear(), base.getMonth());
  }
  return task.content_month ? `${task.content_month.slice(0, 7)}-01` : null;
}

/** Mês de um ciclo do Cronograma: o do meio dele (o ciclo pode começar no fim do mês anterior). */
export function planMonthOfCycle(cycleStartKey: string) {
  const middle = new Date(`${cycleStartKey}T12:00:00`);
  middle.setDate(middle.getDate() + 15);
  return monthKey(middle.getFullYear(), middle.getMonth());
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Soma os números de um período. O "post típico" é a mediana e só sai com pelo menos `minPosts`. */
function numbersIn(snapshots: MetricSnapshot[], media: MediaInsight[], range: DateRange, minPosts: number, cut = DEFAULT_CUT) {
  const summary = computeSummary(snapshots, media, range);
  const posts = postsWithin(media, range).filter((m) => m.content_type !== "story");
  const reaches = posts.map((m) => m.reach ?? 0).filter((r) => r > 0);
  const out: Numbers = {};
  if (reaches.length >= minPosts) out.post_tipico = median(reaches);
  if (posts.length) out.posts_fortes = reaches.filter((r) => r >= cut).length;
  if (summary.reach.days) out.alcance = summary.reach.value;
  if (summary.views.days) out.visualizacoes = summary.views.value;
  if (posts.length) out.interacoes = posts.reduce((sum, m) => sum + (m.total_interactions ?? (m.likes ?? 0) + (m.comments ?? 0) + (m.saves ?? 0) + (m.shares ?? 0)), 0);
  if (summary.linkTaps.days) out.cliques = summary.linkTaps.value;
  if (summary.newFollowers !== null) out.seguidores = summary.newFollowers;
  return { numbers: out, days: summary.reach.days };
}

/**
 * Ponto de partida das metas. Para um mês que já começou, são os 30 dias antes dele (senão o próprio mês
 * entraria na conta); para os próximos, os últimos 30 dias.
 */
export function baselineOf(snapshots: MetricSnapshot[], media: MediaInsight[], month?: string, todayKey = todayInBrazil()) {
  const started = !!month && month <= todayKey;
  const before = (days: number) => new Date(Date.parse(`${month}T12:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
  const range = resolveRange(started ? { kind: "custom", from: before(30), to: before(1) } : { kind: "preset", days: 30 });
  const typical = numbersIn(snapshots, media, range, 3).numbers.post_tipico;
  const cut = typical ? strongCut(typical) : DEFAULT_CUT;
  const result = numbersIn(snapshots, media, range, 3, cut);
  result.numbers.corte = cut;
  if (result.numbers.seguidores !== undefined) result.numbers.seguidores = Math.max(result.numbers.seguidores, 0);
  // as somas da conta só valem com o período quase inteiro coletado
  if (started && result.days < 20) {
    for (const key of ["alcance", "visualizacoes", "cliques", "seguidores"] as const) delete result.numbers[key];
  }
  return { ...result, beforeMonth: started };
}

export type GoalStatus = "batida" | "no_ritmo" | "atras" | "nao_batida" | "sem_dados" | "a_comecar";
export type Goal = { key: MetricKey; role: "principal" | "apoio" | null; label: string; target: number; current: number | null; status: GoalStatus; pace: number | null };

const todayInBrazil = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/**
 * Como cada meta está indo do dia 1 ao fim do mês. O ritmo é medido até o último dia com dados (e não até hoje),
 * para dados desatualizados não fazerem tudo parecer atrasado.
 */
export function monthProgress(month: string, targets: Numbers, snapshots: MetricSnapshot[], media: MediaInsight[], todayKey = todayInBrazil()) {
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const end = `${month.slice(0, 8)}${days}`;
  const phase = todayKey < month ? "a_comecar" : todayKey > end ? "encerrado" : "andando";
  const day = phase === "andando" ? Number(todayKey.slice(8, 10)) : phase === "encerrado" ? days : 0;

  const inMonth = snapshots.filter((r) => r.snapshot_date >= month && r.snapshot_date <= end && (r.reach ?? r.views) != null);
  const dataUntil = inMonth.length ? inMonth.map((r) => r.snapshot_date).sort().at(-1)! : null;
  const fraction = phase === "encerrado" ? 1 : dataUntil ? Number(dataUntil.slice(8, 10)) / days : 0;
  const numbers = phase === "a_comecar" ? {} : numbersIn(snapshots, media, resolveRange({ kind: "custom", from: month, to: end }), 1, targets.corte).numbers;

  const goals: Goal[] = METRICS.filter((m) => targets[m.key]).map((m) => {
    const target = targets[m.key]!;
    const current = numbers[m.key] ?? null;
    // o post típico não acumula ao longo do mês, então não tem "onde deveria estar hoje"
    const pace = m.key === "post_tipico" || phase !== "andando" || !fraction ? null : fraction;
    const status: GoalStatus =
      phase === "a_comecar" ? "a_comecar"
      : current === null ? "sem_dados"
      : current >= target ? "batida"
      : phase === "encerrado" ? "nao_batida"
      : pace !== null && current >= target * pace ? "no_ritmo"
      : "atras";
    const role = !targets.posts_fortes ? null : m.key === "posts_fortes" ? "principal" : "apoio";
    return { key: m.key, role, label: metricLabel(m.key, targets.corte), target, current, status, pace } as const;
  });

  return { phase, day, days, dataUntil, daysWithData: inMonth.length, goals } as const;
}

const step = (n: number) => (n < 100 ? 5 : n < 1000 ? 10 : n < 10000 ? 100 : 500);

/** Metas redondas, sempre acima do número atual. */
export function suggestTargets(baseline: Numbers, level: Level): Numbers {
  const out: Numbers = {};
  for (const metric of METRICS) {
    const now = baseline[metric.key];
    if (metric.key === "posts_fortes") {
      // são poucos posts: sem arredondar de cinco em cinco, e zero também é um ponto de partida
      if (now !== undefined) out.posts_fortes = Math.max(now + 1, Math.round(now * metric[level]));
      continue;
    }
    if (!now) continue;
    const raw = now * metric[level];
    let target = Math.round(raw / step(raw)) * step(raw);
    if (target <= now) target += step(raw);
    out[metric.key] = target;
  }
  return out;
}

export function shiftMonth(month: string, delta: number) {
  const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1);
  return monthKey(d.getFullYear(), d.getMonth());
}

/** Planeja-se com um mês de antecedência; antes da regra começar, abre já no primeiro mês que tem plano. */
export function defaultPlanningMonth(today = new Date()) {
  const next = shiftMonth(monthKey(today.getFullYear(), today.getMonth()), 1);
  return next > PLAN_RULE_START ? next : PLAN_RULE_START;
}

/**
 * O formulário de tarefa só pergunta o nome do mês e deduz o ano pelo prazo; por isso só dá para criar daqui
 * o planejamento de um mês próximo (deste até cinco depois do seguinte).
 */
export function canCreatePlanning(month: string, today = new Date()) {
  const current = monthKey(today.getFullYear(), today.getMonth());
  return month >= current && month <= shiftMonth(current, 6);
}
