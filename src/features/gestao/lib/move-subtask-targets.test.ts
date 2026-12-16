import { describe, expect, it } from "vitest";
import { isoOf, moveUpdates, searchTargets, targetCandidates, tasksByDay, weekDays, weekStartOf, type MoveTarget } from "./move-subtask-targets";

const t = (id: string, over: Partial<MoveTarget> = {}): MoveTarget => ({
  id,
  title: `Tarefa ${id}`,
  client_id: "c1",
  project_id: null,
  due_date: "2026-12-15",
  stage_current: "video",
  parent_task_id: null,
  is_draft: false,
  ...over,
});

describe("mover subtarefa: destinos", () => {
  it("só oferece tarefas-mãe, fora rascunho e fora a atual", () => {
    const all = [t("a"), t("b", { parent_task_id: "a" }), t("c", { is_draft: true }), t("d"), t("e", { client_id: "c2" })];
    expect(targetCandidates(all, { excludeId: "a" }).map((x) => x.id)).toEqual(["d", "e"]);
    expect(targetCandidates(all, { excludeId: "a", clientId: "c1" }).map((x) => x.id)).toEqual(["d"]);
  });

  it("monta a semana de domingo a sábado", () => {
    const start = weekStartOf(new Date(2026, 11, 15));
    expect(isoOf(start)).toBe("2026-12-13");
    expect(weekDays(start).map((d) => d.iso)).toEqual([
      "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19",
    ]);
    expect(isoOf(weekStartOf(new Date(2026, 11, 13)))).toBe("2026-12-13");
  });

  it("agrupa as tarefas pelo dia da semana e ignora as de fora", () => {
    const days = weekDays(weekStartOf(new Date(2026, 11, 15)));
    const all = [t("b", { title: "B" }), t("a", { title: "A" }), t("c", { due_date: "2026-12-14" }), t("d", { due_date: "2027-01-04" }), t("e", { due_date: null })];
    const map = tasksByDay(all, days);
    expect(map.get("2026-12-15")?.map((x) => x.id)).toEqual(["a", "b"]);
    expect(map.get("2026-12-14")?.map((x) => x.id)).toEqual(["c"]);
    expect(map.get("2026-12-19")).toEqual([]);
  });

  it("busca em qualquer data, com as palavras em qualquer ordem", () => {
    const all = [t("a"), t("c", { due_date: "2027-01-04", title: "Vídeo - Janeiro" })];
    expect(searchTargets(all, "video janeiro").map((x) => x.id)).toEqual(["c"]);
    expect(searchTargets(all, "janeiro vídeo").map((x) => x.id)).toEqual(["c"]);
    expect(searchTargets(all, "video fevereiro")).toEqual([]);
    expect(searchTargets(all, "  ")).toEqual([]);
  });

  it("muda só a tarefa-mãe quando cliente e projeto são os mesmos", () => {
    expect(moveUpdates({ client_id: "c1", project_id: null }, { id: "x", client_id: "c1", project_id: null })).toEqual({ parent_task_id: "x" });
    expect(moveUpdates({ client_id: "c1", project_id: null }, { id: "x", client_id: "c2", project_id: "p" })).toEqual({
      parent_task_id: "x",
      client_id: "c2",
      project_id: "p",
    });
  });
});
