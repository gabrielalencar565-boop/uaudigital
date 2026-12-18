/** Clientes dos squads da pessoa (como membro ou líder), na ordem de `clientIds`. */
export function myClientIds(
  userId: string | null | undefined,
  clientIds: string[],
  squads: { id: string; leader_id?: string | null }[],
  squadMembers: { squad_id: string; user_id: string }[],
  clientSquads: { squad_id: string; client_id: string }[],
): string[] {
  if (!userId) return [];
  const mine = new Set([
    ...squadMembers.filter((m) => m.user_id === userId).map((m) => m.squad_id),
    ...squads.filter((s) => s.leader_id === userId).map((s) => s.id),
  ]);
  const linked = new Set(clientSquads.filter((c) => mine.has(c.squad_id)).map((c) => c.client_id));
  return clientIds.filter((id) => linked.has(id));
}
