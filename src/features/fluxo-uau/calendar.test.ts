import { describe, expect, it } from "vitest";

import { businessDaysLate, fixedDeadline, reportDays } from "./calendar";

const days = (list: Date[]) => list.map((d) => d.getDate());

describe("calendário do Fluxo UAU", () => {
  it("dia 18 num domingo: o prazo vai para a sexta, dia 16", () => {
    expect(fixedDeadline(2027, 3, 18).getDate()).toBe(16);
  });
  it("28 sábado e 29 domingo: relatório na segunda, dia 30", () => {
    expect(days(reportDays(2027, 7))).toEqual([30]);
  });
  it("28 sexta e 29 sábado: tudo no dia 28", () => {
    expect(days(reportDays(2027, 4))).toEqual([28]);
  });
  it("28 domingo e 29 segunda: dia 29", () => {
    expect(days(reportDays(2027, 1 + 1))).toEqual([29]);
  });
  it("prazo sexta, entrega segunda: 1 dia de atraso", () => {
    expect(businessDaysLate(new Date(2027, 0, 8), new Date(2027, 0, 11))).toBe(1);
  });
});
