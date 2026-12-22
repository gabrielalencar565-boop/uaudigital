// Regras da assinatura pela Autentique, sem nada do Deno para dar para testar.
// Docs: https://docs.autentique.com.br/api

export type Signer = {
  role: "cliente" | "agencia";
  name: string;
  publicId: string;
  link: string | null;
  viewedAt: string | null;
  signedAt: string | null;
  rejectedAt: string | null;
};

export type Wanted = { role: Signer["role"]; name: string; email?: string };

export type ApiSignature = {
  public_id: string;
  name: string | null;
  email?: string | null;
  action: { name: string } | null;
  link: { short_link: string } | null;
  viewed?: { created_at: string } | null;
  signed?: { created_at: string } | null;
  rejected?: { created_at: string } | null;
};

export const CREATE_DOCUMENT = `mutation CreateDocumentMutation($document: DocumentInput!, $signers: [SignerInput!]!, $file: Upload!, $sandbox: Boolean) {
  createDocument(sandbox: $sandbox, document: $document, signers: $signers, file: $file) {
    id
    signatures { public_id name email action { name } link { short_link } }
  }
}`;

// o id vai escrito dentro da consulta, como nos exemplos da documentação
export const readDocument = (id: string) => `query {
  document(id: ${JSON.stringify(id)}) {
    id
    files { signed }
    signatures { public_id name action { name } link { short_link } viewed { created_at } signed { created_at } rejected { created_at } }
  }
}`;

/** A conta dona da chave: é ela que pode assinar sozinha, pela API. */
export const ME = `query { me { name email } }`;
export const signDocument = (id: string) => `mutation { signDocument(id: ${JSON.stringify(id)}) }`;

export const deleteDocument = (id: string) => `mutation { deleteDocument(id: ${JSON.stringify(id)}) }`;

/** O corpo "multipart" que a Autentique pede para receber o arquivo junto da mutation. */
export function createDocumentForm(name: string, signers: Wanted[], sandbox: boolean, file: Blob, fileName: string) {
  const form = new FormData();
  form.append("operations", JSON.stringify({
    query: CREATE_DOCUMENT,
    // com e-mail, a assinatura fica presa àquela conta; só com o nome, a Autentique devolve um link
    variables: { sandbox, document: { name }, signers: signers.map((s) => ({ ...(s.email ? { email: s.email } : { name: s.name }), action: "SIGN" })), file: null },
  }));
  form.append("map", JSON.stringify({ file: ["variables.file"] }));
  form.append("file", file, fileName);
  return form;
}

/** Liga cada assinante que pedimos ao que a Autentique devolveu (ela pode listar também o dono da conta, sem ação). */
export function newSigners(wanted: Wanted[], signatures: ApiSignature[]): Signer[] {
  const pool = signatures.filter((s) => s.action);
  const same = (w: Wanted, s: ApiSignature) => (w.email ? s.email?.toLowerCase() === w.email.toLowerCase() : s.name === w.name);
  // primeiro quem tem e-mail (não se confunde), depois pelo nome; o que sobrar segue a ordem do pedido
  const matched = new Map<Wanted, ApiSignature>();
  for (const w of [...wanted].sort((a, b) => Number(!!b.email) - Number(!!a.email))) {
    const at = pool.findIndex((s) => same(w, s));
    if (at >= 0) matched.set(w, pool.splice(at, 1)[0]);
  }
  return wanted.map((w) => {
    const { role, name } = w;
    const found = matched.get(w) ?? pool.shift();
    if (!found) throw new Error("A Autentique não devolveu todos os assinantes.");
    return { role, name, publicId: found.public_id, link: found.link?.short_link ?? null, viewedAt: null, signedAt: null, rejectedAt: null };
  });
}

/** Atualiza o andamento; o que já foi registrado não volta a ficar vazio. */
export function updateSigners(signers: Signer[], signatures: ApiSignature[]): Signer[] {
  return signers.map((signer) => {
    const found = signatures.find((s) => s.public_id === signer.publicId);
    return {
      ...signer,
      link: found?.link?.short_link ?? signer.link,
      viewedAt: found?.viewed?.created_at ?? signer.viewedAt,
      signedAt: found?.signed?.created_at ?? signer.signedAt,
      rejectedAt: found?.rejected?.created_at ?? signer.rejectedAt,
    };
  });
}

export const allSigned = (signers: Signer[]) => signers.length > 0 && signers.every((s) => !!s.signedAt);

/** O aviso só vale se o resumo HMAC-SHA256 do corpo, feito com o segredo do webhook, for o do cabeçalho. */
export async function validWebhook(rawBody: string, header: string, secret: string) {
  if (!secret || !header) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody)));
  const expected = [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
  const given = header.trim().toLowerCase();
  let diff = expected.length ^ given.length;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
  return diff === 0;
}

/**
 * O id do documento dentro do aviso. No evento de assinatura vem em `data.document`;
 * no de documento, `data` é o próprio documento (e `data.object` é só o texto "document").
 */
export function webhookDocumentId(body: unknown): string | null {
  const event = (body as { event?: { type?: string; data?: Record<string, unknown> } })?.event;
  const data = event?.data;
  if (!event?.type || !data) return null;
  const resource = (typeof data.object === "object" && data.object ? data.object : data) as Record<string, unknown>;
  const id = event.type.startsWith("document.") ? resource.id : resource.document;
  return typeof id === "string" ? id : null;
}
