// Admin-only OAuth flow that links one client's Instagram Business Account (via its
// Facebook Page) to this app, so instagram-publish can post on their behalf later.
// Unlike the Google Drive integration (one static refresh token for the whole app),
// each client has their own Instagram account, so this needs a real interactive OAuth
// per client, run by the Uau Digital team (never the client themselves).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GRAPH_VERSION = "v21.0";
const APP_ID = Deno.env.get("META_APP_ID")!;
const APP_SECRET = Deno.env.get("META_APP_SECRET")!;
const REDIRECT_URI = Deno.env.get("INSTAGRAM_OAUTH_REDIRECT_URI")!;

// "Instagram API with Instagram Login" — a separate Meta product from the Facebook Login
// flow above, with its own App ID/Secret even though it can live in the same Meta App.
// The OAuth screen goes straight to instagram.com, no Facebook Page involved at all.
// .trim() guards against stray whitespace from copy-pasting the secret into Supabase (a
// leading/trailing tab or space in client_id makes Instagram reject the whole authorize URL
// as invalid, with only a generic "Page not available" to go on — this bit us once already).
const IG_LOGIN_APP_ID = Deno.env.get("INSTAGRAM_LOGIN_APP_ID")!.trim();
const IG_LOGIN_APP_SECRET = Deno.env.get("INSTAGRAM_LOGIN_APP_SECRET")!.trim();
const IG_LOGIN_REDIRECT_URI = Deno.env.get("INSTAGRAM_LOGIN_OAUTH_REDIRECT_URI")!.trim();
// Uma só conexão: por padrão já pede a permissão de métricas junto com a de publicar. `with_metrics: false` existe só como saída para uma conta que
// não consegue autorizar as métricas (a pessoa escolhe "Conectar sem métricas" quando o Instagram recusa).
const IG_LOGIN_OAUTH_SCOPES_PUBLISH = "instagram_business_basic,instagram_business_content_publish";
const IG_LOGIN_OAUTH_SCOPES_FULL = `${IG_LOGIN_OAUTH_SCOPES_PUBLISH},instagram_business_manage_insights`;
// UauChat (automações de comentário → direct): só quem pede `with_chat` autoriza também comentários e mensagens.
const IG_LOGIN_OAUTH_SCOPES_CHAT = `${IG_LOGIN_OAUTH_SCOPES_FULL},instagram_business_manage_comments,instagram_business_manage_messages`;
const IG_CHAT_WEBHOOK_FIELDS = "comments,messages,messaging_postbacks";

// Names/set confirmed against this app's own "Permissões e recursos" page (App Dashboard →
// Casos de uso → API do Instagram → Permissões e recursos), the source of truth for exact
// spelling and "Pronto para teste" status — the "Casos de uso" summary page's bullet list
// showed "instagram_content_publishing" (with "-ing"), which turned out to be a stale/wrong
// label there; the real permission, confirmed "Pronto para teste", is instagram_content_publish.
// pages_read_engagement was requested here but never actually used anywhere in the app
// (no insights/engagement Graph API call exists) — Meta's App Review rejected it for
// exactly that reason ("screencast not aligned with use case"). Removed rather than
// re-justified; add it back only alongside a real feature that reads engagement data.
const OAUTH_SCOPES = [
  "instagram_basic",
  "instagram_content_publish",
  "pages_show_list",
  "business_management",
].join(",");

// OAuth states older than this are rejected — bounds how long a stale, abandoned
// connect attempt can be replayed.
const STATE_TTL_MS = 10 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

// Mirrors the frontend's profiles → team_members fallback (see useMyProfile) so this check
// stays true to whatever cargo the person actually has set, wherever it lives.
async function getRoleTitles(admin: ReturnType<typeof createClient>, userId: string): Promise<string[]> {
  // A pessoa pode ter mais de um cargo (role_titles). Antes só o texto role_title era lido, e "Head de Conteúdo, Social Media"
  // não batia com nenhum cargo liberado — quem tem dois cargos levava "sem permissão". Igual à regra do front (usePermission).
  const clean = (v: unknown): string[] => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean);
  const { data: profile } = await admin.from("profiles").select("role_title, role_titles").eq("user_id", userId).maybeSingle();
  if (clean(profile?.role_titles).length > 0) return clean(profile?.role_titles);
  const { data: member } = await admin.from("team_members").select("role_title, role_titles").eq("user_id", userId).maybeSingle();
  if (clean(member?.role_titles).length > 0) return clean(member?.role_titles);
  const single = (profile?.role_title ?? member?.role_title) as string | null | undefined;
  return single ? single.split(",").map((x) => x.trim()).filter(Boolean) : [];
}

