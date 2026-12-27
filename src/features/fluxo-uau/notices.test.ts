import { describe, expect, it } from "vitest";

import { byUrgency, deadlineNotices, holidayNotice, publicationNotices, taskNotices, type Publication } from "./notices";

const day = (d: number, month0 = 0, year = 2027) => new Date(year, month0, d, 12);
const stage = (pct: number) => ({ done: Math.round(pct / 10), total: 10, pct });
const stages = (pct: number) => ({ captacao: stage(pct), edicao_videos: stage(pct), design: stage(pct), agendamento: stage(pct) });
const run = (d: number, pct: number) => deadlineNotices({ today: day(d), magicDay: 27, overallPct: pct, stages: stages(pct) });
const find = (d: number, pct: number, id: string) => run(d, pct).find((n) => n.id === id);

describe("avisos de prazo", () => {
  it("nada no começo do mês, nem com tudo pronto", () => {
    expect(run(4, 0)).toEqual([]);
    expect(run(27, 100)).toEqual([]);
  });
  it("captação: atenção no dia 15, grave no 18", () => {
    expect(find(15, 50, "captacao")?.level).toBe("atencao");
    expect(find(18, 50, "captacao")?.level).toBe("grave");
  });
  it("design atrasado quando a semana anterior não bateu 25%", () => {
    expect(find(7, 18, "design")).toMatchObject({ level: "atrasado", message: "Design em 18%. A semana 1 pedia 25%." });
    expect(find(7, 25, "design")).toBeUndefined();
  });
  it("dia 24 num domingo: o design vira grave na sexta 22", () => {
    expect(find(22, 90, "design")?.level).toBe("grave");
  });
});

describe("avisos de publicação", () => {
  const clients = new Map([["a", "Alfa"], ["b", "Beta"]]);
  const post = (client_id: string, publish_date: string, status = "aprovada", instagram_status = "not_published"): Publication => ({ client_id, publish_date, status, instagram_status });

  it("falha é grave e vem primeiro; sem aprovação para amanhã é atrasado; sem post vira buraco", () => {
    const list = byUrgency(publicationNotices(day(7), [post("a", "2027-01-08", "aguardando_aprovacao"), post("a", "2027-01-06", "aprovada", "failed"), post("b", "2027-01-02", "aprovada", "published")], clients));
    expect(list.map((n) => [n.id, n.level])).toEqual([["falha", "grave"], ["aprovacao", "atrasado"], ["buraco", "atencao"]]);
    expect(list[2]!.details).toEqual(["Beta"]);
  });
});

describe("avisos de tarefa e feriado", () => {
  it("vencidas e ajustes só da própria pessoa", () => {
    const list = taskNotices(day(7), [{ stage_current: "design", due_date: "2027-01-05", assignee_id: "eu" }, { stage_current: "alteracoes", due_date: null, assignee_id: "outro" }], "eu", "design");
    expect(list.map((n) => n.id)).toEqual(["vencidas"]);
  });
  it("avisa o feriado de 1º de janeiro", () => {
    expect(holidayNotice(day(29, 11, 2026))).toHaveLength(1);
    expect(holidayNotice(day(7))).toEqual([]);
  });
});
