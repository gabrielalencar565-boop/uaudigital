import { addDays, format } from "date-fns";

import { FLUXO_CONFIG } from "./config";

export function isBusinessDay(date: Date, feriados: string[] = FLUXO_CONFIG.feriados): boolean {
  const weekday = date.getDay();
  return weekday !== 0 && weekday !== 6 && !feriados.includes(format(date, "yyyy-MM-dd"));
}

/** O próprio dia, se for útil; senão o útil anterior (a "sexta anterior" dos prazos). */
export function previousBusinessDay(date: Date): Date {
  let day = date;
  while (!isBusinessDay(day)) day = addDays(day, -1);
  return day;
}

export function nextBusinessDay(date: Date): Date {
  let day = date;
  while (!isBusinessDay(day)) day = addDays(day, 1);
  return day;
}

export const fixedDeadline = (year: number, month0: number, day: number): Date => previousBusinessDay(new Date(year, month0, day));

const daysInMonth = (year: number, month0: number) => new Date(year, month0 + 1, 0).getDate();

/** Semana 1 a 5 pela faixa em que o dia cai. */
export const weekOfDay = (day: number): number => FLUXO_CONFIG.faixas.findIndex(([start, end]) => day >= start && day <= end) + 1;

export function weekRange(year: number, month0: number, week: number): { start: number; end: number } {
  const [start, end] = FLUXO_CONFIG.faixas[week - 1]!;
  return { start, end: Math.min(end, daysInMonth(year, month0)) };
}

export function businessDaysOfWeek(year: number, month0: number, week: number): number[] {
  const { start, end } = weekRange(year, month0, week);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i).filter((d) => isBusinessDay(new Date(year, month0, d)));
}

/** Regra do relatório: os dias úteis entre 28 e 29; se nenhum for, o próximo útil. */
export function reportDays(year: number, month0: number): Date[] {
  const days = FLUXO_CONFIG.prazos.relatorio.filter((d) => d <= daysInMonth(year, month0)).map((d) => new Date(year, month0, d));
  const useful = days.filter((d) => isBusinessDay(d));
  return useful.length ? useful : [nextBusinessDay(addDays(days[days.length - 1]!, 1))];
}

/** Dias úteis de atraso: fim de semana e feriado não contam. */
export function businessDaysLate(deadline: Date, delivered: Date): number {
  let count = 0;
  for (let day = addDays(deadline, 1); day <= delivered; day = addDays(day, 1)) if (isBusinessDay(day)) count++;
  return count;
}
