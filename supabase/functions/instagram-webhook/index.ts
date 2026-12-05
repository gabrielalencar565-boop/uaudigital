// Webhook do Instagram (Meta) para o UauChat. Endpoint público (sem JWT): quem chama é a Meta.
//   GET  ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...  → devolve o challenge se o token bate
//   POST { object: "instagram", entry: [{ id, changes: [{ field: "comments", value }], messaging: [...] }] }
//        → confere X-Hub-Signature-256 (segredo do app de Login do Instagram ou do app do Facebook) e roda o motor das automações:
//   1. comentário numa publicação com uma automação ativa que combina (post + palavra) → resposta pública (opcional) + DM com botão
//   2. toque no botão (postback) → se a automação exige seguir, confere se a pessoa segue a conta; segue → manda o link; não segue → pede para seguir
// Eventos de teste do painel da Meta (conta "0") rodam em modo simulado: só registram nos logs o que seria enviado.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const GRAPH = "https://graph.instagram.com/v21.0";

const text = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/plain" } });

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Os eventos podem vir assinados por um dos dois apps (Login do Instagram ou Login do Facebook).
async function validSignature(raw: string, header: string | null): Promise<boolean> {
  const signature = (header ?? "").replace(/^sha256=/, "");
  if (!signature) return false;
  const secrets = [Deno.env.get("INSTAGRAM_LOGIN_APP_SECRET"), Deno.env.get("META_APP_SECRET")].filter((s): s is string => !!s);
  for (const secret of secrets) {
    if (safeEqual(signature, await hmacHex(secret, raw))) return true;
  }
  return false;
}

// O token de verificação da Meta nunca fica no código: aqui só está o hash SHA-256 dele.
// IG_WEBHOOK_VERIFY_TOKEN (variável de ambiente), se existir, também é aceito.
const VERIFY_TOKEN_SHA256 = "54599939cdccaca8d68031e6a7e9f32b9a99e1869a9ba8e239196d12849bbdf0";

async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function validVerifyToken(token: string): Promise<boolean> {
  if (!token) return false;
  const fromEnv = Deno.env.get("IG_WEBHOOK_VERIFY_TOKEN");
  if (fromEnv && safeEqual(token, fromEnv)) return true;
  return safeEqual(await sha256Hex(token), VERIFY_TOKEN_SHA256);
}

// ───────────────────────────── Motor das automações ─────────────────────────────

// deno-lint-ignore no-explicit-any
type Any = any;
// deno-lint-ignore no-explicit-any
type Admin = any;

type Automation = {
  id: string; agency_id: string; client_id: string; active: boolean; media_id: string | null; keywords: string[]; match_mode: "contains" | "exact";
  public_replies: string[]; dm_text: string; dm_button_label: string; require_follow: boolean; not_following_text: string;
  not_following_button_label: string; final_text: string; final_link: string; final_link_label: string; runs: number;
};

// "Não diferencia maiúsculas nem acentos": minúsculas, sem acento, só letras/números separados por um espaço.
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchesKeywords(comment: string, keywords: string[], mode: "contains" | "exact"): boolean {
  const c = normalize(comment);
  if (!c) return false;
  return keywords.some((k) => {
    const kw = normalize(k);
    if (!kw) return false;
    return mode === "exact" ? c === kw : ` ${c} `.includes(` ${kw} `);
  });
}

