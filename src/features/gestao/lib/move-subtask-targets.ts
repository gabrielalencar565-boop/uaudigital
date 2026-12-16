import type { PmTask } from "../pm-types";

export type MoveTarget = Pick<
  PmTask,
  "id" | "title" | "client_id" | "project_id" | "due_date" | "stage_current" | "parent_task_id" | "is_draft"
>;

export function normalizeText(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Tarefas que podem receber a subtarefa: só tarefas-mãe, fora rascunhos e fora a tarefa atual. */
export function targetCandidates<T extends MoveTarget>(tasks: T[], opts: { excludeId?: string | null; clientId?: string | null }) {
  return tasks.filter(
    (t) => !t.parent_task_id && !t.is_draft && t.id !== opts.excludeId && (!opts.clientId || t.client_id === opts.clientId),
  );
}

const SEARCH_LIMIT = 40;

/** Busca em qualquer data; as palavras podem vir em qualquer ordem ("video janeiro" acha "Vídeo - Janeiro"). */
export function searchTargets<T extends MoveTarget>(tasks: T[], query: string) {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return tasks
    .filter((t) => {
      const title = normalizeText(t.title);
      return words.every((w) => title.includes(w));
    })
    .sort((a, b) => (b.due_date ?? "").localeCompare(a.due_date ?? "") || a.title.localeCompare(b.title))
    .slice(0, SEARCH_LIMIT);
}

export function isoOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Domingo da semana que contém a data. */
export function weekStartOf(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
}

export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Os 7 dias da semana (domingo a sábado) a partir do domingo. */
export function weekDays(start: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return { date, iso: isoOf(date) };
  });
}

/** Tarefas de cada dia da semana (chave = data AAAA-MM-DD), em ordem de título. */
export function tasksByDay<T extends MoveTarget>(tasks: T[], days: { iso: string }[]) {
  const map = new Map<string, T[]>(days.map((d) => [d.iso, []]));
  for (const t of tasks) {
    if (t.due_date && map.has(t.due_date)) map.get(t.due_date)!.push(t);
  }
  for (const list of map.values()) list.sort((a, b) => a.title.localeCompare(b.title));
  return map;
}

/** Campos que a subtarefa passa a ter ao entrar na nova tarefa (cliente e projeto acompanham a tarefa-mãe). */
export function moveUpdates(sub: Pick<PmTask, "client_id" | "project_id">, target: Pick<MoveTarget, "id" | "client_id" | "project_id">) {
  const updates: { parent_task_id: string; client_id?: string; project_id?: string | null } = { parent_task_id: target.id };
  if (sub.client_id !== target.client_id) updates.client_id = target.client_id;
  if ((sub.project_id ?? null) !== (target.project_id ?? null)) updates.project_id = target.project_id ?? null;
  return updates;
}
