import { businessDaysOfWeek, fixedDeadline, previousBusinessDay, weekOfDay, weekRange } from "./calendar";
import { FLUXO_CONFIG } from "./config";

export type AlertLevel = "atencao" | "atrasado" | "critico";
export type PlanningAlert = { rule: "A1" | "A2" | "A3" | "A4"; level: AlertLevel; message: string };

const RANK: Record<AlertLevel, number> = { critico: 3, atrasado: 2, atencao: 1 };

/** Meta por semana. Fora da tabela: 50% / 30% / 20%, arredondando para cima no começo. */
export function weeklyGoals(clients: number): number[] {
  const table = FLUXO_CONFIG.metasPlanejamento[clients];
  if (table) return table;
  const w1 = Math.ceil(clients * 0.5);
  const w2 = Math.min(clients - w1, Math.ceil(clients * 0.3));
  const p02 = Math.min(1, clients);
  return [w1, w2, clients - w1 - w2, p02, Math.min(1, clients - p02)];
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const items = (n: number) => `${n} planejamento${n === 1 ? "" : "s"}`;

/**
 * Situação de uma social media no dia. `p01` e `p02` são os clientes com planejamento já enviado para revisão
 * (conteúdo do mês seguinte e do outro). A conta é acumulada: quem adiantou não leva alerta.
 */
export function planningStatus(input: { today: Date; clients: number; p01: number; p02: number }) {
  // fim de semana e feriado não disparam nada: vale o último dia útil
  const date = previousBusinessDay(input.today);
  const year = date.getFullYear();
  const month0 = date.getMonth();
  const day = date.getDate();
  const week = weekOfDay(day);
  const range = weekRange(year, month0, week);
  const goals = weeklyGoals(input.clients);
  const p02Min = Math.min(FLUXO_CONFIG.p02Minimo, input.clients);

  const advanced = week >= 4;
  const delivered = advanced ? input.p02 : input.p01;
  const goalUntil = (w: number) => (w >= 4 ? sum(goals.slice(3, w)) : sum(goals.slice(0, w)));
  const goal = goalUntil(week);

  const alerts: PlanningAlert[] = [];
  const p01Deadline = fixedDeadline(year, month0, FLUXO_CONFIG.prazos.p01);
  const p01Due = date >= p01Deadline;
  if (p01Due && input.p01 < input.clients) {
    alerts.push({ rule: "A3", level: "critico", message: `P01 não fechou: ${input.p01} de ${input.clients} clientes. Prazo era dia ${p01Deadline.getDate()}.` });
  }

  const p02Due = date >= fixedDeadline(year, month0, FLUXO_CONFIG.prazos.p02Minimo);
  if (p02Due && input.p02 < p02Min) {
    alerts.push({ rule: "A4", level: "atrasado", message: `P02 adiantado abaixo do mínimo: ${input.p02} de ${p02Min}.` });
  }

  // semana que já fechou dentro da mesma série (P01: semanas 1–3; P02: 4–5)
  const previous = week - 1;
  const sameSeries = advanced ? previous >= 4 && !p02Due : previous >= 1 && !p01Due;
  const late = sameSeries ? goalUntil(previous) - delivered : 0;
  if (late > 0) {
    alerts.push({ rule: "A2", level: "atrasado", message: `Atrasado: ${late === 1 ? "faltou" : "faltaram"} ${items(late)} da semana ${previous}.` });
  }

  const useful = businessDaysOfWeek(year, month0, week);
  const warnFrom = useful[useful.length - 2] ?? useful[0]!;
  const missing = goal - delivered;
  if (day >= warnFrom && missing > 0 && !(advanced ? p02Due : p01Due)) {
    alerts.push({ rule: "A1", level: "atencao", message: `${missing === 1 ? "Falta" : "Faltam"} ${items(missing)} para a meta da semana ${week} (termina dia ${range.end}).` });
  }

  alerts.sort((a, b) => RANK[b.level] - RANK[a.level]);
  return { week, range, advanced, goal, delivered, alerts };
}
