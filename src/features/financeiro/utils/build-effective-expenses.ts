import type { FinExpense } from "../hooks/use-financial-data";

/**
 * Build the effective list of expenses for a given month/year.
 *
 * Rules:
 * 1. Direct expenses for this month are always included.
 * 2. Recurring (non-installment) expenses carry over to the following months and years until they are ended. A recurring expense
 *    can have several versions (a raise creates a new version from the month it was edited): the month shows the latest version that
 *    starts on or before it; months of the first year before the first version keep showing the first one, as they always did
 *    (unless it was created with `starts_at_month`, which means it only starts at its month).
 * 3. Installment expenses carry over until all installments are done, even across years:
 *    - Created in month S (of year Y) with installment_current=C, installment_total=N
 *    - Appears in months S through S+(N-C), counting months straight through year ends (Dec → Jan)
 *    - Displayed installment_current = C + (months between S and the target month)
 *
 * A recurring expense with `ends_at_month` stops appearing from that month of that year on, including the following years.
 *
 * `allExpenses` includes installment and recurring rows from earlier years (see useFinAllExpenses).
 * Calculated copies carry `anchor_year`/`anchor_month`: where the row that really applies is stored.
 */
export function buildEffectiveExpenses(
  storedExpenses: FinExpense[],
  allExpenses: FinExpense[],
  targetMonth: number,
  targetYear: number,
): FinExpense[] {
  const directIds = new Set(storedExpenses.map((e) => e.id));
  const result = [...storedExpenses];
  const targetIndex = targetYear * 12 + (targetMonth - 1);

  // Recurring versions grouped by series
  const series = new Map<string, FinExpense[]>();

  allExpenses.forEach((e) => {
    if (e.is_recurring && !e.installment_total) {
      if (e.year > targetYear) return;
      const key = e.series_id ?? e.id;
      series.set(key, [...(series.get(key) ?? []), e]);
      return;
    }

    if (directIds.has(e.id)) return; // already included

    // Installment expenses → appear from the original month until the installments finish (months counted across years)
    if (e.installment_total && e.installment_current) {
      const originIndex = e.year * 12 + (e.month - 1);
      const lastIndex = originIndex + (e.installment_total - e.installment_current);

      if (targetIndex >= originIndex && targetIndex <= lastIndex) {
        result.push({
          ...e,
          month: targetMonth,
          year: targetYear,
          installment_current: e.installment_current + (targetIndex - originIndex),
          status: "pendente",
          paid_at: null,
          anchor_year: e.year,
          anchor_month: e.month,
        } as FinExpense);
      }
    }
  });

  series.forEach((versions) => {
    const index = (v: FinExpense) => v.year * 12 + (v.month - 1);
    const ordered = [...versions].sort((a, b) => index(a) - index(b));
    const [first] = ordered;
    const applying = [...ordered].reverse().find((v) => index(v) <= targetIndex)
      ?? (first.year === targetYear && !first.starts_at_month ? first : undefined);
    if (!applying) return; // ainda não começou: a recorrente foi cadastrada com "vale a partir de" num mês depois deste
    // encerrada num ano anterior: não volta no seguinte
    if (applying.year < targetYear && ordered.some((v) => v.year === applying.year && v.ends_at_month)) return;
    if (directIds.has(applying.id)) return; // the version stored in this very month is already in the list
    // another version stored in this month (stored rows were added above) already covers the series
    if (ordered.some((v) => directIds.has(v.id))) return;
    result.push({ ...applying, month: targetMonth, year: targetYear, status: "pendente", paid_at: null, anchor_year: applying.year, anchor_month: applying.month } as FinExpense);
  });

  // Recorrente encerrada: some a partir do mês de fim (vale o menor fim entre as versões dela); os meses antes seguem como estavam.
  const endOf = new Map<string, number>();
  [...storedExpenses, ...allExpenses].forEach((e) => {
    if (!e.is_recurring || e.installment_total || !e.ends_at_month || e.year !== targetYear) return;
    const key = e.series_id ?? e.id;
    endOf.set(key, Math.min(endOf.get(key) ?? 13, e.ends_at_month));
  });
  if (endOf.size === 0) return result;
  return result.flatMap((e) => {
    if (!e.is_recurring || e.installment_total) return [e];
    const end = endOf.get(e.series_id ?? e.id);
    if (end === undefined) return [e];
    return targetMonth < end ? [{ ...e, ends_at_month: end } as FinExpense] : [];
  });
}
