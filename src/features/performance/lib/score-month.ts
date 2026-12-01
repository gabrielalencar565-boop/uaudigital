// Mês em que uma tarefa conta pontos: o mês da pontuação (reference_month) e, sem ele, o mês do prazo.
// É a mesma regra do banco (recompute_all_scores), que alimenta o Painel; o Relatório precisa usar a mesma.

/** Filtro `.or()` das tarefas que contam entre `start` e `end` (yyyy-MM-dd). */
export const scoreMonthFilter = (start: string, end: string) =>
  `and(reference_month.gte.${start},reference_month.lte.${end}),and(reference_month.is.null,due_date.gte.${start},due_date.lte.${end})`;

export function scoreMonthOf(task: { reference_month?: string | null; due_date?: string | null }): { year: number; month: number } | null {
  const [year, month] = (task.reference_month || task.due_date || "").split("-").map(Number);
  return year && month ? { year, month } : null;
}
