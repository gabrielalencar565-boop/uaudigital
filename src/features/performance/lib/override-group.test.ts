import { describe, expect, it } from "vitest";
import { dependsOnSubtasks, planOverrides, stageGroupOf } from "./override-group";

const rows = [{ id: "a", own: 6 }, { id: "b", own: 2 }, { id: "c", own: 0 }];
const fixed = { bySubtasks: false, expectedFor: () => 8 };
const bySubtasks = { bySubtasks: true, expectedFor: (r: { own: number }) => r.own };
const points = (list: { taskId: string; points: number | null }[]) => Object.fromEntries(list.map((x) => [x.taskId, x.points]));

describe("pontos de todos os marcados", () => {
  it("identifica a tarefa e a etapa", () => {
    expect(stageGroupOf("pm:123:planejamento:u1")).toEqual({ pmTaskId: "123", stageKey: "planejamento" });
    expect(stageGroupOf("texto solto")).toBeNull();
    expect(stageGroupOf(null)).toBeNull();
  });

  it("separa as etapas que dependem de subtarefas", () => {
    expect(dependsOnSubtasks("design")).toBe(true);
    expect(dependsOnSubtasks("edicao_videos")).toBe(true);
    expect(dependsOnSubtasks("planejamento", false)).toBe(false);
  });

  it("pontos fixos: todos recebem o mesmo valor", () => {
    expect(points(planOverrides(rows[0], rows, { kind: "expected" }, fixed))).toEqual({ a: 8, b: 8, c: 8 });
    expect(points(planOverrides(rows[0], rows, { kind: "value", points: 5 }, fixed))).toEqual({ a: 5, b: 5, c: 5 });
    expect(points(planOverrides(rows[0], rows, { kind: "auto" }, fixed))).toEqual({ a: null, b: null, c: null });
  });

  it("por subtarefas: cada um recebe os próprios pontos, inclusive zero", () => {
    expect(points(planOverrides<(typeof rows)[number]>(rows[1], rows, { kind: "expected" }, bySubtasks))).toEqual({ a: 6, b: 2, c: 0 });
  });

  it("por subtarefas: 0 e -1 valem para todos e número digitado só para a pessoa escolhida", () => {
    expect(points(planOverrides<(typeof rows)[number]>(rows[0], rows, { kind: "value", points: -1 }, bySubtasks))).toEqual({ a: -1, b: -1, c: -1 });
    expect(points(planOverrides<(typeof rows)[number]>(rows[0], rows, { kind: "value", points: 4 }, bySubtasks))).toEqual({ a: 4 });
  });

  it("inclui a linha escolhida mesmo se a busca não a trouxer", () => {
    expect(points(planOverrides(rows[0], [], { kind: "expected" }, fixed))).toEqual({ a: 8 });
  });
});
