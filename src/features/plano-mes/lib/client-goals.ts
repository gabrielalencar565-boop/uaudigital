// Metas do mês de vários clientes de uma vez, para o Meu Painel: quem precisa de atenção vem primeiro.
import { compareNames } from "@/lib/sort";
import type { MediaInsight, MetricSnapshot } from "@/features/resultados/lib/report-metrics";
import { monthProgress, type Goal, type MetricKey, type Numbers } from "./month-plan";

export type ClientInfo = { id: string; name: string; logo_url: string | null };
export type ClientPlanRow = { client_id: string; month: string; targets: Numbers | null };

export type ClientGoalState = "atras" | "sem_dados" | "sem_plano" | "sem_meta" | "no_ritmo" | "batida" | "a_comecar";

export type ClientGoalRow = {
  client: ClientInfo;
  state: ClientGoalState;
  /** mês da meta mostrada */
  month: string | null;
  goal: Goal | null;
  /** todas as metas do mês mostrado */
  goals: Goal[];
  /** metas de apoio atrasadas, quando a principal está bem */
  supportBehind: number;
};

const ORDER: ClientGoalState[] = ["atras", "sem_dados", "sem_plano", "sem_meta", "no_ritmo", "batida", "a_comecar"];

const hasTargets = (p: ClientPlanRow) => Object.keys(p.targets ?? {}).some((k) => k !== "corte");

export function buildClientGoalRows(
  clients: ClientInfo[],
  plans: ClientPlanRow[],
  snapshots: (MetricSnapshot & { client_id: string })[],
  media: (MediaInsight & { client_id: string })[],
  todayKey: string,
): ClientGoalRow[] {
  const current = `${todayKey.slice(0, 7)}-01`;

  const rows = clients.map((client): ClientGoalRow => {
    // o mês que está rodando vale mais; sem ele, mostra o próximo que já tem plano
    const mine = plans.filter((p) => p.client_id === client.id && p.month >= current).sort((a, b) => a.month.localeCompare(b.month));
    const plan = mine.find(hasTargets) ?? mine[0];
    if (!plan) return { client, state: "sem_plano", month: null, goal: null, goals: [], supportBehind: 0 };
    if (!hasTargets(plan)) return { client, state: "sem_meta", month: plan.month, goal: null, goals: [], supportBehind: 0 };

    const { goals } = monthProgress(
      plan.month,
      plan.targets!,
      snapshots.filter((s) => s.client_id === client.id),
      media.filter((m) => m.client_id === client.id),
      todayKey,
    );
    const goal = goals.find((g) => g.role === "principal") ?? goals[0];
    if (!goal) return { client, state: "sem_meta", month: plan.month, goal: null, goals: [], supportBehind: 0 };
    const state: ClientGoalState = goal.status === "nao_batida" ? "atras" : goal.status;
    return { client, state, month: plan.month, goal, goals, supportBehind: goals.filter((g) => g !== goal && g.status === "atras").length };
  });

  return rows.sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || compareNames(a.client.name, b.client.name));
}

export type GoalAlertLevel = "grave" | "atencao" | "sem_dados" | "sem_plano";
export type GoalAlert = ClientGoalRow & { level: GoalAlertLevel };

const LEVELS: GoalAlertLevel[] = ["grave", "atencao", "sem_dados", "sem_plano"];

export const SHORT_GOAL_LABEL: Record<MetricKey, string> = {
  posts_fortes: "Posts fortes",
  post_tipico: "Post típico",
  alcance: "Alcance",
  visualizacoes: "Visualizações",
  interacoes: "Interações",
  cliques: "Cliques na bio",
  seguidores: "Seguidores",
};

/** Quanto foi feito do que já deveria estar feito hoje (1 = em dia). */
const paceRatio = (goal: Goal) => (goal.current ?? 0) / (goal.target * (goal.pace || 1));
const isBehind = (goal: Goal) => goal.status === "atras" || goal.status === "nao_batida";
const worstRatio = (row: ClientGoalRow) => Math.min(1, ...row.goals.filter(isBehind).map(paceRatio));

/** Só o que falta, do mais grave ao mais leve, olhando todas as metas. */
export function buildGoalAlerts(rows: ClientGoalRow[]): GoalAlert[] {
  const alerts = rows.flatMap((row): GoalAlert[] => {
    // grave: alguma meta fez menos da metade do que já deveria ter feito
    if (row.goals.some(isBehind)) return [{ ...row, level: worstRatio(row) < 0.5 ? "grave" : "atencao" }];
    if (row.state === "sem_dados") return [{ ...row, level: "sem_dados" }];
    if (row.state === "sem_plano" || row.state === "sem_meta") return [{ ...row, level: "sem_plano" }];
    return [];
  });
  return alerts.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || worstRatio(a) - worstRatio(b) || compareNames(a.client.name, b.client.name));
}

/** Valor de uma meta em cada semana do mês até hoje, para o gráfico do detalhamento. */
export function weeklyValues(key: MetricKey, month: string, todayKey: string, cut: number, snapshots: MetricSnapshot[], media: MediaInsight[]) {
  const spDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
  const day = Number(todayKey.slice(8, 10));
  return Array.from({ length: Math.ceil(day / 7) }, (_, week) => {
    const inWeek = (date: string) => date.slice(0, 7) === month.slice(0, 7) && Math.ceil(Number(date.slice(8, 10)) / 7) === week + 1;
    const posts = media.filter((m) => m.posted_at && inWeek(spDay.format(new Date(m.posted_at))));
    if (key === "posts_fortes") return posts.filter((m) => (m.reach ?? 0) >= cut).length;
    if (key === "post_tipico") {
      const reach = posts.map((m) => m.reach ?? 0).sort((a, b) => a - b);
      return reach.length ? reach[Math.floor(reach.length / 2)] : 0;
    }
    const field = { alcance: "reach", visualizacoes: "views", interacoes: "total_interactions", cliques: "profile_link_taps", seguidores: "follower_delta" } as const;
    return snapshots.filter((s) => inWeek(s.snapshot_date)).reduce((total, s) => total + Number(s[field[key]] ?? 0), 0);
  });
}
