// Lista os posts mais recentes do Instagram de um cliente (id, legenda, miniatura, link) para o
// seletor de "post específico" das automações do UauChat. Só leitura; exige sessão de administrador
// e que o cliente seja da agência de quem chama.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GRAPH_VERSION = "v21.0";
const LIMIT = 24;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "missing authorization" }, 401);

    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) return json({ error: "invalid session" }, 401);

    const body = await req.json().catch(() => ({}));
    const clientId = body.client_id as string | undefined;
    if (!clientId) return json({ error: "client_id is required" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: isAdmin } = await admin.rpc("has_role", { _user_id: userData.user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "admin role required" }, 403);

    // RLS do usuário garante que o cliente é da agência dele.
    const { data: visible } = await userClient.from("clients").select("id").eq("id", clientId).maybeSingle();
    if (!visible) return json({ error: "cliente não encontrado" }, 404);

    const { data: connection } = await admin
      .from("instagram_connections")
      .select("instagram_business_account_id, access_token, status, auth_provider")
      .eq("client_id", clientId)
      .maybeSingle();
    if (!connection || connection.status !== "active" || !connection.access_token) {
      return json({ error: "cliente sem conexão ativa com o Instagram" }, 400);
    }

    const host = connection.auth_provider === "instagram_login" ? "graph.instagram.com" : "graph.facebook.com";
    const url = new URL(`https://${host}/${GRAPH_VERSION}/${connection.instagram_business_account_id}/media`);
    url.searchParams.set("fields", "id,media_type,media_product_type,timestamp,permalink,caption,thumbnail_url,media_url");
    url.searchParams.set("limit", String(LIMIT));
    url.searchParams.set("access_token", connection.access_token as string);

    const res = await fetch(url.toString());
    const data = await res.json();
    if (!res.ok || data.error) {
      return json({ error: data?.error?.message ?? "não foi possível ler os posts do Instagram" }, 502);
    }

    // deno-lint-ignore no-explicit-any
    const posts = ((data.data ?? []) as any[]).map((m) => ({
      id: m.id as string,
      type: (m.media_product_type === "REELS" ? "REEL" : m.media_type) as string,
      caption: typeof m.caption === "string" ? m.caption.slice(0, 160) : "",
      permalink: (m.permalink ?? null) as string | null,
      thumb: (m.thumbnail_url ?? (m.media_type === "IMAGE" || m.media_type === "CAROUSEL_ALBUM" ? m.media_url : null) ?? null) as string | null,
      timestamp: (m.timestamp ?? null) as string | null,
    }));
    return json({ posts });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
