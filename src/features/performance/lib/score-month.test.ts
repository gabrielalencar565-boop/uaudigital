import { describe, expect, it } from "vitest";
import { scoreMonthFilter, scoreMonthOf } from "./score-month";

describe("mês da pontuação", () => {
  it("usa o mês da pontuação mesmo com prazo em outro mês", () => {
    expect(scoreMonthOf({ reference_month: "2026-12-01", due_date: "2026-11-26" })).toEqual({ year: 2026, month: 12 });
  });

  it("sem mês da pontuação, usa o mês do prazo", () => {
    expect(scoreMonthOf({ reference_month: null, due_date: "2026-11-26" })).toEqual({ year: 2026, month: 11 });
    expect(scoreMonthOf({})).toBeNull();
  });

  it("o prazo só vale no filtro quando não há mês da pontuação", () => {
    expect(scoreMonthFilter("2026-12-01", "2026-12-31")).toBe(
      "and(reference_month.gte.2026-12-01,reference_month.lte.2026-12-31),and(reference_month.is.null,due_date.gte.2026-12-01,due_date.lte.2026-12-31)",
    );
  });
});
