// Assinatura do contrato pela Autentique: envia o PDF, devolve os links e guarda o contrato assinado.
// Segredos: AUTENTIQUE_API_TOKEN, AUTENTIQUE_AGENCY_ID (a agência dona da conta),
//           AUTENTIQUE_WEBHOOK_SECRET (opcional) e AUTENTIQUE_SANDBOX="true" para testar sem valor legal.
//   { action: "status" }                  -> { configured, sandbox }
//   form: onboardingId, clientSigner, file -> envia para assinatura
//   { action: "refresh", onboardingId }   -> busca o andamento
//   { action: "cancel", onboardingId }    -> apaga o envio
// Sem verify_jwt: o aviso da Autentique chega sem usuário e é conferido pela assinatura HMAC.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  ME, allSigned, createDocumentForm, deleteDocument, newSigners, readDocument, signDocument, updateSigners, validWebhook, webhookDocumentId, type Signer, type Wanted,
} from "../_shared/autentique.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const API = "https://api.autentique.com.br/v2/graphql";
const BUCKET = "client-documents";
const MAX_BYTES = 5 * 1024 * 1024; // limite do plano grátis da Autentique

const token = () => Deno.env.get("AUTENTIQUE_API_TOKEN") ?? "";
const sandbox = () => Deno.env.get("AUTENTIQUE_SANDBOX") === "true";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function autentique(body: FormData | { query: string }) {
  const isForm = body instanceof FormData;
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, ...(isForm ? {} : { "Content-Type": "application/json" }) },
    body: isForm ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.data || data.errors) {
    const why = data?.errors?.[0]?.message ?? data?.message ?? `erro ${res.status}`;
    throw new Error(`A Autentique recusou: ${why}`);
  }
  return data.data;
}

type Row = { onboarding_id: string; agency_id: string; document_id: string | null; sandbox: boolean; signers: Signer[]; signed_path: string | null };

/** Lê o andamento na Autentique e aplica no Fluxo: etapa feita quando o cliente assina, PDF guardado quando todos assinam. */
async function sync(db: SupabaseClient, row: Row) {
  if (!row.document_id) return row;
  const { document } = await autentique({ query: readDocument(row.document_id) });
  const signers = updateSigners(row.signers, document.signatures);
  const saved = await db.from("contract_signatures").update({ signers, updated_at: new Date().toISOString() }).eq("onboarding_id", row.onboarding_id);
  if (saved.error) throw saved.error;

  const client = signers.find((s) => s.role === "cliente");
  if (client?.signedAt) {
    const step = await db.from("onboarding_steps").update({ done_at: new Date(client.signedAt).toISOString() })
      .eq("onboarding_id", row.onboarding_id).eq("action", "contrato").is("done_at", null);
    if (step.error) throw step.error;
  }
  if (!row.signed_path && allSigned(signers) && document.files?.signed) await keepSigned(db, row, document.files.signed);
  return { ...row, signers };
}

async function keepSigned(db: SupabaseClient, row: Row, url: string) {
  // o token só vai para a própria Autentique
  const own = new URL(url).hostname.endsWith("autentique.com.br");
  const res = await fetch(url, own ? { headers: { Authorization: `Bearer ${token()}` } } : undefined);
  if (!res.ok) throw new Error("Não deu para baixar o contrato assinado.");
  const file = await res.arrayBuffer();
  const path = `${row.agency_id}/onboarding/${row.onboarding_id}/${crypto.randomUUID()}-Contrato_assinado.pdf`;
  const up = await db.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf" });
  if (up.error) throw up.error;

  // o aviso e o botão "Atualizar" podem chegar juntos: só quem marcar primeiro guarda o documento
  const won = await db.from("contract_signatures").update({ signed_path: path })
    .eq("onboarding_id", row.onboarding_id).is("signed_path", null).select("onboarding_id");
  if (won.error || !won.data?.length) {
    await db.storage.from(BUCKET).remove([path]);
    return;
  }

  // no modo de teste o fluxo é o mesmo, mas o arquivo diz que é teste
  const title = row.sandbox ? "Contrato assinado (teste)" : "Contrato assinado";
  const name = `${title}.pdf`;
  const onboarding = await db.from("onboardings").select("client_id").eq("id", row.onboarding_id).single();
  if (onboarding.error) throw onboarding.error;
  let kept;
  if (onboarding.data.client_id) {
    kept = await db.from("client_documents").insert({
      client_id: onboarding.data.client_id, agency_id: row.agency_id, title, kind: "contrato",
      note: "Assinado pela Autentique", url: null, storage_path: path, file_name: name, file_size: file.byteLength,
    });
  } else {
    const current = await db.from("onboarding_contracts").select("data").eq("onboarding_id", row.onboarding_id).maybeSingle();
    kept = await db.from("onboarding_contracts").upsert({
      onboarding_id: row.onboarding_id, agency_id: row.agency_id,
      data: { ...current.data?.data, file: { path, name, size: file.byteLength } }, updated_at: new Date().toISOString(),
    }, { onConflict: "onboarding_id" });
  }
  if (kept.error) {
    await db.from("contract_signatures").update({ signed_path: null }).eq("onboarding_id", row.onboarding_id);
    throw kept.error;
  }
}

