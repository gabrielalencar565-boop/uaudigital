import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ContractDialog } from "./ContractDialog";
import type { Onboarding } from "../hooks/use-onboarding";

const save = vi.fn();
const download = vi.fn();
const remove = vi.fn();
const plan = { planName: "Básico", postsMin: 12, postsMax: 16, recordings: 1, months: 6, dueDay: 5, tiers: [{ installments: 3, value: 1500 }, { installments: 3, value: 1797 }] };
vi.mock("./SignatureBox", () => ({ SignatureBox: () => null }));
vi.mock("@/features/clientes/hooks/use-client-data", () => ({ useClientDocuments: () => ({ data: [] }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/date-picker", () => ({ DatePicker: () => null }));
vi.mock("./ContractAttachment", () => ({
  AttachButton: () => <button type="button">Anexar arquivo</button>,
  AttachedContract: ({ file }: { file: { name: string } }) => <p>{file.name}</p>,
  ClientFiles: () => <p>contratos do cliente</p>,
}));
let fileText = "";
vi.mock("../lib/pdf-text", () => ({ pdfText: async () => fileText }));
vi.mock("../hooks/contract-storage", () => ({ downloadContract: async () => new Blob(["pdf"]) }));
vi.mock("../lib/contract-file", () => ({ contractFile: async () => new File(["pdf"], "c.pdf"), downloadFile: (f: File) => download(f) }));
vi.mock("../hooks/use-onboarding", () => ({
  todayKey: () => "2027-01-05",
  useContractSettings: () => ({ data: { template: "# C", plan }, isLoading: false, error: null }),
  useSaveContract: () => ({ mutateAsync: save, isPending: false }),
  useDeleteContract: () => ({ mutateAsync: remove, isPending: false }),
}));

const onboarding = { id: "o", name: "Loja", contract: null } as unknown as Onboarding;
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("blocos do contrato", () => {
  beforeEach(() => { save.mockReset().mockResolvedValue(undefined); download.mockReset(); remove.mockReset().mockResolvedValue(undefined); });

  it("já vem com o plano; o PDF só libera com os dados preenchidos", async () => {
    const onClose = vi.fn();
    render(<ContractDialog onboarding={onboarding} onClose={onClose} />);
    const pdf = screen.getByRole("button", { name: "Salvar e baixar PDF" }) as HTMLButtonElement;
    expect((screen.getByLabelText("Nome do plano") as HTMLInputElement).value).toBe("Básico");
    expect(pdf.disabled).toBe(true);

    const values = [["Razão social", "Loja Ltda"], ["CNPJ", "11.222.333/0001-81"], ["Endereço (rua, número, bairro)", "Rua A"], ["CEP", "1"], ["Cidade", "Recife"], ["UF", "PE"],
      ["Nome completo", "Ana"], ["CPF", "529.982.247-25"], ["E-mail", "a@b.com"], ["Telefone / WhatsApp", "9"]];
    values.forEach(([label, value]) => type(label, value));
    expect(screen.getByRole("status").textContent).toContain("R$ 9.891,00");

    fireEvent.click(pdf);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith({ onboardingId: "o", data: expect.objectContaining({ company: "Loja Ltda", planName: "Básico", startDate: "2027-01-05" }) });
    expect(download).toHaveBeenCalled();
  });

  it("salva rascunho incompleto sem gerar PDF", async () => {
    const onClose = vi.fn();
    render(<ContractDialog onboarding={onboarding} onClose={onClose} />);
    type("Razão social", "Loja");
    fireEvent.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(download).not.toHaveBeenCalled();
  });

  it("apaga o contrato salvo só depois de confirmar", async () => {
    const onClose = vi.fn();
    const saved = { ...onboarding, contract: { ...plan, company: "Loja", cnpj: "", address: "", cep: "", city: "", uf: "", repName: "", repCpf: "", repFemale: false, repAddress: "", email: "", phone: "", startDate: "2027-01-05", signDate: "" } };
    render(<ContractDialog onboarding={saved} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Apagar contrato" }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(remove).toHaveBeenCalledWith("o");
  });

  it("oferece anexar o contrato feito por fora, ou mostra o que já foi anexado", () => {
    const { unmount } = render(<ContractDialog onboarding={onboarding} onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "Anexar arquivo" })).toBeTruthy();
    unmount();

    render(<ContractDialog onboarding={{ ...onboarding, attached: { path: "p", name: "assinado.pdf", size: 1 } }} onClose={() => {}} />);
    expect(screen.getByText("assinado.pdf")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Anexar arquivo" })).toBeNull();
  });

  it("com contrato anexado e sem campos, lê o arquivo ao abrir e salva", async () => {
    fileText = "CONTRATANTE: LOJA LIDA LTDA, pessoa jurídica, inscrita no CNPJ nº 11.222.333/0001-81. CONTRATADA: X. todo dia 20 de cada mês.";
    render(<ContractDialog onboarding={{ ...onboarding, attached: { path: "p", name: "c.pdf", size: 1 } }} onClose={() => {}} />);

    await waitFor(() => expect((screen.getByLabelText("Razão social") as HTMLInputElement).value).toBe("LOJA LIDA LTDA"));
    expect(save).toHaveBeenCalledTimes(1);
  });
});
