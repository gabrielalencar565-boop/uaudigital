import { describe, expect, it } from "vitest";

import { buildTrail, cardSummary, cleanSteps, shiftDate, type StepRow } from "./onboarding";

const row = (position: number, due_on: string, action: StepRow["action"] = null, done_at: string | null = null): StepRow =>
  ({ id: `s${position}`, position, title: `Etapa ${position}`, who: "Time", due_on, action, done_at, assignee_id: null });

describe("trilha de onboarding", () => {
  it("põe em ordem, marca a etapa da vez, o atraso e o que o Fluxo já achou", () => {
    const rows = [row(3, "2026-12-31", "briefing"), row(1, "2026-12-28", null, "2026-12-28T12:00:00Z"), row(2, "2026-12-28", "cadastrar"), row(4, "2027-01-07", "planejamento")];
    const trail = buildTrail(rows, { cadastrar: true }, "2026-12-28", "2027-01-02");

    expect(trail).toMatchObject({ doneCount: 2, total: 4, day: 5, complete: false });
    expect(trail.steps.map((s) => s.position)).toEqual([1, 2, 3, 4]);
    expect(trail.steps[1]).toMatchObject({ done: true, auto: true });
    expect(trail.steps[2]).toMatchObject({ current: true, lateDays: 2 });
    expect(trail.steps[3]).toMatchObject({ current: false, lateDays: 0 });
  });

  it("não salva etapa sem nome nem prazo negativo", () => {
    expect(cleanSteps([
      { title: "  Reunião ", who: " Ana ", days: -3, action: null, assignee_id: "u1" },
      { title: "   ", who: "", days: 2, action: null },
      { title: "Fotos", who: "", days: Number.NaN, action: null },
    ])).toEqual([{ title: "Reunião", who: "Ana", days: 0, action: null, assignee_id: "u1" }, { title: "Fotos", who: "", days: 0, action: null, assignee_id: null }]);
  });
});

describe("cartão do cliente", () => {
  const card = (rows: StepRow[], today: string) => cardSummary(buildTrail(rows, {}, "2026-12-19", today));
  const rows = [row(1, "2026-12-19", null, "2026-12-19T12:00:00Z"), row(2, "2026-12-20"), row(3, "2026-12-22"), row(4, "2026-12-24"), row(5, "2026-12-29"), row(6, "2027-01-03")];

  it("em dia: diz quantos dias faltam para a próxima etapa e resume o resto", () => {
    const { badge, chips, more } = card(rows, "2026-12-19");
    expect(badge).toEqual({ label: "1 dia", tone: "soon" });
    expect(chips.map((c) => [c.label, c.tone])).toEqual([["Etapa 2", "soon"], ["Etapa 3", "next"], ["Etapa 4", "next"]]);
    expect(more).toBe(2);
  });

  it("atrasado: põe na frente o que venceu, com os dias", () => {
    const { badge, chips } = card(rows, "2026-12-23");
    expect(badge).toEqual({ label: "Atrasado", tone: "late" });
    expect(chips.map((c) => c.label)).toEqual(["Etapa 2 · 3 dias", "Etapa 3 · 1 dia", "Etapa 4"]);
  });

  it("tudo feito vira concluído", () => {
    expect(card([rows[0]], "2026-12-23")).toEqual({ badge: { label: "Concluído", tone: "ok" }, chips: [], more: 0 });
  });
});

describe("mudança da data de início", () => {
  it("anda os prazos para frente e para trás, virando o mês e o ano", () => {
    expect(shiftDate("2026-12-30", "2026-12-19", "2026-12-22")).toBe("2027-01-02");
    expect(shiftDate("2027-01-02", "2026-12-22", "2026-12-19")).toBe("2026-12-30");
  });
});

describe("prazo que começa na assinatura", () => {
  const rows = (signedAt: string | null) => [
    row(1, "2026-12-19", null, "2026-12-19T12:00:00Z"),
    row(2, "2026-12-22", "contrato", signedAt),
    row(3, "2026-12-22"),
    row(4, "2027-01-03"),
  ];

  it("sem assinatura, o que vem depois não tem data nem atrasa", () => {
    const trail = buildTrail(rows(null), {}, "2026-12-19", "2027-01-10");
    expect(trail.signature).toEqual({ signedOn: null, days: 15 });
    expect(trail.steps.map((s) => s.dueOn)).toEqual(["2026-12-19", "2026-12-22", null, null]);
    expect(trail.steps.map((s) => s.lateDays)).toEqual([0, 19, 0, 0]);
  });

  it("assinado, os dias passam a contar da data da assinatura", () => {
    // 02h UTC ainda é o dia anterior em São Paulo
    const trail = buildTrail(rows("2026-12-24T02:00:00Z"), {}, "2026-12-19", "2026-12-23");
    expect(trail.signature).toEqual({ signedOn: "2026-12-23", days: 15 });
    expect(trail.steps.slice(2).map((s) => [s.days, s.dueOn, s.daysLeft])).toEqual([[3, "2026-12-26", 3], [15, "2027-01-07", 15]]);
  });
});
