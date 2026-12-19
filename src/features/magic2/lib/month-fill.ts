/**
 * O cliente continua no Magic Number depois do prazo do contrato: só sai quando é
 * encerrado (ou pausado) na mão. Aqui se completam os meses que ainda não existem.
 */
import { supabase } from "@/integrations/supabase/client";
import { ALL_MAGIC2_STAGES } from "@/features/magic2/magic2-stages";

export type FillClient = {
  id: string;
  is_active: boolean | null;
  is_freelancer_sentinel: boolean | null;
  participates_magic: boolean | null;
  contract_start: string | null;
  ended_at: string | null;
  paused_from: string | null;
  resumed_from: string | null;
};

const monthOf = (date: string) => date.slice(0, 7);

/** O cliente deve aparecer no mês ("aaaa-mm")? */
export function belongsToMonth(c: FillClient, month: string): boolean {
  if (c.is_freelancer_sentinel || !c.participates_magic) return false;
  if (c.contract_start && monthOf(c.contract_start) > month) return false;
  if (c.paused_from && month >= monthOf(c.paused_from) && (!c.resumed_from || month < monthOf(c.resumed_from))) return false;
  // encerrado: aparece até o mês anterior ao encerramento
  return c.ended_at ? month < monthOf(c.ended_at) : c.is_active !== false;
}

/** Meses à frente do ciclo atual que podem ser completados ao abrir. */
export function canFill(month: string, current: string): boolean {
  const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  const ahead = index(month) - index(current);
  // o passado fica como está, para não mudar resultado de mês fechado
  return ahead >= 0 && ahead <= 12;
}

/**
 * Cria o mês de quem deveria estar nele. Mês que já existe não é tocado, então o que
 * foi desmarcado na mão continua desmarcado.
 */
export async function fillMonth(year: number, month: number, current: { year: number; month: number }): Promise<void> {
  const key = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
  if (!canFill(key(year, month), key(current.year, current.month))) return;

  const [clients, links, cycles] = await Promise.all([
    supabase.from("clients").select("id, is_active, is_freelancer_sentinel, participates_magic, contract_start, ended_at, paused_from, resumed_from"),
    supabase.from("magic2_client_links").select("magic2_client_id, agenda_client_id"),
    supabase.from("magic2_cycles").select("client_id").eq("year", year).eq("month", month),
  ]);
  const failed = clients.error ?? links.error ?? cycles.error;
  if (failed) throw failed;

  const inMonth = new Set((cycles.data ?? []).map((c) => c.client_id as string));
  const wanted = new Set(((clients.data ?? []) as FillClient[]).filter((c) => belongsToMonth(c, key(year, month))).map((c) => c.id));
  const missing = (links.data ?? []).filter((l) => wanted.has(l.agenda_client_id as string) && !inMonth.has(l.magic2_client_id as string));
  if (!missing.length) return;

  // a função existe no banco, mas não está nos tipos gerados
  const db = supabase as unknown as { rpc: (fn: string, args: object) => PromiseLike<{ data: number | null; error: Error | null }> };
  const { data: day, error: dayError } = await db.rpc("current_dia_d", { p_year: year, p_month: month });
  if (dayError) throw dayError;
  const created = await supabase
    .from("magic2_cycles")
    .upsert(
      missing.map((l) => ({ client_id: l.magic2_client_id as string, year, month, due_date: `${key(year, month)}-${String(day).padStart(2, "0")}`, is_active: true })),
      { onConflict: "client_id,year,month", ignoreDuplicates: true },
    )
    .select("id");
  if (created.error) throw created.error;

  const stages = (created.data ?? []).flatMap((c) => ALL_MAGIC2_STAGES.map((s) => ({ cycle_id: c.id as string, stage: s.key, completed: false })));
  if (!stages.length) return;
  const inserted = await supabase.from("magic2_cycle_stages").insert(stages);
  if (inserted.error) throw inserted.error;
}
