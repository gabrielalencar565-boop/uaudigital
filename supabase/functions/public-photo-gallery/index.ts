// Galeria aberta pelo link do cliente (/galeria/:token), sem login. Só entrega as cópias reduzidas da galeria,
// por link temporário, e grava a escolha uma única vez (a equipe pode reabrir pela tela interna).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const BUCKET = "photo-galleries";
const LINK_SECONDS = 60 * 60 * 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let payload: Record<string, unknown>;
  try { payload = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }

  const token = typeof payload.token === "string" ? payload.token : "";
  if (!/^[a-f0-9]{32}$/.test(token)) return json({ error: "not_found" }, 404);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const { data: gallery } = await db
      .from("photo_galleries")
      .select("id, agency_id, client_name, title, package_limit, submitted_at")
      .eq("token", token)
      .maybeSingle();
    if (!gallery) return json({ error: "not_found" }, 404);
    const agencyName = async () =>
      (await db.from("agencies").select("name").eq("id", gallery.agency_id).maybeSingle()).data?.name ?? "";

    // prévia do link (WhatsApp): só o nome e a primeira foto, sem assinar a galeria inteira
    if (payload.action === "preview") {
      const { data: first } = await db
        .from("photo_gallery_photos")
        .select("thumb_path")
        .eq("gallery_id", gallery.id)
        .order("position")
        .order("file_name")
        .limit(1)
        .maybeSingle();
      const signed = first ? await db.storage.from(BUCKET).createSignedUrl(first.thumb_path, 60 * 60 * 24 * 7) : null;
      return json({ clientName: gallery.client_name, agencyName: await agencyName(), image: signed?.data?.signedUrl ?? null });
    }

    // PostgREST devolve no máximo 1000 linhas por vez
    const photos: { id: string; preview_path: string; thumb_path: string; selected: boolean }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from("photo_gallery_photos")
        .select("id, preview_path, thumb_path, selected")
        .eq("gallery_id", gallery.id)
        .order("position")
        .order("file_name")
        .range(from, from + 999);
      if (error) throw error;
      photos.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }

    if (payload.action === "load") {
      const paths = photos.flatMap((p) => [p.preview_path, p.thumb_path]);
      const urls = new Map<string, string>();
      for (let i = 0; i < paths.length; i += 500) {
        const { data, error } = await db.storage.from(BUCKET).createSignedUrls(paths.slice(i, i + 500), LINK_SECONDS);
        if (error) throw error;
        for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
      }
      return json({
        agencyName: await agencyName(),
        clientName: gallery.client_name,
        title: gallery.title,
        packageLimit: gallery.package_limit,
        submittedAt: gallery.submitted_at,
        photos: photos.map((p) => ({ id: p.id, url: urls.get(p.preview_path) ?? "", thumb: urls.get(p.thumb_path) ?? "", selected: p.selected })),
      });
    }

    if (payload.action === "submit") {
      if (gallery.submitted_at) return json({ error: "already_submitted" }, 409);
      const known = new Set(photos.map((p) => p.id));
      const selected = [...new Set((Array.isArray(payload.selected) ? payload.selected : []).map(String))]
        .filter((id) => UUID.test(id) && known.has(id));
      if (selected.length === 0) return json({ error: "empty_selection" }, 400);
      const note = typeof payload.note === "string" ? payload.note.trim().slice(0, 1000) : "";

      const clear = await db.from("photo_gallery_photos").update({ selected: false }).eq("gallery_id", gallery.id);
      if (clear.error) throw clear.error;
      for (let i = 0; i < selected.length; i += 200) {
        const mark = await db.from("photo_gallery_photos").update({ selected: true }).in("id", selected.slice(i, i + 200));
        if (mark.error) throw mark.error;
      }
      const done = await db
        .from("photo_galleries")
        .update({ submitted_at: new Date().toISOString(), client_note: note || null })
        .eq("id", gallery.id)
        .is("submitted_at", null);
      if (done.error) throw done.error;
      return json({ ok: true, count: selected.length });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: "server_error" }, 500);
  }
});