function pickReply(replies: string[]): string | null {
  const list = replies.map((r) => r.trim()).filter(Boolean);
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

async function graph(token: string, path: string, init?: { method?: string; body?: Any }): Promise<Any> {
  const res = await fetch(`${GRAPH}/${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) throw new Error(JSON.stringify(data?.error ?? data));
  return data;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// DM com botão (modelo "button" do Instagram: até 640 caracteres de texto)
function buttonMessage(body: string, button: { type: "postback"; title: string; payload: string } | { type: "web_url"; title: string; url: string }) {
  const b = button.type === "postback" ? { type: "postback", title: clip(button.title, 20), payload: button.payload } : { type: "web_url", title: clip(button.title, 20), url: button.url };
  return { attachment: { type: "template", payload: { template_type: "button", text: clip(body, 640), buttons: [b] } } };
}

async function connectionFor(admin: Admin, igAccountId: string) {
  const { data } = await admin
    .from("instagram_connections")
    .select("client_id, access_token, status, auth_provider")
    .eq("instagram_business_account_id", igAccountId)
    .eq("auth_provider", "instagram_login")
    .maybeSingle();
  if (!data || data.status !== "active" || !data.access_token) return null;
  return data as { client_id: string; access_token: string };
}

async function setLog(admin: Admin, id: string, patch: { status?: string; error?: string | null }) {
  await admin.from("ig_message_log").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
}

// 1) comentário
async function handleComment(admin: Admin, igAccountId: string, v: Any) {
  const commentId: string | undefined = v?.id;
  const authorId: string | undefined = v?.from?.id;
  const mediaId: string | undefined = v?.media?.id;
  const commentText: string = typeof v?.text === "string" ? v.text : "";
  if (!commentId || !authorId) return;
  const dry = igAccountId === "0"; // evento de teste do painel da Meta
  // as respostas públicas da própria conta (e respostas a comentários) não disparam nada: evita laço
  if (authorId === igAccountId || (v?.parent_id && !dry)) return;

  const conn = dry ? null : await connectionFor(admin, igAccountId);
  if (!dry && !conn) { console.log(JSON.stringify({ motor: "sem_conexao_ativa", conta: igAccountId })); return; }

  let query = admin.from("ig_automations").select("*").eq("active", true);
  if (conn) query = query.eq("client_id", conn.client_id);
  const { data: autos } = await query;
  const candidates = ((autos ?? []) as Automation[])
    .filter((a) => !a.media_id || a.media_id === mediaId)
    .filter((a) => dry || matchesKeywords(commentText, a.keywords, a.match_mode))
    .sort((a, b) => Number(!!b.media_id) - Number(!!a.media_id)); // a automação do post específico vence a geral
  const auto = candidates[0];
  if (!auto) { console.log(JSON.stringify({ motor: "sem_automacao", conta: igAccountId, comentario: commentId })); return; }

  if (dry) {
    console.log(JSON.stringify({ motor: "simulado", automacao: auto.id, resposta_publica: pickReply(auto.public_replies), dm: clip(auto.dm_text, 80), botao: auto.dm_button_label }));
    return;
  }

  // o mesmo comentário nunca é tratado duas vezes (a Meta reenvia quando demora)
  const { data: seen } = await admin.from("ig_message_log").select("id").eq("comment_id", commentId).limit(1);
  if ((seen ?? []).length > 0) return;
  const { data: logRow, error: logErr } = await admin.from("ig_message_log").insert({
    agency_id: auto.agency_id, automation_id: auto.id, ig_user_id: authorId, ig_username: v?.from?.username ?? null,
    comment_id: commentId, comment_text: commentText.slice(0, 500), status: "comment_received",
  }).select("id").single();
  if (logErr || !logRow) { console.error("motor: log", logErr?.message); return; }

  const token = conn!.access_token;
  await admin.from("ig_automations").update({ runs: auto.runs + 1, last_run_at: new Date().toISOString() }).eq("id", auto.id);

  // resposta pública (se falhar, o direct segue: o direct é o que importa)
  const reply = pickReply(auto.public_replies);
  if (reply) {
    try { await graph(token, `${commentId}/replies`, { method: "POST", body: { message: reply } }); }
    catch (e) { console.error("motor: resposta publica:", e instanceof Error ? e.message : e); }
  }

  try {
    await graph(token, `${igAccountId}/messages`, {
      method: "POST",
      body: {
        recipient: { comment_id: commentId },
        message: buttonMessage(auto.dm_text, { type: "postback", title: auto.dm_button_label || "Quero o link", payload: `uc|${auto.id}|go` }),
      },
    });
    await setLog(admin, logRow.id, { status: "dm_sent" });
    console.log(JSON.stringify({ motor: "dm_enviado", automacao: auto.id }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setLog(admin, logRow.id, { status: "failed", error: msg.slice(0, 500) });
    console.error("motor: dm:", msg);
  }
}

// 2) toque no botão
async function handlePostback(admin: Admin, igAccountId: string, senderId: string, payload: string) {
  const [prefix, automationId, step] = payload.split("|");
  if (prefix !== "uc" || !automationId || (step !== "go" && step !== "retry")) return;
  const dry = igAccountId === "0";
  const { data: autoRow } = await admin.from("ig_automations").select("*").eq("id", automationId).maybeSingle();
  const auto = autoRow as Automation | null;
  if (!auto) return;
  if (dry) { console.log(JSON.stringify({ motor: "simulado_botao", automacao: auto.id, exige_seguir: auto.require_follow })); return; }
  const conn = await connectionFor(admin, igAccountId);
  if (!conn || conn.client_id !== auto.client_id) return;
  const token = conn.access_token;

  // registro mais recente dessa pessoa nessa automação
  const { data: last } = await admin.from("ig_message_log").select("id").eq("automation_id", auto.id).eq("ig_user_id", senderId).order("created_at", { ascending: false }).limit(1);
  const logId: string | undefined = last?.[0]?.id;
  const send = (message: Any) => graph(token, `${igAccountId}/messages`, { method: "POST", body: { recipient: { id: senderId }, message } });

  try {
    if (logId && step === "go") await setLog(admin, logId, { status: "button_clicked" });
    let follows = true;
    if (auto.require_follow) {
      const info = await graph(token, `${senderId}?fields=is_user_follow_business`);
      follows = info?.is_user_follow_business === true;
    }
    if (!follows) {
      await send(buttonMessage(auto.not_following_text, { type: "postback", title: auto.not_following_button_label || "Já te segui", payload: `uc|${auto.id}|retry` }));
      if (logId) await setLog(admin, logId, { status: "not_following" });
      console.log(JSON.stringify({ motor: "nao_segue", automacao: auto.id }));
      return;
    }
    const link = auto.final_link.trim();
    if (!/^https:\/\//i.test(link)) throw new Error("link final precisa começar com https://");
    await send(buttonMessage(auto.final_text || "Aqui está o seu link 👇", { type: "web_url", title: auto.final_link_label || "Acessar", url: link }));
    if (logId) await setLog(admin, logId, { status: "link_sent" });
    console.log(JSON.stringify({ motor: "link_enviado", automacao: auto.id }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (logId) await setLog(admin, logId, { status: "failed", error: msg.slice(0, 500) });
    console.error("motor: postback:", msg);
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token") ?? "";
    const challenge = url.searchParams.get("hub.challenge") ?? "";
    if (mode !== "subscribe" || !(await validVerifyToken(token))) return text("forbidden", 403);
    return text(challenge);
  }
  if (req.method !== "POST") return text("ok");

  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get("x-hub-signature-256")))) return text("invalid signature", 401);

  let payload: Any;
  try { payload = JSON.parse(raw); } catch { return text("ok"); }
  if (payload?.object !== "instagram") return text("ok");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Responde 200 sempre que a assinatura é válida: a Meta reenvia em caso de erro e isso duplicaria o envio.
  try {
    for (const entry of payload.entry ?? []) {
      const igAccountId = String(entry.id ?? "");
      for (const change of entry.changes ?? []) {
        if (change.field !== "comments" && change.field !== "live_comments") continue;
        const v = change.value ?? {};
        console.log(JSON.stringify({
          evento: "comentario", conta: entry.id, comentario: v.id, autor: v.from?.id, post: v.media?.id, resposta_a: v.parent_id ?? null,
        }));
        if (change.field === "comments") await handleComment(admin, igAccountId, v).catch((e) => console.error("motor: comentario:", e instanceof Error ? e.message : String(e)));
      }
      for (const m of entry.messaging ?? []) {
        console.log(JSON.stringify({
          evento: m.postback ? "postback" : m.message ? "mensagem" : "outro", conta: entry.id, de: m.sender?.id,
          payload: m.postback?.payload ?? m.message?.quick_reply?.payload ?? null,
        }));
        const pl: string | undefined = m.postback?.payload ?? m.message?.quick_reply?.payload;
        if (pl && m.sender?.id && String(m.sender.id) !== igAccountId) {
          await handlePostback(admin, igAccountId, String(m.sender.id), pl).catch((e) => console.error("motor: postback:", e instanceof Error ? e.message : String(e)));
        }
      }
    }
  } catch (e) {
    console.error("instagram-webhook:", e instanceof Error ? e.message : String(e));
  }
  return text("ok");
});