// Same rule as the frontend's usePermission() (src/hooks/use-permission.ts): admin always
// passes, otherwise it's whatever role/cargo an admin configured for this key at Configurações
// → Permissões (feature_permissions table) — no matching row defaults to admin-only, same as
// the frontend's default, so a key that's only wired up here or only on the frontend still
// agrees on the answer either way.
async function requireFeaturePermission(req: Request, key: string) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) throw json({ error: "missing authorization" }, 401);

  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) throw json({ error: "invalid session" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const userId = userData.user.id as string;
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roleSet = new Set((roles ?? []).map((r: { role: string }) => r.role as string));

  if (!roleSet.has("admin")) {
    const { data: perm } = await admin
      .from("feature_permissions")
      .select("allowed_roles, allowed_cargos")
      .eq("key", key)
      .maybeSingle();
    const roleMatch = (perm?.allowed_roles ?? []).some((r: string) => roleSet.has(r));
    let cargoMatch = false;
    if (!roleMatch && perm?.allowed_cargos?.length) {
      const roleTitles = (await getRoleTitles(admin, userId)).map((t) => t.toLowerCase());
      cargoMatch = roleTitles.length > 0 && perm.allowed_cargos.some((c: string) => roleTitles.includes(c.trim().toLowerCase()));
    }
    if (!roleMatch && !cargoMatch) {
      throw json({ error: "sem permissão para esta ação" }, 403);
    }
  }

  // "admin" is a global role, so every action below must also be limited to the caller's own agency.
  const { data: agencyId } = await userClient.rpc("current_agency_id");
  return { admin, userId, agencyId: (agencyId as string | null) ?? null };
}

async function clientInAgency(admin: ReturnType<typeof createClient>, clientId: string, agencyId: string | null) {
  if (!agencyId) return false;
  const { data } = await admin.from("clients").select("id").eq("id", clientId).eq("agency_id", agencyId).maybeSingle();
  return !!data;
}

async function graphGet(path: string, params: Record<string, string>) {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString());
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Graph API error on ${path}: ${JSON.stringify(data.error ?? data)}`);
  return data;
}

async function handleStart(admin: ReturnType<typeof createClient>, userId: string, body: { client_id?: string }, agencyId: string | null) {
  const clientId = body.client_id;
  if (!clientId) return json({ error: "client_id is required" }, 400);

  if (!(await clientInAgency(admin, clientId, agencyId))) return json({ error: "client not found" }, 404);

  const state = crypto.randomUUID();
  const { error } = await admin.from("instagram_oauth_states").insert({ state, client_id: clientId, created_by: userId });
  if (error) throw error;

  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", APP_ID);
  url.searchParams.set("redirect_uri", REDIRECT_URI);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", OAUTH_SCOPES);
  url.searchParams.set("response_type", "code");

  return json({ url: url.toString() });
}

type Candidate = {
  auth_provider: "facebook_login" | "instagram_login";
  facebook_page_id: string | null;
  facebook_page_name: string | null;
  instagram_business_account_id: string;
  instagram_username: string | null;
  access_token: string;
  token_expires_at: string;
};

async function getClientName(admin: ReturnType<typeof createClient>, clientId: string): Promise<string | null> {
  const { data } = await admin.from("clients").select("name").eq("id", clientId).maybeSingle();
  return data?.name ?? null;
}

// Posts agendados que já deveriam ter saído há mais de 1h (ficaram parados com a conta desconectada) entram "em espera": o cron não os publica
// até alguém escolher publicar, reagendar ou cancelar. Os atrasados há menos de 1h saem normalmente. Roda ANTES de a conexão voltar a ficar ativa.
const HOLD_AFTER_MS = 60 * 60 * 1000;
async function holdOverduePosts(admin: ReturnType<typeof createClient>, clientId: string): Promise<number> {
  try {
    const { data: calendars } = await admin.from("publication_calendars").select("id").eq("client_id", clientId);
    const calendarIds = (calendars ?? []).map((c: { id: string }) => c.id);
    if (calendarIds.length === 0) return 0;
    const { data: posts } = await admin
      .from("calendar_publications")
      .select("id, publish_date, publish_time")
      .in("calendar_id", calendarIds)
      .eq("instagram_scheduled", true)
      .in("instagram_status", ["not_published", "failed", "publishing"])
      .is("deleted_at", null)
      .not("publish_date", "is", null)
      .not("publish_time", "is", null);
    const limit = Date.now() - HOLD_AFTER_MS;
    // publish_date/publish_time são horário de Brasília (sem fuso), igual ao instagram-publish
    const ids = (posts ?? [])
      .filter((p: { publish_date: string; publish_time: string }) => new Date(`${p.publish_date}T${p.publish_time}-03:00`).getTime() <= limit)
      .map((p: { id: string }) => p.id);
    if (ids.length === 0) return 0;
    const { error } = await admin.from("calendar_publications").update({ instagram_hold: true }).in("id", ids);
    if (error) throw error;
    return ids.length;
  } catch (e) {
    console.error("holdOverduePosts:", e instanceof Error ? e.message : e);
    return 0;
  }
}

async function finalizeConnection(admin: ReturnType<typeof createClient>, clientId: string, candidate: Candidate) {
  const held = await holdOverduePosts(admin, clientId);
  const { error: upsertError } = await admin.from("instagram_connections").upsert(
    {
      client_id: clientId,
      auth_provider: candidate.auth_provider,
      facebook_page_id: candidate.facebook_page_id,
      facebook_page_name: candidate.facebook_page_name,
      instagram_business_account_id: candidate.instagram_business_account_id,
      instagram_username: candidate.instagram_username,
      access_token: candidate.access_token,
      token_expires_at: candidate.token_expires_at,
      status: "active",
      last_error: null,
    },
    { onConflict: "client_id" },
  );
  if (upsertError) throw upsertError;
  return json({
    success: true,
    client_id: clientId,
    held_posts: held,
    client_name: await getClientName(admin, clientId),
    facebook_page_name: candidate.facebook_page_name,
    instagram_username: candidate.instagram_username,
  });
}

async function handleCallback(admin: ReturnType<typeof createClient>, body: { code?: string; state?: string }) {
  const { code, state } = body;
  if (!code || !state) return json({ error: "code and state are required" }, 400);

  // Atomically claim this state row (UPDATE ... WHERE consumed_at IS NULL) before touching
  // Facebook at all — Meta's auth codes are strictly single-use, so if a duplicate/racing
  // invocation (e.g. a page reload replaying the same callback URL) reached the token
  // exchange concurrently, the second call would fail hard with Facebook's own opaque
  // "This authorization code has been used" error instead of our own clear message.
  const { data: claimed } = await admin
    .from("instagram_oauth_states")
    .update({ consumed_at: new Date().toISOString() })
    .eq("state", state)
    .is("consumed_at", null)
    .select("client_id, created_at")
    .maybeSingle();
  if (!claimed) return json({ error: "conexão já processada ou desconhecida — feche esta aba e tente conectar de novo" }, 400);
  if (Date.now() - new Date(claimed.created_at).getTime() > STATE_TTL_MS) {
    return json({ error: "state expired, please reconnect" }, 400);
  }

  const clientId = claimed.client_id as string;

  try {
    // 1. Short-lived user token from the auth code.
    const shortLived = await graphGet("oauth/access_token", {
      client_id: APP_ID,
      client_secret: APP_SECRET,
      redirect_uri: REDIRECT_URI,
      code,
    });

    // 2. Exchange for a long-lived (~60 day) user token.
    const longLived = await graphGet("oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: APP_ID,
      client_secret: APP_SECRET,
      fb_exchange_token: shortLived.access_token,
    });
    const expiresInSeconds: number = longLived.expires_in ?? 60 * 24 * 60 * 60;
    const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

    // 3. List every Page this user manages. Page tokens returned here (when the user
    // token used to request them is already long-lived) inherit that same long
    // expiry per Meta's docs — verify this against a real token before relying on it.
    const pagesRes = await graphGet("me/accounts", { access_token: longLived.access_token });
    const pages: { id: string; name: string; access_token: string }[] = pagesRes.data ?? [];
    if (pages.length === 0) {
      return json({ error: "nenhuma Página do Facebook encontrada para essa conta" }, 422);
    }

    // 4. Collect every Page that has a linked Instagram Business Account — the account
    // can administer more than one client's Page, so auto-picking the first match would
    // silently connect the wrong client. Only when there's exactly one candidate is it
    // safe to finalize immediately without an explicit choice.
    const candidates: Candidate[] = [];
    for (const page of pages) {
      const pageInfo = await graphGet(page.id, { fields: "instagram_business_account", access_token: page.access_token });
      const igAccountId = pageInfo.instagram_business_account?.id;
      if (!igAccountId) continue;
      const igInfo = await graphGet(igAccountId, { fields: "username", access_token: page.access_token });
      candidates.push({
        auth_provider: "facebook_login",
        facebook_page_id: page.id,
        facebook_page_name: page.name,
        instagram_business_account_id: igAccountId,
        instagram_username: igInfo.username ?? null,
        access_token: page.access_token,
        token_expires_at: tokenExpiresAt,
      });
    }

    if (candidates.length === 0) {
      return json({ error: "nenhuma Página encontrada tem uma conta do Instagram Business vinculada" }, 422);
    }

    // Hide Pages already actively connected to a *different* client — otherwise picking
    // one here would silently steal it away from whichever client currently has it. A
    // Page reappears once that other connection is disconnected. Re-selecting a Page
    // already connected to *this same* client is still fine (e.g. refreshing its token).
    const { data: takenRows } = await admin
      .from("instagram_connections")
      .select("facebook_page_id, client_id")
      .eq("status", "active")
      .neq("client_id", clientId);
    const takenPageIds = new Set((takenRows ?? []).map((r) => r.facebook_page_id as string));
    const availableCandidates = candidates.filter((c) => !takenPageIds.has(c.facebook_page_id));

    if (availableCandidates.length === 0) {
      return json(
        { error: "todas as Páginas encontradas já estão conectadas a outros clientes — desconecte-as antes de reatribuir" },
        422,
      );
    }

    if (availableCandidates.length === 1) {
      return await finalizeConnection(admin, clientId, availableCandidates[0]);
    }

    // Multiple candidates: stash them (including their access tokens) against the already-
    // claimed state row and ask the frontend to let the admin pick one, via "select_page".
    await admin.from("instagram_oauth_states").update({ pending_pages: availableCandidates }).eq("state", state);
    return json({
      needs_selection: true,
      state,
      client_name: await getClientName(admin, clientId),
      options: availableCandidates.map((c) => ({
        facebook_page_id: c.facebook_page_id,
        facebook_page_name: c.facebook_page_name,
        instagram_username: c.instagram_username,
      })),
    });
  } catch (e) {
    return json({ error: String(e) }, 502);
  }
}

async function handleSelectPage(admin: ReturnType<typeof createClient>, body: { state?: string; facebook_page_id?: string }) {
  const { state, facebook_page_id } = body;
  if (!state || !facebook_page_id) return json({ error: "state and facebook_page_id are required" }, 400);

  // By this point handleCallback already claimed (consumed_at) this state row and left the
  // candidate Pages in pending_pages — so the only thing left to validate is that a
  // selection hasn't already been made (pending_pages cleared) or the chosen id is bogus.
  const { data: stateRow } = await admin
    .from("instagram_oauth_states")
    .select("client_id, pending_pages")
    .eq("state", state)
    .not("consumed_at", "is", null)
    .maybeSingle();
  if (!stateRow || !stateRow.pending_pages) {
    return json({ error: "sessão de conexão inválida, expirada ou já usada — tente conectar de novo" }, 400);
  }

  const candidates = stateRow.pending_pages as Candidate[];
  const chosen = candidates.find((c) => c.facebook_page_id === facebook_page_id);
  if (!chosen) return json({ error: "Página inválida para essa conexão" }, 400);

  try {
    await admin.from("instagram_oauth_states").update({ pending_pages: null }).eq("state", state);
    return await finalizeConnection(admin, stateRow.client_id as string, chosen);
  } catch (e) {
    return json({ error: String(e) }, 502);
  }
}

// ── Instagram API with Instagram Login — direct connection, no Facebook Page involved ──

async function handleStartIgLogin(admin: ReturnType<typeof createClient>, userId: string, body: { client_id?: string; with_metrics?: boolean; with_chat?: boolean }, agencyId: string | null) {
  const clientId = body.client_id;
  if (!clientId) return json({ error: "client_id is required" }, 400);

  if (!(await clientInAgency(admin, clientId, agencyId))) return json({ error: "client not found" }, 404);

  // Prefixed so InstagramCallback.tsx can tell the two OAuth flows apart from the `state`
  // alone (it comes back on the redirect before we have any other context to dispatch on).
  const state = "ig:" + crypto.randomUUID();
  const { error } = await admin
    .from("instagram_oauth_states")
    .insert({ state, client_id: clientId, created_by: userId, provider: "instagram_login" });
  if (error) throw error;

  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", IG_LOGIN_APP_ID);
  url.searchParams.set("redirect_uri", IG_LOGIN_REDIRECT_URI);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", body.with_chat ? IG_LOGIN_OAUTH_SCOPES_CHAT : body.with_metrics === false ? IG_LOGIN_OAUTH_SCOPES_PUBLISH : IG_LOGIN_OAUTH_SCOPES_FULL);
  url.searchParams.set("response_type", "code");

  return json({ url: url.toString() });
}

async function handleCallbackIgLogin(admin: ReturnType<typeof createClient>, body: { code?: string; state?: string }) {
  const { code, state } = body;
  if (!code || !state) return json({ error: "code and state are required" }, 400);

  const { data: claimed } = await admin
    .from("instagram_oauth_states")
    .update({ consumed_at: new Date().toISOString() })
    .eq("state", state)
    .is("consumed_at", null)
    .select("client_id, created_at")
    .maybeSingle();
  if (!claimed) return json({ error: "conexão já processada ou desconhecida — feche esta aba e tente conectar de novo" }, 400);
  if (Date.now() - new Date(claimed.created_at).getTime() > STATE_TTL_MS) {
    return json({ error: "state expired, please reconnect" }, 400);
  }

  const clientId = claimed.client_id as string;

  try {
    // 1. Short-lived token from the auth code — note this host is api.instagram.com, not
    // graph.facebook.com/graph.instagram.com like every other call in this function.
    const tokenRes = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: IG_LOGIN_APP_ID,
        client_secret: IG_LOGIN_APP_SECRET,
        grant_type: "authorization_code",
        redirect_uri: IG_LOGIN_REDIRECT_URI,
        code,
      }),
    });
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || tokenJson.error_message || tokenJson.error) {
      throw new Error(`falha ao trocar o código por token: ${JSON.stringify(tokenJson)}`);
    }
    // Historically this endpoint (shared lineage with the old Instagram Basic Display API)
    // could wrap the payload in a `data` array — handle both shapes defensively.
    const shortLived = Array.isArray(tokenJson.data) ? tokenJson.data[0] : tokenJson;
    const shortLivedToken = shortLived.access_token as string | undefined;
    // Step 1 can return 200 with a shape we don't recognize (no `access_token`, no `error`
    // either) — that silently fed an empty/undefined token into step 2 before, surfacing as
    // a confusing "Object with ID 'access_token' does not exist" from graph.instagram.com
    // instead of pointing at the real problem. Log the actual keys (never the token value)
    // so a future failure here is diagnosable from query_logs without guessing.
    console.log("ig_login step1 response keys:", Object.keys(tokenJson), "shortLived keys:", Object.keys(shortLived), "hasToken:", !!shortLivedToken, "permissions:", JSON.stringify(shortLived.permissions ?? tokenJson.permissions ?? null));
    if (!shortLivedToken) {
      throw new Error(`token de curta duração ausente na resposta: ${JSON.stringify(tokenJson)}`);
    }

    // 2. Exchange for a long-lived (~60 day) token — graph.instagram.com, not fb_exchange_token.
    // Both POST variants (query-string params, then a form-urlencoded body) were tried here
    // and both got rejected — the body-POST attempt's own error was explicit: "Unsupported
    // post request", i.e. Graph is telling us this endpoint doesn't take POST at all. Back to
    // GET with query params, exactly as Meta's own reference documents it; the code-100 seen
    // testing GET before this round of fixes most likely had a different, unrelated cause.
    const longLivedUrl = new URL("https://graph.instagram.com/access_token");
    longLivedUrl.searchParams.set("grant_type", "ig_exchange_token");
    longLivedUrl.searchParams.set("client_secret", IG_LOGIN_APP_SECRET);
    longLivedUrl.searchParams.set("access_token", shortLivedToken);
    const longLivedRes = await fetch(longLivedUrl.toString());
    const longLived = await longLivedRes.json();
    if (!longLivedRes.ok || longLived.error) {
      throw new Error(`falha ao gerar token de longa duração: ${JSON.stringify(longLived.error ?? longLived)}`);
    }
    const expiresInSeconds: number = longLived.expires_in ?? 60 * 24 * 60 * 60;
    const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

    // 3. This IS the connected account's identity — no Page, no lookup indirection needed.
    // `user_id` here plays the exact same role instagram_business_account_id already plays
    // for the Facebook-Page flow (it's the {ig-user-id} used by every publish call).
    const meUrl = new URL(`https://graph.instagram.com/${GRAPH_VERSION}/me`);
    meUrl.searchParams.set("fields", "user_id,username,account_type");
    meUrl.searchParams.set("access_token", longLived.access_token);
    const meRes = await fetch(meUrl.toString());
    const me = await meRes.json();
    if (!meRes.ok || me.error) throw new Error(`falha ao identificar a conta do Instagram: ${JSON.stringify(me.error ?? me)}`);

    const igUserId = String(me.user_id);

    // Same anti-hijack guard as the Facebook flow (section above), keyed by the IG account
    // id instead of a Page id since there's no Page here at all.
    const { data: takenRows } = await admin
      .from("instagram_connections")
      .select("instagram_business_account_id, client_id")
      .eq("status", "active")
      .neq("client_id", clientId);
    const alreadyTaken = (takenRows ?? []).some((r) => r.instagram_business_account_id === igUserId);
    if (alreadyTaken) {
      return json(
        { error: "essa conta do Instagram já está conectada a outro cliente — desconecte-a antes de reatribuir" },
        422,
      );
    }

    // Se a pessoa autorizou comentários e mensagens (UauChat), assina a conta nos webhooks do app.
    // Best-effort: um erro aqui não derruba a conexão, só fica no log.
    const grantedScopes = String(shortLived.permissions ?? tokenJson.permissions ?? "");
    if (grantedScopes.includes("instagram_business_manage_comments") && grantedScopes.includes("instagram_business_manage_messages")) {
      try {
        const subUrl = new URL(`https://graph.instagram.com/${GRAPH_VERSION}/${igUserId}/subscribed_apps`);
        subUrl.searchParams.set("subscribed_fields", IG_CHAT_WEBHOOK_FIELDS);
        subUrl.searchParams.set("access_token", longLived.access_token);
        const subRes = await fetch(subUrl.toString(), { method: "POST" });
        const sub = await subRes.json();
        console.log("ig_login webhook subscribe:", subRes.status, JSON.stringify(sub?.error ?? sub));
      } catch (e) {
        console.error("ig_login webhook subscribe failed:", e instanceof Error ? e.message : String(e));
      }
    }

    return await finalizeConnection(admin, clientId, {
      auth_provider: "instagram_login",
      facebook_page_id: null,
      facebook_page_name: null,
      instagram_business_account_id: igUserId,
      instagram_username: (me.username as string | undefined) ?? null,
      access_token: longLived.access_token,
      token_expires_at: tokenExpiresAt,
    });
  } catch (e) {
    return json({ error: String(e) }, 502);
  }
}

