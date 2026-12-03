// Webhook do Instagram (Meta) para o UauChat. Endpoint público (sem JWT): quem chama é a Meta.
//   GET  ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...  → devolve o challenge se o token bate com IG_WEBHOOK_VERIFY_TOKEN
//   POST { object: "instagram", entry: [{ id, changes: [{ field: "comments", value }], messaging: [...] }] }
//        → confere X-Hub-Signature-256 (segredo do app de Login do Instagram ou do app do Facebook) e trata os eventos.
// Etapa 1: só recebe, valida a assinatura e registra um resumo (sem texto de comentário) nos logs.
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

  let payload: any;
  try { payload = JSON.parse(raw); } catch { return text("ok"); }
  if (payload?.object !== "instagram") return text("ok");

  // Responde 200 sempre que a assinatura é válida: a Meta reenvia em caso de erro e isso duplicaria o envio.
  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "comments" && change.field !== "live_comments") continue;
        const v = change.value ?? {};
        console.log(JSON.stringify({
          evento: "comentario", conta: entry.id, comentario: v.id, autor: v.from?.id, post: v.media?.id, resposta_a: v.parent_id ?? null,
        }));
      }
      for (const m of entry.messaging ?? []) {
        console.log(JSON.stringify({
          evento: m.postback ? "postback" : m.message ? "mensagem" : "outro", conta: entry.id, de: m.sender?.id,
          payload: m.postback?.payload ?? m.message?.quick_reply?.payload ?? null,
        }));
      }
    }
  } catch (e) {
    console.error("instagram-webhook:", e instanceof Error ? e.message : String(e));
  }
  return text("ok");
});
