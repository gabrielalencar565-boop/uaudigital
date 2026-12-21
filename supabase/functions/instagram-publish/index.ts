// Publishes a Cronograma publication to its client's Instagram, via the Instagram Graph
// API's two-step container flow (create container -> [poll until processed] -> publish).
// Two entry points share the same core logic (see whatsapp-dispatch for the precedent of
// one function handling both a manual action and a cron-driven scan):
//   - action "publish_one": manual "Publicar agora" button, one publication, requires a
//     real user session.
//   - action "run_schedules": called by pg_cron via pg_net on a timer, scans everything
//     due AND explicitly cleared (calendar_publications.instagram_scheduled = true — set by
//     the team via the per-publication "Agendar" button or the cycle-wide "Agendar
//     publicações" action) and publishes each in turn. Authenticated by a shared secret
//     header instead of a Supabase JWT, since pg_net has no user session to attach.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { planFeedCrops, renderUrl } from "./feed-fit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GRAPH_VERSION = "v21.0";

// Video/Reels containers process asynchronously on Meta's side; this bounds how long a
// single item can block one function invocation before giving up (the item stays
// retryable on the next cron tick either way, see the backoff logic in handleRunSchedules).
// A real ~33MB Reel was observed taking noticeably longer than the old 80s budget to
// finish processing, so this is generous — 45 * 4s = 180s — while still comfortably
// inside Supabase's own platform execution ceiling (150s+, see drive-upload's own note
// on this) so a genuinely-stuck poll hits *this* timeout and gets a real error recorded,
// instead of the whole function being killed externally first with nothing written down.
const POLL_INTERVAL_MS = 4000;
const POLL_MAX_ATTEMPTS = 45;
const RETRY_BACKOFF_MS = 15 * 60 * 1000;
// Every single Graph API call gets its own bound — without this, a stalled connection to
// Meta (not an error, just silence) hangs the `fetch` indefinitely with no JS exception
// ever thrown, so the try/catch below never runs and the row is left stuck on
// "publishing" forever with no error recorded. This is exactly what was happening.
const REQUEST_TIMEOUT_MS = 25_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    if (controller.signal.aborted) throw new Error(`request to ${url} timed out after ${timeoutMs}ms`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Which Graph host to call depends on how the client's Instagram was connected — Facebook
// Page connections use graph.facebook.com (Page-derived token), Instagram Login
// connections use graph.instagram.com (token scoped directly to the IG account). Same
// endpoint shapes/params on both hosts, only the host and the token's origin differ.
type GraphHost = "graph.facebook.com" | "graph.instagram.com";

function graphHostForProvider(authProvider: string): GraphHost {
  return authProvider === "instagram_login" ? "graph.instagram.com" : "graph.facebook.com";
}

async function graphPost(graphHost: GraphHost, path: string, accessToken: string, params: Record<string, string>) {
  const res = await fetchWithTimeout(`https://${graphHost}/${GRAPH_VERSION}/${path}`, {
    method: "POST",
    body: new URLSearchParams({ ...params, access_token: accessToken }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Graph API error on ${path}: ${JSON.stringify(data.error ?? data)}`);
  return data;
}

async function graphGet(graphHost: GraphHost, path: string, accessToken: string, params: Record<string, string> = {}) {
  const url = new URL(`https://${graphHost}/${GRAPH_VERSION}/${path}`);
  url.searchParams.set("access_token", accessToken);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetchWithTimeout(url.toString(), {});
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Graph API error on ${path}: ${JSON.stringify(data.error ?? data)}`);
  return data;
}

async function waitUntilFinished(graphHost: GraphHost, creationId: string, accessToken: string) {
  for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
    const status = await graphGet(graphHost, creationId, accessToken, { fields: "status_code" });
    if (status.status_code === "FINISHED") return;
    if (status.status_code === "ERROR") throw new Error(`processamento falhou no Instagram (creation ${creationId})`);
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
  throw new Error(`tempo esgotado esperando o Instagram processar a mídia (creation ${creationId})`);
}

type MediaItem = { url: string; type: string | null };

// Instagram "collab" invites (feed, carousel and Reels — Stories don't take them). Re-validated here
// even though the column has a check: whatever reaches Meta must be a plain username.
function collaboratorParams(publication: { collaborators?: string[] | null }): Record<string, string> {
  const names = (publication.collaborators ?? []).map((n) => String(n).replace(/^@/, "").trim().toLowerCase()).filter((n) => /^[a-z0-9._]{1,30}$/.test(n)).slice(0, 3);
  return names.length > 0 ? { collaborators: JSON.stringify(names) } : {};
}

// ── Proporção das imagens do feed ──
// O Instagram NÃO recorta: uma página fora da proporção das outras sai com faixas pretas nas laterais (aconteceu num carrossel cuja 3ª foto era 3:4).
// Antes de criar os contêineres lemos só o cabeçalho de cada imagem (PNG, JPEG ou WebP) para saber largura e altura, sem baixar o arquivo inteiro.
// Se não der para ler (rede, formato estranho), a checagem é ignorada — ela só barra um erro certo, nunca trava uma publicação por dúvida.
function parseImageSize(b: Uint8Array): { w: number; h: number } | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { w: dv.getUint32(16), h: dv.getUint32(20) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let orientation = 1;
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        const h = (b[i + 5] << 8) | b[i + 6];
        const w = (b[i + 7] << 8) | b[i + 8];
        return orientation >= 5 && orientation <= 8 ? { w: h, h: w } : { w, h };
      }
      const len = (b[i + 2] << 8) | b[i + 3];
      // APP1 "Exif": a orientação 5–8 troca largura e altura na tela
      if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66 && i + 4 + len <= b.length) {
        const t = i + 10;
        const little = b[t] === 0x49;
        const u16 = (o: number) => (little ? b[t + o] | (b[t + o + 1] << 8) : (b[t + o] << 8) | b[t + o + 1]);
        const u32 = (o: number) => (little ? (b[t + o] | (b[t + o + 1] << 8) | (b[t + o + 2] << 16) | (b[t + o + 3] << 24)) >>> 0 : ((b[t + o] << 24) | (b[t + o + 1] << 16) | (b[t + o + 2] << 8) | b[t + o + 3]) >>> 0);
        const ifd = u32(4);
        const n = u16(ifd);
        for (let k = 0; k < n && t + ifd + 2 + k * 12 + 10 < b.length; k++) {
          if (u16(ifd + 2 + k * 12) === 0x0112) orientation = u16(ifd + 2 + k * 12 + 8);
        }
      }
      i += 2 + len;
    }
    return null;
  }
  if (b.length > 30 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === "VP8X") return { w: (b[24] | (b[25] << 8) | (b[26] << 16)) + 1, h: (b[27] | (b[28] << 8) | (b[29] << 16)) + 1 };
    if (chunk === "VP8 ") return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

async function readImageSize(url: string): Promise<{ w: number; h: number } | null> {
  try {
    const res = await fetchWithTimeout(url, { headers: { Range: "bytes=0-65535" } }, 15_000);
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < 65536) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.length;
    }
    await reader.cancel().catch(() => {});
    const buf = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { buf.set(c, o); o += c.length; }
    return parseImageSize(buf);
  } catch {
    return null;
  }
}

// Foto fora do formato não cancela mais a publicação: vai uma versão recortada (ver feed-fit.ts), feita pelo redimensionador do Storage.
// Arquivo que está no Drive é copiado para uma pasta temporária do Storage, que o publicador apaga no fim (tempPaths).
const FIT_BUCKET = "pm-attachments";

async function fitFeedImages(admin: ReturnType<typeof createClient>, publicationId: string, contentType: string, media: MediaItem[], tempPaths: string[]): Promise<MediaItem[]> {
  if (contentType !== "carrossel" && contentType !== "post" && contentType !== "foto") return media;
  const sizes = await Promise.all(media.map((m) => (m.type?.startsWith("video/") ? Promise.resolve(null) : readImageSize(m.url))));
  const crops = planFeedCrops(contentType, sizes);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

  const fitted: MediaItem[] = [];
  for (let i = 0; i < media.length; i++) {
    const item = media[i];
    const crop = crops[i];
    if (!crop) { fitted.push(item); continue; }
    const problem = `A imagem ${i + 1} está em ${sizes[i]!.w}×${sizes[i]!.h} e não consegui enquadrar sozinho. Reenquadre em 1080×1350 (4:5) e publique de novo.`;

    let url = renderUrl(supabaseUrl, item.url, crop);
    if (!url) {
      const res = await fetchWithTimeout(item.url, {}, 60_000);
      if (!res.ok) throw new Error(problem);
      const type = res.headers.get("content-type") || item.type || "image/jpeg";
      const path = `auto-fit/${publicationId}/${crypto.randomUUID()}.${(type.split("/")[1] || "jpeg").split(";")[0]}`;
      const { error } = await admin.storage.from(FIT_BUCKET).upload(path, await res.arrayBuffer(), { contentType: type });
      if (error) throw new Error(`${problem} (${error.message})`);
      tempPaths.push(path);
      url = renderUrl(supabaseUrl, admin.storage.from(FIT_BUCKET).getPublicUrl(path).data.publicUrl, crop);
    }

    // confere o que o Instagram vai receber antes de mandar
    const got = url ? await readImageSize(url) : null;
    const wanted = crop.width / crop.height;
    if (!url || !got || Math.abs(got.w / got.h - wanted) / wanted > 0.015) throw new Error(problem);
    fitted.push({ url, type: item.type });
  }
  return fitted;
}

async function fetchMediaForTask(admin: ReturnType<typeof createClient>, taskId: string): Promise<MediaItem[]> {
  // Only "final" content is client-facing/publishable — production materials
  // (category "material") are internal working files, same rule as the calendar's own
  // useTaskAttachmentsMap (src/features/calendario/hooks/use-calendar-data.ts).
  const { data, error } = await admin
    .from("pm_attachments")
    .select("public_url, file_type, file_name, order_index, created_at")
    .eq("task_id", taskId)
    .eq("category", "final")
    .order("order_index", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  const rows = ((data ?? []) as { public_url: string | null; file_type: string | null; file_name: string | null; order_index: number | null; created_at: string }[]).filter((a) => a.public_url);

  // Todo vídeo enviado vem com uma miniatura "<nome>-poster.jpg" (só serve de capa na tela). Ela NÃO é uma página: sem este filtro um carrossel
  // de vídeos saía com cada página duas vezes (o vídeo e a foto da miniatura) e um Story/vídeo podia pegar a miniatura no lugar do vídeo.
  // O vídeo herda a posição da própria miniatura, que é quem guarda a ordem escolhida em "Ordem das páginas do carrossel".
  const posterBase = (n: string | null) => (n && /-poster\.jpe?g$/i.test(n) ? n.replace(/-poster\.jpe?g$/i, "").toLowerCase() : null);
  const videoBase = (n: string | null) => (n ? n.replace(/\.[^./]+$/, "").toLowerCase() : null);
  const videoBases = new Set(rows.filter((r) => r.file_type?.startsWith("video/")).map((r) => videoBase(r.file_name)).filter((b): b is string => !!b));
  const posterOrder = new Map<string, number>();
  for (const r of rows) {
    const b = posterBase(r.file_name);
    if (b && videoBases.has(b) && !posterOrder.has(b)) posterOrder.set(b, r.order_index ?? 0);
  }
  return rows
    .filter((r) => { const b = posterBase(r.file_name); return !(r.file_type?.startsWith("image/") && b && videoBases.has(b)); })
    .map((r) => {
      const b = r.file_type?.startsWith("video/") ? videoBase(r.file_name) : null;
      return { url: r.public_url as string, type: r.file_type, order: (b && posterOrder.get(b)) ?? r.order_index ?? 0, created: r.created_at };
    })
    .sort((a, b) => a.order - b.order || a.created.localeCompare(b.created))
    .map(({ url, type }) => ({ url, type }));
}

// The chosen Reel cover can point at an attachment that isn't even one of this task's own
// media items (see PublicationPreviewPanel.tsx's "pinnedCandidate" — a cover can be pinned
// in from a different, PDF-stage task), so this has to look it up by id directly rather than
// reusing fetchMediaForTask's task-scoped query.
async function fetchCoverUrl(admin: ReturnType<typeof createClient>, coverAttachmentId: string | null): Promise<string | null> {
  if (!coverAttachmentId) return null;
  const { data } = await admin.from("pm_attachments").select("public_url").eq("id", coverAttachmentId).maybeSingle();
  return (data as { public_url: string | null } | null)?.public_url ?? null;
}

async function markFailed(admin: ReturnType<typeof createClient>, publicationId: string, message: string) {
  await admin
    .from("calendar_publications")
    .update({ instagram_status: "failed", instagram_error: message })
    .eq("id", publicationId);
  return { success: false, error: message };
}

// deno-lint-ignore no-explicit-any
async function publishToInstagram(admin: ReturnType<typeof createClient>, publication: any) {
  const { data: calendar } = await admin
    .from("publication_calendars")
    .select("client_id")
    .eq("id", publication.calendar_id)
    .maybeSingle();
  if (!calendar) return markFailed(admin, publication.id, "calendário da publicação não encontrado");

  // A collab invite goes to whoever owns the typed @, so every collaborator must have been confirmed (or be one of the
  // agency's own clients) before anything is sent — checked here too because scheduled posts and "Publicar agora" both end up here.
  if (publication.content_type !== "story" && (publication.collaborators ?? []).length > 0) {
    const { data: client } = await admin.from("clients").select("agency_id").eq("id", calendar.client_id).maybeSingle();
    const { data: unverified } = await admin.rpc("unverified_collaborators", { p_agency: client?.agency_id, p_names: publication.collaborators });
    if (Array.isArray(unverified) && unverified.length > 0) {
      return markFailed(admin, publication.id, `colaborador não conferido: ${unverified.map((n: string) => `@${n}`).join(", ")} — confira o perfil no campo Colaboradores antes de publicar`);
    }
  }

  const { data: connection } = await admin
    .from("instagram_connections")
    .select("instagram_business_account_id, access_token, status, auth_provider")
    .eq("client_id", calendar.client_id)
    .maybeSingle();
  if (!connection || connection.status !== "active") {
    return markFailed(admin, publication.id, "cliente sem conexão ativa com o Instagram");
  }

  const igUserId = connection.instagram_business_account_id as string;
  const accessToken = connection.access_token as string;
  const graphHost = graphHostForProvider(connection.auth_provider as string);

  await admin
    .from("calendar_publications")
    .update({ instagram_status: "publishing", instagram_publish_attempted_at: new Date().toISOString(), instagram_error: null })
    .eq("id", publication.id);

  const tempPaths: string[] = [];
  try {
    if (publication.content_type === "outro") throw new Error("tipo de conteúdo não suportado para publicação automática");

    const attachments = await fetchMediaForTask(admin, publication.task_id);
    if (attachments.length === 0) throw new Error("nenhum anexo final encontrado para publicar");
    const media = await fitFeedImages(admin, publication.id, publication.content_type as string, attachments, tempPaths);

    let creationId: string;

    if (publication.content_type === "story") {
      // Stories only take a single image or video, and the Graph API rejects a caption
      // param on this media_type (no text-overlay support via the Content Publishing API).
      const item = media[0];
      const isVideo = item.type?.startsWith("video/") ?? false;
      const container = await graphPost(graphHost, `${igUserId}/media`, accessToken, {
        media_type: "STORIES",
        ...(isVideo ? { video_url: item.url } : { image_url: item.url }),
      });
      // Written before the wait below so a container that's still processing when this
      // invocation gets cut off leaves a trail instead of being silently orphaned.
      // Waiting for FINISHED regardless of media type — not just for video — because photo
      // containers can also still be processing when media_publish is called right after
      // creating them, which Meta rejects with "Media ID is not available" (error 9007 /
      // subcode 2207027, confirmed happening in production). The wait is a no-op (single
      // quick poll) when the container is already finished, so this costs nothing in the
      // common case.
      await admin.from("calendar_publications").update({ instagram_creation_id: container.id }).eq("id", publication.id);
      await waitUntilFinished(graphHost, container.id, accessToken);
      creationId = container.id;
    } else if (publication.content_type === "carrossel") {
      if (media.length < 2) throw new Error("carrossel precisa de pelo menos 2 mídias");
      const childIds: string[] = [];
      for (const item of media) {
        const isVideo = item.type?.startsWith("video/") ?? false;
        const child = await graphPost(graphHost, `${igUserId}/media`, accessToken, {
          is_carousel_item: "true",
          ...(isVideo ? { video_url: item.url, media_type: "VIDEO" } : { image_url: item.url }),
        });
        // See the Stories branch above — waiting regardless of media type.
        await waitUntilFinished(graphHost, child.id, accessToken);
        childIds.push(child.id);
      }
      const parent = await graphPost(graphHost, `${igUserId}/media`, accessToken, {
        media_type: "CAROUSEL",
        children: childIds.join(","),
        caption: publication.caption ?? "",
        ...collaboratorParams(publication),
      });
      await admin.from("calendar_publications").update({ instagram_creation_id: parent.id }).eq("id", publication.id);
      await waitUntilFinished(graphHost, parent.id, accessToken);
      creationId = parent.id;
    } else {
      const isReel = publication.content_type === "reel";
      // Vídeo horizontal só do feed: sobe como vídeo comum (media_type VIDEO), sem capa nem formato de Reels
      const isFeedVideo = publication.content_type === "video_feed";
      // Prefer the actual video attachment over media[0] — a cover image uploaded to the
      // same task can share the "final" category and sort ahead of the video (same
      // order_index/created_at tie), which would otherwise send an image as video_url.
      const item = (isReel || isFeedVideo ? media.find((m) => m.type?.startsWith("video/")) : undefined) ?? media[0];
      const isVideo = isReel || isFeedVideo || (item.type?.startsWith("video/") ?? false);
      // Reels support a custom cover image (cover_url takes priority over Meta's own
      // auto-picked frame) — the team's chosen "Capa do Reel" was being uploaded and shown
      // in-app but never actually sent to Meta, so posts always used Instagram's own
      // auto-selected frame instead of the chosen cover.
      const coverUrl = isReel ? await fetchCoverUrl(admin, publication.cover_attachment_id) : null;
      const container = await graphPost(graphHost, `${igUserId}/media`, accessToken, {
        caption: publication.caption ?? "",
        ...collaboratorParams(publication),
        ...(isVideo ? { video_url: item.url, media_type: isReel ? "REELS" : "VIDEO" } : { image_url: item.url }),
        ...(coverUrl ? { cover_url: coverUrl } : {}),
      });
      // Same reasoning as the Stories branch above — persist before the wait, and wait
      // regardless of media type (photos can be caught mid-processing too).
      await admin.from("calendar_publications").update({ instagram_creation_id: container.id }).eq("id", publication.id);
      await waitUntilFinished(graphHost, container.id, accessToken);
      creationId = container.id;
    }

    await admin.from("calendar_publications").update({ instagram_creation_id: creationId }).eq("id", publication.id);

    const published = await graphPost(graphHost, `${igUserId}/media_publish`, accessToken, { creation_id: creationId });

    let permalink: string | null = null;
    try {
      const info = await graphGet(graphHost, published.id, accessToken, { fields: "permalink" });
      permalink = info.permalink ?? null;
    } catch {
      // Best-effort only — the publish itself already succeeded.
    }

    await admin
      .from("calendar_publications")
      .update({
        instagram_status: "published",
        instagram_media_id: published.id,
        instagram_permalink: permalink,
        instagram_published_at: new Date().toISOString(),
        instagram_error: null,
      })
      .eq("id", publication.id);

    return { success: true, media_id: published.id, permalink };
  } catch (e) {
    const reason = String((e as Error)?.message ?? e);
    // o Instagram trata todo vídeo como Reels e pode recusar vídeo de feed pela API: diz o que fazer
    const hint = publication.content_type === "video_feed"
      ? " — Se o Instagram não aceitar vídeo de feed pela API, publique pelo app e use \"Marcar como publicado\"."
      : "";
    return markFailed(admin, publication.id, `${reason}${hint}`);
  } finally {
    if (tempPaths.length > 0) await admin.storage.from(FIT_BUCKET).remove(tempPaths).catch(() => {});
  }
}

async function handlePublishOne(admin: ReturnType<typeof createClient>, body: { publication_id?: string }) {
  const publicationId = body.publication_id;
  if (!publicationId) return json({ error: "publication_id is required" }, 400);
  const { data: publication } = await admin.from("calendar_publications").select("*").eq("id", publicationId).maybeSingle();
  if (!publication) return json({ error: "publicação não encontrada" }, 404);
  const result = await publishToInstagram(admin, publication);
  return json(result, result.success ? 200 : 502);
}

// Instagram Login tokens (unlike the Facebook Page tokens used by the older flow) must be
// proactively refreshed before they expire (~60 days) — Meta's refresh endpoint rejects an
// already-expired token outright, there's no way to recover after the fact. Scoped to
// auth_provider = 'instagram_login' only; Facebook Page connections are untouched (they
// have no refresh mechanism today, same as before this migration). Called by a cron job on
// a timer, same X-Cron-Secret gate as "run_schedules" below — actually registering that
// cron.schedule(...) is a manual, documented follow-up (see project plan), matching how
// run_schedules' own cron trigger was set up outside of any tracked migration.
async function handleRefreshTokens(admin: ReturnType<typeof createClient>) {
  const soonIso = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const { data: connections, error } = await admin
    .from("instagram_connections")
    .select("client_id, access_token, token_expires_at")
    .eq("auth_provider", "instagram_login")
    .eq("status", "active")
    .lte("token_expires_at", soonIso);
  if (error) throw error;

  const results = await Promise.allSettled(
    ((connections ?? []) as { client_id: string; access_token: string }[]).map(async (conn) => {
      // Same method quirk as the initial ig_exchange_token call in instagram-connect: Meta's
      // docs show GET, but the live API rejects GET here with "Unsupported request - method
      // type: get" — POST works.
      const url = new URL("https://graph.instagram.com/refresh_access_token");
      url.searchParams.set("grant_type", "ig_refresh_token");
      url.searchParams.set("access_token", conn.access_token);
      const res = await fetchWithTimeout(url.toString(), { method: "POST" });
      const data = await res.json();
      if (!res.ok || data.error) {
        const message = `falha ao renovar token: ${JSON.stringify(data.error ?? data)}`;
        await admin.from("instagram_connections").update({ status: "error", last_error: message }).eq("client_id", conn.client_id);
        throw new Error(message);
      }
      const expiresInSeconds: number = data.expires_in ?? 60 * 24 * 60 * 60;
      const tokenExpiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();
      await admin
        .from("instagram_connections")
        .update({ access_token: data.access_token, token_expires_at: tokenExpiresAt, last_error: null })
        .eq("client_id", conn.client_id);
      return conn.client_id;
    }),
  );

  const refreshed = results.filter((r) => r.status === "fulfilled").length;
  const failed = results.filter((r) => r.status === "rejected").map((r) => String((r as PromiseRejectedResult).reason));
  return json({ refreshed, failed });
}

async function handleRunSchedules(admin: ReturnType<typeof createClient>) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const { data: candidates, error } = await admin
    .from("calendar_publications")
    .select("*")
    .not("publish_date", "is", null)
    .not("publish_time", "is", null)
    .eq("instagram_scheduled", true)
    .eq("instagram_hold", false) // em espera (atrasado quando o Instagram foi reconectado): só sai depois que alguém decide
    .in("instagram_status", ["not_published", "failed", "publishing"])
    .is("deleted_at", null) // removida do calendário (lixeira) não é publicada
    .lte("publish_date", todayIso);
  if (error) throw error;

  const now = Date.now();
  // publish_date/publish_time are naive wall-clock values entered by the team via the same
  // picker used everywhere else in the Cronograma, meaning America/Sao_Paulo local time —
  // the agency is Brazil-only. Edge Functions run with TZ=UTC, so parsing the bare string
  // (no offset) would silently read it as UTC and fire 3h early. Brazil has had no DST
  // since 2019, so the -03:00 offset is safe to hardcode rather than needing a TZ database.
  const due = ((candidates ?? []) as { id: string; publish_date: string; publish_time: string; instagram_status: string; instagram_publish_attempted_at: string | null }[]).filter((p) => {
    const scheduledAt = new Date(`${p.publish_date}T${p.publish_time}-03:00`).getTime();
    if (scheduledAt > now) return false;
    if (p.instagram_status !== "not_published") {
      // "failed" or stuck "publishing" (e.g. the function was killed mid-flight) — only
      // retry after a cooldown, so a persistently broken item doesn't get hammered every
      // cron tick.
      if (!p.instagram_publish_attempted_at) return true;
      return now - new Date(p.instagram_publish_attempted_at).getTime() > RETRY_BACKOFF_MS;
    }
    return true;
  });

  // Processed concurrently, not one at a time — each video/reel can take up to
  // POLL_MAX_ATTEMPTS * POLL_INTERVAL_MS (~3 minutes) to finish processing, and this scan
  // only gets 5 minutes before the next cron tick starts a fresh one. On a day with several
  // Reels due in the same slot, a sequential loop meant only the first one or two ever got
  // touched — the rest sat at instagram_status "not_published" with no attempt recorded at
  // all, for hours, until they happened to reach the front of the queue. Every candidate
  // here belongs to a different publication (own row, own client), so there's no shared
  // state to race on, and different clients' Instagram accounts don't share rate limits.
  const results = await Promise.allSettled(
    // deno-lint-ignore no-explicit-any
    (due as any[]).map(async (publication) => {
      const { data: full } = await admin.from("calendar_publications").select("*").eq("id", publication.id).maybeSingle();
      if (!full) return null;
      const result = await publishToInstagram(admin, full);
      return { id: full.id, ...result };
    }),
  );

  const processed = results
    .map((r) => (r.status === "fulfilled" ? r.value : { success: false, error: String(r.reason) }))
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return json({ processed: processed.length, results: processed });
}

// Post publicado que alguém apagou direto no Instagram: o Graph API responde "objeto não existe" (code 100, subcode 33) quando se pede o
// id dele. Essa mesma resposta também vem de falta de permissão, por isso só vale como "apagado" quando a conexão do cliente está
// funcionando (a conta responde) e o post em si não. Qualquer outra falha (token vencido, timeout, limite de uso) deixa tudo como está.
type MediaProbe = "exists" | "gone" | "unknown";

async function probeMedia(graphHost: GraphHost, mediaId: string, accessToken: string): Promise<MediaProbe> {
  try {
    await graphGet(graphHost, mediaId, accessToken, { fields: "id" });
    return "exists";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return /"code":\s*100\b/.test(msg) && /"error_subcode":\s*33\b/.test(msg) ? "gone" : "unknown";
  }
}

async function handleCheckDeleted(admin: ReturnType<typeof createClient>, dryRun: boolean) {
  const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: pubs, error } = await admin
    .from("calendar_publications")
    .select("id, calendar_id, instagram_media_id")
    .eq("instagram_status", "published")
    .neq("content_type", "story") // story some sozinho do Instagram em 24h: não é "apagado"
    .is("instagram_deleted_at", null)
    .is("deleted_at", null)
    .not("instagram_media_id", "is", null)
    .gte("instagram_published_at", sinceIso)
    .limit(500);
  if (error) throw error;
  const list = (pubs ?? []) as { id: string; calendar_id: string; instagram_media_id: string }[];
  if (list.length === 0) return json({ checked: 0, deleted: [] });

  const { data: cals } = await admin.from("publication_calendars").select("id, client_id").in("id", [...new Set(list.map((p) => p.calendar_id))]);
  const clientByCalendar = new Map(((cals ?? []) as { id: string; client_id: string }[]).map((c) => [c.id, c.client_id]));
  const byClient = new Map<string, typeof list>();
  for (const p of list) {
    const clientId = clientByCalendar.get(p.calendar_id);
    if (clientId) byClient.set(clientId, [...(byClient.get(clientId) ?? []), p]);
  }

  const deleted: string[] = [];
  let checked = 0;
  const skipped: string[] = [];
  await Promise.all([...byClient.entries()].map(async ([clientId, items]) => {
    const { data: conn } = await admin
      .from("instagram_connections")
      .select("instagram_business_account_id, access_token, status, auth_provider")
      .eq("client_id", clientId)
      .maybeSingle();
    if (!conn || conn.status !== "active" || !conn.access_token) return;
    const host = graphHostForProvider(conn.auth_provider as string);
    const token = conn.access_token as string;
    // a conexão precisa estar respondendo, senão "não encontrado" não prova nada
    try { await graphGet(host, conn.instagram_business_account_id as string, token, { fields: "id" }); } catch { skipped.push(clientId); return; }
    for (const p of items) {
      checked++;
      if ((await probeMedia(host, p.instagram_media_id, token)) !== "gone") continue;
      deleted.push(p.id);
      if (dryRun) continue;
      // mesmo efeito do botão "avisar" do Cronograma: volta a não publicado e deixa escolher nova data
      await admin.from("calendar_publications").update({
        instagram_status: "not_published", instagram_scheduled: false, instagram_media_id: null, instagram_creation_id: null,
        instagram_permalink: null, instagram_error: null, instagram_deleted_at: new Date().toISOString(),
      }).eq("id", p.id).eq("instagram_media_id", p.instagram_media_id);
    }
  }));
  return json({ checked, deleted, skippedClients: skipped.length, dryRun });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action as string | undefined;
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (action === "run_schedules") {
      const cronSecret = req.headers.get("X-Cron-Secret");
      // Verified against Vault (the same secret pg_cron itself reads to send this header)
      // instead of a separate Deno.env var, so the two can't drift out of sync again.
      const { data: validSecret } = await admin.rpc("verify_instagram_cron_secret", { candidate: cronSecret });
      if (!validSecret) return json({ error: "unauthorized" }, 401);
      return await handleRunSchedules(admin);
    }

    if (action === "refresh_tokens") {
      const cronSecret = req.headers.get("X-Cron-Secret");
      const { data: validSecret } = await admin.rpc("verify_instagram_cron_secret", { candidate: cronSecret });
      if (!validSecret) return json({ error: "unauthorized" }, 401);
      return await handleRefreshTokens(admin);
    }

    if (action === "check_deleted") {
      const cronSecret = req.headers.get("X-Cron-Secret");
      const { data: validSecret } = await admin.rpc("verify_instagram_cron_secret", { candidate: cronSecret });
      if (!validSecret) return json({ error: "unauthorized" }, 401);
      return await handleCheckDeleted(admin, body.dry_run === true);
    }

    if (action === "publish_one") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "missing authorization" }, 401);
      const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData, error: userError } = await userClient.auth.getUser();
      if (userError || !userData?.user) return json({ error: "invalid session" }, 401);
      // publishing runs with the service role, so first make sure the caller's own (RLS-scoped) view includes this
      // publication — otherwise anyone signed in could post to another agency's Instagram by id.
      if (!body.publication_id) return json({ error: "publication_id is required" }, 400);
      const { data: visible } = await userClient.from("calendar_publications").select("id").eq("id", body.publication_id).maybeSingle();
      if (!visible) return json({ error: "publicação não encontrada" }, 404);
      return await handlePublishOne(admin, body);
    }

    return json({ error: `unknown action: ${action}` }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
