import { describe, expect, it } from "vitest";

import { baselineOf, canCreatePlanning, defaultPlanningMonth, isLocked, monthProgress, planMonthOfCycle, strongCut, planMonthOfTask, planTitle, suggestTargets, type MonthPlan } from "./month-plan";

const plan = (extra: Partial<MonthPlan>) => ({ objective: null, deliveries: [], released_at: null, ...extra }) as MonthPlan;

describe("plano do mês", () => {
  it("usa o mês do título, com o ano perto do prazo, mesmo que o gravado esteja errado", () => {
    expect(planMonthOfTask({ title: "[Laylla] - Planejamento - Fevereiro", content_month: "2026-02-01", due_date: "2027-01-08" })).toBe("2027-02-01");
    expect(planMonthOfTask({ title: "[X] - Planejamento - Janeiro", content_month: "2027-01-01", due_date: "2026-11-20" })).toBe("2027-01-01");
    expect(planMonthOfTask({ title: "[X] - Planejamento - Março", due_date: "2027-02-10" })).toBe("2027-03-01");
  });

  it("sem o padrão no título, usa o mês gravado", () => {
    expect(planMonthOfTask({ title: "Ideias soltas", content_month: "2027-04-01" })).toBe("2027-04-01");
    expect(planMonthOfTask({ title: "Ideias soltas" })).toBeNull();
  });

  it("acha o mês de um ciclo que começa no mês anterior", () => {
    expect(planMonthOfCycle("2027-01-30")).toBe("2027-02-01");
    expect(planMonthOfCycle("2027-02-01")).toBe("2027-02-01");
    expect(planTitle("2027-02-01")).toBe("Plano de fevereiro de 2027");
  });

  it("só trava a partir de fevereiro e sem plano completo nem liberação", () => {
    expect(isLocked("2027-01-01", null)).toBe(false);
    expect(isLocked("2027-02-01", null)).toBe(true);
    expect(isLocked("2027-02-01", plan({ objective: "Facetas" }))).toBe(true);
    expect(isLocked("2027-02-01", plan({ objective: "Facetas", deliveries: [{ quantity: 4, label: "Reels" }] }))).toBe(false);
    expect(isLocked("2027-02-01", plan({ released_at: "2027-01-20T10:00:00Z" }))).toBe(false);
  });

  it("sugere metas redondas e sempre acima do número atual", () => {
    const now = { post_tipico: 366, alcance: 17698, visualizacoes: 37292, interacoes: 326, cliques: 29, seguidores: 43 };
    expect(suggestTargets(now, "realistic")).toEqual({ post_tipico: 440, alcance: 19500, visualizacoes: 41000, interacoes: 360, cliques: 35, seguidores: 45 });
    expect(suggestTargets(now, "challenge")).toMatchObject({ post_tipico: 550, alcance: 22000, cliques: 45 });
    expect(suggestTargets({ cliques: 2 }, "realistic")).toEqual({ cliques: 5 });
    expect(suggestTargets({}, "realistic")).toEqual({});
  });

  it("abre a aba no mês seguinte, nunca antes do primeiro mês com plano", () => {
    expect(defaultPlanningMonth(new Date(2026, 11, 19))).toBe("2027-02-01");
    expect(defaultPlanningMonth(new Date(2027, 11, 5))).toBe("2028-01-01");
  });

  it("só deixa criar o planejamento de um mês próximo", () => {
    const today = new Date(2026, 11, 19);
    expect(canCreatePlanning("2026-12-01", today)).toBe(true);
    expect(canCreatePlanning("2027-06-01", today)).toBe(true);
    expect(canCreatePlanning("2027-07-01", today)).toBe(false);
    expect(canCreatePlanning("2026-11-01", today)).toBe(false);
  });

  it("acompanha as metas do dia 1 até o último dia com dados", () => {
    const day = (date: string, views: number) => ({
      snapshot_date: date, views, reach: views / 2, followers_count: null, profile_views: null,
      profile_link_taps: 1, follower_delta: 2, accounts_engaged: null, total_interactions: null,
    });
    const snapshots = [day("2027-01-31", 9999), ...Array.from({ length: 10 }, (_, i) => day(`2027-02-${String(i + 1).padStart(2, "0")}`, 2000))];
    const run = monthProgress("2027-02-01", { visualizacoes: 41000, cliques: 45, post_tipico: 440 }, snapshots, [], "2027-02-12");

    expect(run).toMatchObject({ phase: "andando", day: 12, days: 28, dataUntil: "2027-02-10" });
    // 20.000 em 10 dias de 28: acima de 41.000 × 10/28
    expect(run.goals.find((g) => g.key === "visualizacoes")).toMatchObject({ current: 20000, status: "no_ritmo" });
    expect(run.goals.find((g) => g.key === "cliques")).toMatchObject({ current: 10, status: "atras" });
    expect(run.goals.find((g) => g.key === "post_tipico")).toMatchObject({ current: null, status: "sem_dados", pace: null });
  });

  it("antes de começar não soma nada e depois de encerrado diz se bateu", () => {
    expect(monthProgress("2027-02-01", { visualizacoes: 100 }, [], [], "2026-12-19").goals[0]).toMatchObject({ status: "a_comecar", current: null });
    const snapshot = {
      snapshot_date: "2027-02-05", views: 150, reach: 80, followers_count: null, profile_views: null,
      profile_link_taps: null, follower_delta: null, accounts_engaged: null, total_interactions: null,
    };
    const closed = monthProgress("2027-02-01", { visualizacoes: 100, alcance: 100 }, [snapshot], [], "2027-03-02");
    expect(closed.goals.map((g) => g.status)).toEqual(["nao_batida", "batida"]);
  });

  it("a meta principal conta os posts acima do corte, com base no período antes do mês", () => {
    const post = (date: string, reach: number) =>
      ({ ig_media_id: date, content_type: "reel", posted_at: `${date}T15:00:00Z`, reach, total_interactions: 1 }) as never;
    const media = [post("2027-01-05", 300), post("2027-01-10", 400), post("2027-01-20", 1500), post("2027-02-03", 2000), post("2027-02-04", 100)];
    const start = baselineOf([], media, "2027-02-01", "2027-02-12");

    expect(strongCut(385)).toBe(1000);
    expect(start.numbers).toMatchObject({ corte: 1000, posts_fortes: 1, post_tipico: 400 });
    expect(suggestTargets(start.numbers, "realistic").posts_fortes).toBe(2);
    expect(suggestTargets({ posts_fortes: 0 }, "realistic")).toEqual({ posts_fortes: 1 });

    const goal = monthProgress("2027-02-01", { posts_fortes: 2, corte: 1000 }, [], media, "2027-03-02").goals[0];
    expect(goal).toMatchObject({ role: "principal", current: 1, status: "nao_batida", label: "Posts que passaram de 1.000 contas" });
  });
});
