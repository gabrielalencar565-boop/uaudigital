// Mudar os pontos de uma tarefa (exceção ou contestação aprovada) vale para todos os marcados nela.
// Cada pessoa tem a própria linha em `tasks`, com a descrição `pm:<tarefa>:<etapa>:<pessoa>`.

export type PointChange = { kind: "auto" } | { kind: "expected" } | { kind: "value"; points: number };

export function stageGroupOf(description: string | null | undefined): { pmTaskId: string; stageKey: string } | null {
  const [prefix, pmTaskId, stageKey] = (description ?? "").split(":");
  return prefix === "pm" && pmTaskId && stageKey ? { pmTaskId, stageKey } : null;
}

/** Etapas em que os pontos de cada pessoa saem das subtarefas dela (Design, Vídeo e as pontuadas por quantidade). */
export const dependsOnSubtasks = (stageKey: string, usesQuantity?: boolean) =>
  stageKey === "design" || stageKey === "edicao_videos" || !!usesQuantity;

/**
 * Novo valor de cada linha afetada (`null` = volta para o automático).
 * - Pontos fixos: o mesmo valor para todos.
 * - Por subtarefas: "pontos da etapa" dá a cada um os seus; 0 e -1 valem para todos;
 *   um número digitado depende das subtarefas de quem foi escolhido, então muda só essa pessoa.
 */
export function planOverrides<T extends { id: string }>(
  target: T,
  group: T[],
  change: PointChange,
  rules: { bySubtasks: boolean; expectedFor: (row: T) => number },
): { taskId: string; points: number | null }[] {
  const all = [target, ...group.filter((row) => row.id !== target.id)];
  if (change.kind === "auto") return all.map((row) => ({ taskId: row.id, points: null }));
  if (change.kind === "expected") {
    const shared = rules.expectedFor(target);
    return all.map((row) => ({ taskId: row.id, points: rules.bySubtasks ? rules.expectedFor(row) : shared }));
  }
  const personal = rules.bySubtasks && change.points !== 0 && change.points !== -1;
  return (personal ? [target] : all).map((row) => ({ taskId: row.id, points: change.points }));
}
