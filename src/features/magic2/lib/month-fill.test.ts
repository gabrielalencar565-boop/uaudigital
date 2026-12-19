import { describe, expect, it } from "vitest";

import { belongsToMonth, canFill, type FillClient } from "./month-fill";

const client: FillClient = {
  id: "c", is_active: true, is_freelancer_sentinel: false, participates_magic: true,
  contract_start: "2026-02-01", ended_at: null, paused_from: null, resumed_from: null,
};

describe("quem aparece no mês", () => {
  it("continua depois do prazo do contrato", () => {
    expect(belongsToMonth(client, "2027-06")).toBe(true);
  });

  it("sai a partir do mês em que foi encerrado", () => {
    const ended = { ...client, is_active: false, ended_at: "2027-03-01" };
    expect(belongsToMonth(ended, "2027-02")).toBe(true);
    expect(belongsToMonth(ended, "2027-03")).toBe(false);
  });

  it("fica de fora enquanto está pausado", () => {
    const paused = { ...client, paused_from: "2027-01-01", resumed_from: "2027-04-01" };
    expect(belongsToMonth(paused, "2027-02")).toBe(false);
    expect(belongsToMonth(paused, "2027-04")).toBe(true);
  });

  it("não entra antes de começar, sem participar ou inativo", () => {
    expect(belongsToMonth(client, "2026-01")).toBe(false);
    expect(belongsToMonth({ ...client, participates_magic: false }, "2027-01")).toBe(false);
    expect(belongsToMonth({ ...client, is_active: false }, "2027-01")).toBe(false);
  });

  it("só completa do ciclo atual até um ano à frente", () => {
    expect(canFill("2026-11", "2026-12")).toBe(false);
    expect(canFill("2026-12", "2026-12")).toBe(true);
    expect(canFill("2027-12", "2026-12")).toBe(true);
    expect(canFill("2028-01", "2026-12")).toBe(false);
  });
});