// Quando o Instagram recusa a autorização (ex.: conta que não pode dar a permissão de métricas), a tela de retorno oferece conectar de novo sem métricas.
async function handleRestartWithoutMetrics(admin: ReturnType<typeof createClient>, userId: string, body: { state?: string }, agencyId: string | null) {
  if (!body.state) return json({ error: "state is required" }, 400);
  const { data: row } = await admin.from("instagram_oauth_states").select("client_id").eq("state", body.state).maybeSingle();
  if (!row?.client_id) return json({ error: "conexão desconhecida — comece de novo pelo cliente" }, 404);
  return await handleStartIgLogin(admin, userId, { client_id: row.client_id as string, with_metrics: false }, agencyId);
}

async function handleDisconnect(admin: ReturnType<typeof createClient>, body: { client_id?: string }, agencyId: string | null) {
  const clientId = body.client_id;
  if (!clientId) return json({ error: "client_id is required" }, 400);
  if (!(await clientInAgency(admin, clientId, agencyId))) return json({ error: "client not found" }, 404);
  // Clearing access_token (not just flipping status) is what makes "Desconectar Instagram"
  // an actual data-deletion action, not just a UI toggle — required for this to honestly
  // back the app's Instagram Data Deletion Instructions.
  const { error } = await admin
    .from("instagram_connections")
    .update({ status: "revoked", access_token: null })
    .eq("client_id", clientId);
  if (error) throw error;
  // Desconectar também apaga as métricas guardadas desse cliente (conta, posts e público), como diz a página de exclusão de dados.
  for (const table of ["instagram_metric_snapshots", "instagram_media_insights", "instagram_audience_snapshots"]) {
    const { error: delError } = await admin.from(table).delete().eq("client_id", clientId);
    if (delError) throw delError;
  }
  return json({ success: true });
}

