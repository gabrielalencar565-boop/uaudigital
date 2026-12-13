// Lê as fotos de uma pasta do Drive compartilhada com a conta de serviço do Fluxo (só leitura), para o seletor de fotos.
// Segredo: GOOGLE_SERVICE_ACCOUNT_JSON (o arquivo de chave da conta de serviço). Só usuário logado de uma agência.
//   { action: "status" }                    -> { configured, email }
//   { action: "list", folder }              -> { folderId, files: [{ id, name }] }
//   { action: "image", folderId, fileId }   -> a foto reduzida (o navegador carimba a marca d'água)
//   { action: "original", folderId, fileId } -> o arquivo original, para baixar as fotos escolhidas
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DRIVE = "https://www.googleapis.com/drive/v3/files";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function serviceAccount(): { client_email: string; private_key: string } | null {
  try {
    const parsed = JSON.parse(Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") ?? "");
    return parsed.client_email && parsed.private_key ? parsed : null;
  } catch { return null; }
}

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let cached: { token: string; expires: number } | null = null;
async function accessToken(account: { client_email: string; private_key: string }) {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }))}`;
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(signature)}` }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(`google_token: ${data.error_description ?? data.error ?? res.status}`);
  cached = { token: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

const driveId = (value: string) => {
  const match = value.match(/folders\/([A-Za-z0-9_-]{10,})/) ?? value.match(/[?&]id=([A-Za-z0-9_-]{10,})/) ?? value.match(/^([A-Za-z0-9_-]{10,})$/);
  return match?.[1] ?? null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, "");
  const { data: auth } = await db.auth.getUser(jwt);
  if (!auth?.user) return json({ error: "unauthorized" }, 401);
  const { data: profile } = await db.from("profiles").select("agency_id").eq("user_id", auth.user.id).maybeSingle();
  if (!profile?.agency_id) return json({ error: "forbidden" }, 403);

  let payload: Record<string, unknown>;
  try { payload = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }

  const account = serviceAccount();
  if (payload.action === "status") return json({ configured: !!account, email: account?.client_email ?? null });
  if (!account) return json({ error: "A conexão com o Drive ainda não foi configurada." }, 400);

  try {
    const token = await accessToken(account);
    const headers = { Authorization: `Bearer ${token}` };

    if (payload.action === "list") {
      const folderId = driveId(String(payload.folder ?? "").trim());
      if (!folderId) return json({ error: "Esse link não parece ser de uma pasta do Drive." }, 400);
      const folder = await fetch(`${DRIVE}/${folderId}?fields=id,mimeType&supportsAllDrives=true`, { headers });
      if (!folder.ok) return json({ error: `O Fluxo não enxerga essa pasta. Compartilhe com ${account.client_email}.` }, 400);

      const files: { id: string; name: string }[] = [];
      let pageToken = "";
      do {
        const url = new URL(DRIVE);
        url.searchParams.set("q", `'${folderId}' in parents and mimeType contains 'image/' and trashed=false`);
        url.searchParams.set("fields", "nextPageToken,files(id,name)");
        url.searchParams.set("orderBy", "name_natural");
        url.searchParams.set("pageSize", "1000");
        url.searchParams.set("supportsAllDrives", "true");
        url.searchParams.set("includeItemsFromAllDrives", "true");
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const res = await fetch(url, { headers });
        if (!res.ok) throw new Error(`drive_list: ${res.status}`);
        const page = await res.json();
        files.push(...page.files);
        pageToken = page.nextPageToken ?? "";
      } while (pageToken && files.length < 3000);
      return json({ folderId, files });
    }

    if (payload.action === "image" || payload.action === "original") {
      const folderId = driveId(String(payload.folderId ?? ""));
      const fileId = driveId(String(payload.fileId ?? ""));
      if (!folderId || !fileId) return json({ error: "invalid_id" }, 400);
      const meta = await fetch(`${DRIVE}/${fileId}?fields=parents,thumbnailLink,mimeType&supportsAllDrives=true`, { headers });
      if (!meta.ok) return json({ error: "Foto não encontrada no Drive." }, 404);
      const file = await meta.json();
      if (!file.parents?.includes(folderId) || !String(file.mimeType).startsWith("image/")) return json({ error: "forbidden" }, 403);
      // o próprio Drive entrega a foto já reduzida; o original só é baixado se ele não tiver miniatura
      let image = payload.action === "image" && file.thumbnailLink ? await fetch(String(file.thumbnailLink).replace(/=s\d+$/, "=s1600"), { headers }) : null;
      if (!image?.ok) image = await fetch(`${DRIVE}/${fileId}?alt=media&supportsAllDrives=true`, { headers });
      if (!image.ok) return json({ error: "Não consegui baixar a foto." }, 502);
      // octet-stream: é o que faz o supabase-js devolver os bytes (Blob) no navegador
      return new Response(image.body, { headers: { ...corsHeaders, "Content-Type": "application/octet-stream" } });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (err) {
    console.error(err);
    return json({ error: "Falha ao falar com o Google Drive." }, 502);
  }
});
