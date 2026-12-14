/** Suspense da confra: o ranking anual de 2026 fica trancado até a revelação. */
export const LOCKED_YEAR = 2026;
export const REVEAL_AT = new Date("2027-01-04T20:00:00-03:00");

/** Em janeiro de 2027 o "anual" ainda é o de 2026, que é o premiado na confra. */
export function annualRankingYear(now: Date) {
  const year = now.getFullYear();
  return year === LOCKED_YEAR + 1 && now.getMonth() === 0 ? LOCKED_YEAR : year;
}

export function isAnnualRankingLocked(now: Date) {
  return annualRankingYear(now) === LOCKED_YEAR && now.getTime() < REVEAL_AT.getTime();
}

export function countdownParts(now: Date) {
  const total = Math.max(0, Math.floor((REVEAL_AT.getTime() - now.getTime()) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