async function handleStatus(admin: ReturnType<typeof createClient>, body: { client_id?: string }, agencyId: string | null) {
  const clientId = body.client_id;
  if (!agencyId) return json({ connections: [] });
  const { data: agencyClients } = await admin.from("clients").select("id").eq("agency_id", agencyId);
  const allowed = (agencyClients ?? []).map((c: { id: string }) => c.id);
  let query = admin
    .from("instagram_connections")
    .select("client_id, status, auth_provider, facebook_page_name, instagram_username, token_expires_at, last_error")
    .in("client_id", allowed);
  if (clientId) query = query.eq("client_id", clientId);
  const { data, error } = await query;
  if (error) throw error;
  return json({ connections: data ?? [] });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action as string | undefined;

    // "status" is read-only (never exposes access_token) and is safe for any
    // authenticated team member to call, not just admins — everything else that
    // creates/revokes a connection is admin-gated.
    if (action === "status") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "missing authorization" }, 401);
      const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData, error: userError } = await userClient.auth.getUser();
      if (userError || !userData?.user) return json({ error: "invalid session" }, 401);
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { data: agencyId } = await userClient.rpc("current_agency_id");
      return await handleStatus(admin, body, (agencyId as string | null) ?? null);
    }

    const { admin, userId, agencyId } = await requireFeaturePermission(req, "action_instagram_connect");

    switch (action) {
      case "start":
        return await handleStart(admin, userId, body, agencyId);
      case "callback":
        return await handleCallback(admin, body);
      case "select_page":
        return await handleSelectPage(admin, body);
      case "start_ig_login":
        return await handleStartIgLogin(admin, userId, body, agencyId);
      case "callback_ig_login":
        return await handleCallbackIgLogin(admin, body);
      case "restart_ig_login_without_metrics":
        return await handleRestartWithoutMetrics(admin, userId, body, agencyId);
      case "disconnect":
        return await handleDisconnect(admin, body, agencyId);
      default:
        return json({ error: `unknown action: ${action}` }, 400);
    }
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: String(e) }, 500);
  }
});
