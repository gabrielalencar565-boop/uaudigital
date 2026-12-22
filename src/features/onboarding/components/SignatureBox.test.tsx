import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignatureBox } from "./SignatureBox";

const state = vi.hoisted(() => ({ configured: true, signature: null as unknown, mutate: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../hooks/use-signature", () => ({
  useSignatureSetup: () => ({ isLoading: false, data: { configured: state.configured, sandbox: false } }),
  useSignature: () => ({ data: state.signature }),
  useSignatureAction: () => ({ mutate: state.mutate, isPending: false }),
}));

const signer = (role: string, name: string, signedAt: string | null) =>
  ({ role, name, publicId: name, link: `https://assina/${name}`, viewedAt: null, signedAt, rejectedAt: null });
const sentWith = (...signers: unknown[]) => ({ sandbox: false, created_at: "2026-12-22T09:00:00Z", signed_path: null as string | null, signers });
const file = new File(["x"], "c.pdf", { type: "application/pdf" });
const show = (fileLabel: string | null = "o arquivo c.pdf") =>
  render(<SignatureBox onboardingId="o" clientId={null} signerName="Ana" phone="(31) 99999-0000" fileLabel={fileLabel} getFile={async () => file} />);

beforeEach(() => { state.configured = true; state.signature = null; state.mutate.mockClear(); });

describe("assinatura online", () => {
  it("sem a configuração, só avisa", () => {
    state.configured = false;
    show();
    expect(screen.getByText(/ainda não configurada/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("envia o arquivo com o nome de quem assina", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /Enviar para assinatura/ }));
    await vi.waitFor(() => expect(state.mutate).toHaveBeenCalledWith({ action: "send", clientSigner: "Ana", file }));
  });

  it("não envia sem arquivo nem campos completos", () => {
    show(null);
    expect((screen.getByRole("button", { name: /Enviar para assinatura/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("enviado, mostra o link de quem falta e o WhatsApp do cliente", () => {
    state.signature = sentWith(signer("cliente", "Ana", null), signer("agencia", "Beto", "2026-12-22T10:00:00Z"));
    show();
    expect(screen.getByRole("button", { name: "Copiar link de Ana" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copiar link de Beto" })).toBeNull();
    expect(screen.getByRole("link", { name: /WhatsApp/ }).getAttribute("href")).toContain("https://wa.me/5531999990000?text=");
    expect(screen.getByText("Beto assinou")).toBeTruthy();
    expect(screen.getByText("Falta Ana")).toBeTruthy();
    // busca o andamento ao abrir
    expect(state.mutate).toHaveBeenCalledWith({ action: "refresh" });
  });

  it("com tudo assinado, conta a história e não oferece mais nada", () => {
    state.signature = { ...sentWith(signer("cliente", "Ana", "2026-12-22T11:00:00Z"), signer("agencia", "Beto", "2026-12-22T10:00:00Z")), signed_path: "x" };
    show();
    expect(screen.getAllByRole("listitem").map((li) => li.querySelector("p")!.textContent)).toEqual(["Contrato enviado", "Beto assinou", "Ana assinou"]);
    expect(screen.getByText(/PDF assinado guardado/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(state.mutate).not.toHaveBeenCalled();
  });
});
