import { describe, expect, it } from "vitest";

import { planningStatus, weeklyGoals } from "./planning";

const on = (day: number, p01: number, p02 = 0, month0 = 0) => planningStatus({ today: new Date(2027, month0, day, 12), clients: 4, p01, p02 });

describe("metas de planejamento", () => {
  it("4 clientes, dia 7, entregou 1: atrasado, faltou 1", () => {
    expect(on(7, 1).alerts).toEqual([{ rule: "A2", level: "atrasado", message: "Atrasado: faltou 1 planejamento da semana 1." }]);
  });
  it("adiantou 3 na semana 1: sem alerta no dia 7 nem no dia 13", () => {
    expect(on(7, 3).alerts).toEqual([]);
    expect(on(13, 3).alerts).toEqual([]);
  });
  it("penúltimo dia útil da faixa avisa o que falta", () => {
    expect(on(5, 0).alerts[0]).toMatchObject({ rule: "A1", message: "Faltam 2 planejamentos para a meta da semana 1 (termina dia 6)." });
  });
  it("P01 aberto no prazo é crítico; com o dia 18 num domingo, já vale na sexta 16", () => {
    expect(on(18, 3).alerts[0]).toMatchObject({ rule: "A3", level: "critico" });
    expect(on(16, 3, 0, 3).alerts[0]).toMatchObject({ rule: "A3", message: "P01 não fechou: 3 de 4 clientes. Prazo era dia 16." });
  });
  it("dia 24 sem o mínimo de P02", () => {
    expect(on(22, 4, 1, 1).alerts.map((a) => a.rule)).not.toContain("A4");
    expect(on(25, 4, 1).alerts[0]).toMatchObject({ rule: "A4", message: "P02 adiantado abaixo do mínimo: 1 de 2." });
  });
  it("fora da tabela segue 50/30/20", () => {
    expect(weeklyGoals(12).slice(0, 3)).toEqual([6, 4, 2]);
  });
});
