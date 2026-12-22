import { describe, expect, it } from "vitest";

import { allSigned, newSigners, updateSigners, validWebhook, webhookDocumentId, type ApiSignature } from "../../../../supabase/functions/_shared/autentique";

const api = (public_id: string, name: string | null, action = true): ApiSignature =>
  ({ public_id, name, action: action ? { name: "SIGN" } : null, link: action ? { short_link: `https://assina/${public_id}` } : null });
const wanted = [{ role: "cliente" as const, name: "Ana" }, { role: "agencia" as const, name: "Beto" }];

describe("assinantes", () => {
  it("liga cada um ao seu link e ignora o dono da conta", () => {
    const signers = newSigners(wanted, [api("dono", "Conta", false), api("2", "Beto"), api("1", "Ana")]);
    expect(signers.map((s) => [s.role, s.publicId, s.link])).toEqual([["cliente", "1", "https://assina/1"], ["agencia", "2", "https://assina/2"]]);
  });

  it("sem os nomes na resposta, segue a ordem do pedido", () => {
    expect(newSigners(wanted, [api("1", null), api("2", null)]).map((s) => s.publicId)).toEqual(["1", "2"]);
  });

  it("acha a conta da agência pelo e-mail, sem link, mesmo com nome igual ao do cliente", () => {
    const owner: ApiSignature = { ...api("eu", "Ana", false), action: { name: "SIGN" }, email: "Eu@agencia.com" };
    const signers = newSigners([{ role: "cliente", name: "Ana" }, { role: "agencia", name: "Ana", email: "eu@agencia.com" }], [owner, api("1", "Ana")]);
    expect(signers.map((s) => [s.role, s.publicId, s.link])).toEqual([["cliente", "1", "https://assina/1"], ["agencia", "eu", null]]);
  });

  it("falha quando falta um assinante", () => {
    expect(() => newSigners(wanted, [api("1", "Ana")])).toThrow();
  });

  it("só está assinado quando todos assinaram", () => {
    const sent = newSigners(wanted, [api("1", "Ana"), api("2", "Beto")]);
    const first = updateSigners(sent, [{ ...api("1", "Ana"), signed: { created_at: "2026-12-22T10:00:00Z" } }]);
    expect(first[0].signedAt).toBe("2026-12-22T10:00:00Z");
    expect(allSigned(first)).toBe(false);
    const both = updateSigners(first, [{ ...api("2", "Beto"), signed: { created_at: "2026-12-22T11:00:00Z" } }]);
    expect(both[0].signedAt).toBe("2026-12-22T10:00:00Z");
    expect(allSigned(both)).toBe(true);
    expect(allSigned([])).toBe(false);
  });
});

describe("aviso da Autentique", () => {
  // HMAC-SHA256 de "corpo" com a chave "segredo", calculado fora da função
  const digest = "e91230a484e9425f85f8375e6a21b2a67662dbb11fb323f4e6be17fd290e2b5f";

  it("confere a assinatura do corpo", async () => {
    expect(await validWebhook("corpo", digest, "segredo")).toBe(true);
    expect(await validWebhook("outro corpo", digest, "segredo")).toBe(false);
    expect(await validWebhook("corpo", digest, "")).toBe(false);
    expect(await validWebhook("corpo", "", "segredo")).toBe(false);
  });

  it("acha o documento no evento de documento e no de assinatura", () => {
    expect(webhookDocumentId({ event: { type: "document.finished", data: { id: "d1", object: "document" } } })).toBe("d1");
    expect(webhookDocumentId({ event: { type: "signature.accepted", data: { public_id: "s", document: "d2" } } })).toBe("d2");
    expect(webhookDocumentId({})).toBeNull();
  });
});
