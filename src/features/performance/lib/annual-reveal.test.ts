import { describe, expect, it } from "vitest";
import { annualRankingYear, countdownParts, isAnnualRankingLocked } from "./annual-reveal";

const at = (iso: string) => new Date(`${iso}-03:00`);

describe("suspense do ranking anual", () => {
  it("fica trancado até 04/01/2027 às 20h", () => {
    expect(isAnnualRankingLocked(at("2026-12-14T10:00:00"))).toBe(true);
    expect(isAnnualRankingLocked(at("2027-01-04T19:59:59"))).toBe(true);
    expect(isAnnualRankingLocked(at("2027-01-04T20:00:00"))).toBe(false);
  });

  it("mantém 2026 como ano do ranking durante janeiro de 2027", () => {
    expect(annualRankingYear(at("2027-01-20T12:00:00"))).toBe(2026);
    expect(annualRankingYear(at("2027-02-01T12:00:00"))).toBe(2027);
    expect(isAnnualRankingLocked(at("2027-02-01T12:00:00"))).toBe(false);
  });

  it("conta o tempo que falta", () => {
    expect(countdownParts(at("2027-01-03T18:58:30"))).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 30 });
    expect(countdownParts(at("2027-01-05T00:00:00"))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
