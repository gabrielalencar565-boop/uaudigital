export type StepAction = "cadastrar" | "contrato" | "briefing" | "acessos" | "planejamento" | "cronograma";

/**
 * O que o botão da etapa abre na página do cliente. Com `auto`, o Fluxo marca como feita sozinho
 * quando encontra o resultado lá, então a etapa não tem "Marcar como feito".
 */
export const ACTIONS: Record<StepAction, { label: string; button?: string; query?: string; auto?: boolean }> = {
  cadastrar: { label: "Cadastrar no Fluxo", auto: true },
  contrato: { label: "Assinatura do contrato (começa o prazo)", button: "Anexar contrato", query: "secao=documentos&anexar=contrato" },
  briefing: { label: "Anexar briefing", button: "Anexar briefing", query: "secao=documentos&anexar=briefing", auto: true },
  acessos: { label: "Conectar Instagram", button: "Conectar Instagram", query: "secao=configuracoes&ver=instagram", auto: true },
  planejamento: { label: "Definir plano do mês", button: "Definir plano", query: "secao=planejamento", auto: true },
  cronograma: { label: "Montar cronograma", button: "Montar cronograma", query: "secao=cronograma" },
};

export type TemplateStep = { title: string; who: string; days: number; action: StepAction | null; assignee_id?: string | null };

export const DEFAULT_STEPS: TemplateStep[] = [
  { title: "Boas-vindas", who: "Atendimento", days: 0, action: null },
  { title: "Enviar contrato", who: "Comercial", days: 1, action: null },
  { title: "Contrato assinado", who: "Cliente", days: 3, action: "contrato" },
  { title: "Cadastrar no Fluxo", who: "Atendimento", days: 0, action: "cadastrar" },
  { title: "Briefing", who: "Cliente", days: 3, action: "briefing" },
  { title: "Acessos", who: "Atendimento", days: 5, action: "acessos" },
  { title: "Reunião de planejamento", who: "Estratégia", days: 10, action: "planejamento" },
  { title: "Primeiro cronograma", who: "Social media", days: 15, action: "cronograma" },
];

/** Tira linhas sem nome e prazos que não fazem sentido antes de salvar. */
export const cleanSteps = (steps: TemplateStep[]): TemplateStep[] =>
  steps
    .map((s) => ({ title: s.title.trim(), who: s.who.trim(), days: Math.min(365, Math.max(0, Math.floor(s.days) || 0)), action: s.action, assignee_id: s.assignee_id ?? null }))
    .filter((s) => s.title);

export type StepRow = { id: string; position: number; title: string; who: string; due_on: string; action: StepAction | null; done_at: string | null; assignee_id: string | null };

const DAY = 86400000;
const toTime = (key: string) => Date.parse(`${key}T12:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY);

/** O prazo que fica `days` dias depois do início. */
export const addDays = (key: string, days: number) => new Date(toTime(key) + days * DAY).toISOString().slice(0, 10);

/** Mudou o início: cada prazo anda o mesmo tanto de dias. */
export const shiftDate = (key: string, from: string, to: string) => new Date(toTime(key) + toTime(to) - toTime(from)).toISOString().slice(0, 10);

export type TrailStep = StepRow & {
  done: boolean;
  /** concluída porque o Fluxo achou o cadastro, o arquivo ou o plano, sem ninguém marcar */
  auto: boolean;
  lateDays: number;
  /** dias contados do início ou, para o que vem depois dela, da assinatura do contrato */
  days: number;
  afterSignature: boolean;
  /** prazo de verdade; vazio enquanto o contrato não é assinado */
  dueOn: string | null;
  /** dias até o prazo; negativo quando já venceu */
  daysLeft: number | null;
  current: boolean;
};

export type Trail = ReturnType<typeof buildTrail>;

/** O dia (em São Paulo) de um carimbo de data e hora. */
export const dayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));

// no banco, `due_on` guarda início + dias; para o que vem depois da assinatura, os dias passam a contar dela
export function buildTrail(rows: StepRow[], found: Partial<Record<StepAction, boolean>>, startedOn: string, todayKey: string) {
  const ordered = [...rows].sort((a, b) => a.position - b.position);
  const signature = ordered.find((r) => r.action === "contrato");
  const signedOn = signature?.done_at ? dayOf(signature.done_at) : null;

  let currentTaken = false;
  const steps: TrailStep[] = ordered.map((row) => {
    const auto = !row.done_at && !!row.action && !!found[row.action];
    const done = !!row.done_at || auto;
    const current = !done && !currentTaken;
    if (current) currentTaken = true;
    const afterSignature = !!signature && row.position > signature.position;
    const days = daysBetween(startedOn, row.due_on);
    const from = afterSignature ? signedOn : startedOn;
    const dueOn = from ? addDays(from, days) : null;
    const daysLeft = dueOn ? daysBetween(todayKey, dueOn) : null;
    return { ...row, done, auto, current, days, afterSignature, dueOn, daysLeft, lateDays: done || daysLeft === null ? 0 : Math.max(0, -daysLeft) };
  });
  const doneCount = steps.filter((s) => s.done).length;
  return {
    steps,
    doneCount,
    total: steps.length,
    day: Math.max(0, daysBetween(startedOn, todayKey)),
    complete: steps.length > 0 && doneCount === steps.length,
    /** o prazo que começa na assinatura: quando assinou e quantos dias dura */
    signature: signature ? { signedOn, days: Math.max(0, ...steps.filter((s) => s.afterSignature).map((s) => s.days)) } : null,
  };
}

export type Tone = "late" | "soon" | "ok" | "next";

const days = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

/** O cartão da lista: o selo do prazo e o que ainda falta, com o que está atrasado na frente. */
export function cardSummary(trail: Trail) {
  const pending = trail.steps.filter((s) => !s.done);
  if (!pending.length) return { badge: { label: "Concluído", tone: "ok" as Tone }, chips: [], more: 0 };

  const late = pending.filter((s) => s.lateDays > 0);
  const dated = pending.flatMap((s) => (s.daysLeft === null ? [] : [s.daysLeft]));
  const nextDue = Math.min(...dated);
  const badge: { label: string; tone: Tone } = late.length
    ? { label: "Atrasado", tone: "late" }
    : !dated.length
      ? { label: "Aguardando assinatura", tone: "next" }
      : { label: nextDue === 0 ? "Vence hoje" : days(nextDue), tone: nextDue <= 2 ? "soon" : "ok" };

  const ordered = [...late, ...pending.filter((s) => !s.lateDays)];
  const chips = ordered.slice(0, 3).map((s, i) => ({
    id: s.id,
    label: s.lateDays ? `${s.title} · ${days(s.lateDays)}` : s.title,
    tone: (s.lateDays ? "late" : i === 0 && badge.tone === "soon" ? "soon" : "next") as Tone,
  }));
  return { badge, chips, more: ordered.length - chips.length };
}