async function webhook(db: SupabaseClient, req: Request, signature: string) {
  const raw = await req.text();
  if (!await validWebhook(raw, signature, Deno.env.get("AUTENTIQUE_WEBHOOK_SECRET") ?? "")) return json({ error: "unauthorized" }, 401);
  const id = webhookDocumentId(JSON.parse(raw));
  if (!id) return json({ ok: true });
  const { data, error } = await db.from("contract_signatures").select("*").eq("document_id", id).maybeSingle();
  if (error) return json({ error: "db" }, 500);
  // o conteúdo do aviso não é usado: o andamento vem sempre de uma consulta nossa
  if (data) await sync(db, data as Row);
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const hook = req.headers.get("x-autentique-signature");
    if (hook) return await webhook(db, req, hook);

    const authorization = req.headers.get("Authorization") ?? "";
    const { data: auth } = await db.auth.getUser(authorization.replace(/^Bearer /i, ""));
    if (!auth?.user) return json({ error: "unauthorized" }, 401);
    const { data: profile } = await db.from("profiles").select("agency_id").eq("user_id", auth.user.id).maybeSingle();
    // as mesmas regras do banco para quem pode ver contratos
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
    const allowed = await asUser.rpc("can_view_contracts");
    if (!profile?.agency_id || allowed.data !== true) return json({ error: "Sem permissão para contratos." }, 403);
    const agencyId = profile.agency_id as string;

    const isForm = (req.headers.get("Content-Type") ?? "").startsWith("multipart/form-data");
    const input = isForm ? await req.formData() : await req.json();
    const field = (key: string) => String((input instanceof FormData ? input.get(key) : input[key]) ?? "").trim();
    const action = isForm ? "send" : field("action");

    const configured = !!token() && Deno.env.get("AUTENTIQUE_AGENCY_ID") === agencyId;
    if (action === "status") return json({ configured, sandbox: sandbox() });
    if (!configured) return json({ error: "A assinatura online ainda não foi configurada." }, 400);

    const onboarding = await db.from("onboardings").select("id, name").eq("id", field("onboardingId")).eq("agency_id", agencyId).maybeSingle();
    if (!onboarding.data) return json({ error: "Onboarding não encontrado." }, 404);
    const current = await db.from("contract_signatures").select("*").eq("onboarding_id", onboarding.data.id).maybeSingle();
    if (current.error) throw current.error;
    const row = current.data as Row | null;

    if (action === "refresh") return json({ signature: row && await sync(db, row) });

    if (action === "cancel") {
      if (!row) return json({ ok: true });
      // se a Autentique não achar o documento, o envio sai do Fluxo do mesmo jeito
      if (row.document_id) await autentique({ query: deleteDocument(row.document_id) }).catch((e) => console.error(e));
      const gone = await db.from("contract_signatures").delete().eq("onboarding_id", row.onboarding_id);
      if (gone.error) throw gone.error;
      return json({ ok: true });
    }

    if (action !== "send" || !(input instanceof FormData)) return json({ error: "invalid_action" }, 400);
    if (row) return json({ error: "Este contrato já foi enviado. Cancele o envio para mandar outro." }, 409);
    const file = input.get("file");
    if (!(file instanceof File) || file.type !== "application/pdf") return json({ error: "Envie o contrato em PDF." }, 400);
    if (file.size > MAX_BYTES) return json({ error: "O PDF passa de 5 MB, o limite da Autentique." }, 400);
    const clientSigner = field("clientSigner");
    if (!clientSigner) return json({ error: "Falta o nome de quem assina." }, 400);
    // a agência assina com a conta dona da chave, sem precisar abrir link
    const { me } = await autentique({ query: ME });
    const wanted: Wanted[] = [
      { role: "cliente", name: clientSigner },
      { role: "agencia", name: me.name || me.email, email: me.email },
    ];

    // a linha entra antes do envio: dois cliques não criam (nem cobram) dois documentos
    const reserved = await db.from("contract_signatures").insert({ onboarding_id: onboarding.data.id, agency_id: agencyId, sandbox: sandbox(), created_by: auth.user.id });
    if (reserved.error) return json({ error: "Este contrato já está sendo enviado." }, 409);
    let documentId: string;
    let signers: Signer[];
    try {
      const form = createDocumentForm(`Contrato - ${onboarding.data.name}`, wanted, sandbox(), file, "contrato.pdf");
      const { createDocument } = await autentique(form);
      documentId = createDocument.id;
      signers = newSigners(wanted, createDocument.signatures);
      const saved = await db.from("contract_signatures")
        .update({ document_id: documentId, signers, updated_at: new Date().toISOString() })
        .eq("onboarding_id", onboarding.data.id);
      if (saved.error) throw saved.error;
    } catch (failure) {
      await db.from("contract_signatures").delete().eq("onboarding_id", onboarding.data.id);
      throw failure;
    }

    // o documento já existe: se a assinatura automática falhar, o envio continua valendo
    try {
      await autentique({ query: signDocument(documentId) });
      const signedAt = new Date().toISOString();
      const saved = await db.from("contract_signatures")
        .update({ signers: signers.map((s) => (s.role === "agencia" ? { ...s, signedAt } : s)), updated_at: signedAt })
        .eq("onboarding_id", onboarding.data.id);
      if (saved.error) throw saved.error;
    } catch (failure) {
      console.error(failure);
      return json({ ok: true, warning: `Enviei, mas a sua assinatura automática falhou. ${(failure as Error).message}` });
    }
    return json({ ok: true });
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Não deu para falar com a Autentique." }, 500);
  }
});
