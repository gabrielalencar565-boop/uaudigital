import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RegisterClientDialog } from "./RegisterClientDialog";

// as caixas de marcar do formulário medem o próprio tamanho, e o ambiente de teste não tem isso
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const register = vi.fn();
let settings: { template: string; plan?: unknown } = { template: "" };
const link = vi.fn();
const attach = vi.fn();
const move = vi.fn();
let fileText = "";
vi.mock("../lib/pdf-text", () => ({ pdfText: async () => fileText }));
vi.mock("../hooks/contract-storage", () => ({ downloadContract: async () => new Blob(["pdf"]) }));
const file = new File(["pdf"], "Contrato - Loja.pdf");
vi.mock("@/features/clientes/hooks/use-client-data", () => ({ addClientDocument: (...args: unknown[]) => attach(...args) }));
vi.mock("../lib/contract-file", () => ({ contractFile: async () => file }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// o formulário é o de verdade; só o salvamento é falso
vi.mock("@/features/admin/components/ClientForm", async (original) => ({
  ...(await original<typeof import("@/features/admin/components/ClientForm")>()),
  useRegisterClient: () => ({ register, isPending: false }),
}));
vi.mock("@/features/data/queries", () => ({ useMagicNumberConfig: () => ({ day: 27, label: "Magic Number" }), useCreateClient: () => ({}) }));
vi.mock("@/hooks/use-session", () => ({ useSession: () => ({ user: null }) }));
vi.mock("@/features/clientes/components/ClienteConfiguracoes", () => ({ SquadCard: () => null }));
vi.mock("@/features/admin/components/ContractMonthsSelector", () => ({ ContractMonthsSelector: () => null }));
vi.mock("../hooks/use-onboarding", () => ({
  todayKey: () => "2026-12-19",
  useLinkClient: () => ({ mutateAsync: link, isPending: false }),
  useMoveContract: () => ({ mutateAsync: move, isPending: false }),
  useContractSettings: () => ({ data: settings }),
}));

const contract = {
  company: "Loja Ltda", cnpj: "11.222.333/0001-81", address: "Rua", cep: "1", city: "Recife", uf: "PE", repName: "Ana", repCpf: "529.982.247-25", repFemale: true, repAddress: "",
  email: "a@b.com", phone: "9", startDate: "2027-01-05", signDate: "", planName: "Básico", postsMin: 12, postsMax: 16, recordings: 1, months: 6, dueDay: 5,
  tiers: [{ installments: 3, value: 1500 }, { installments: 3, value: 1797 }],
};
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));

describe("cadastrar no Fluxo pelo onboarding", () => {
  beforeEach(() => { register.mockReset().mockResolvedValue("novo-id"); link.mockReset().mockResolvedValue(undefined); attach.mockReset(); move.mockReset(); fileText = ""; settings = { template: "" }; });

  it("cadastra o cliente e liga ao onboarding", async () => {
    const onClose = vi.fn();
    render(<RegisterClientDialog onboardingId="onb" defaultName="Loja Nova" onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("Valor mensal (R$)"), { target: { value: "1500.5" } });
    submit();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ name: "Loja Nova", contract_start: "2026-12-19", monthly_value: 1500.5, contract_months: 12, due_day: 10 }));
    expect(link).toHaveBeenCalledWith({ onboardingId: "onb", clientId: "novo-id" });
    expect(attach).not.toHaveBeenCalled();
  });

  it("se a ligação falha, tentar de novo não cadastra o cliente outra vez", async () => {
    link.mockRejectedValueOnce(new Error("sem rede"));
    render(<RegisterClientDialog onboardingId="onb" defaultName="Loja Nova" onClose={() => {}} />);
    submit();
    fireEvent.click(await screen.findByRole("button", { name: "Tentar ligar de novo" }));

    await waitFor(() => expect(link).toHaveBeenCalledTimes(2));
    expect(register).toHaveBeenCalledTimes(1);
  });

  it("vem preenchido pelo contrato, sem o CPF, e anexa o PDF nos Documentos", async () => {
    const onClose = vi.fn();
    render(<RegisterClientDialog onboardingId="onb" defaultName="Loja" contract={contract} onClose={onClose} />);
    expect([value("Plano"), value("Valor mensal (R$)"), value("Início do contrato"), value("Duração (meses)"), value("Dia de pagamento")])
      .toEqual(["Básico", "1500", "2027-01-05", "6", "5"]);
    expect(value("Observações")).toContain("CNPJ: 11.222.333/0001-81");
    expect(value("Observações")).toContain("Parcelas: 3x R$ 1500, depois 3x R$ 1797");
    expect(value("Observações")).not.toContain("529.982");
    submit();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ services: ["Social Media", "Design", "Vídeo", "Copywriting"], plan_name: "Básico" }));
    expect(attach).toHaveBeenCalledWith("novo-id", expect.objectContaining({ kind: "contrato", file }));
  });

  it("sem contrato salvo, já vem marcado com o plano padrão do modelo", async () => {
    settings = { template: "", plan: contract };
    render(<RegisterClientDialog onboardingId="onb" defaultName="Loja" onClose={() => {}} />);
    expect([value("Plano"), value("Valor mensal (R$)"), value("Duração (meses)"), value("Dia de pagamento")]).toEqual(["Básico", "1500", "6", "5"]);
    submit();

    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ services: ["Social Media", "Design", "Vídeo", "Copywriting"], notes: "" }));
    expect(attach).not.toHaveBeenCalled();
  });

  it("com contrato anexado, vai o anexo, e não o gerado", async () => {
    const attached = { path: "a/onboarding/o/x.pdf", name: "assinado.pdf", size: 10 };
    render(<RegisterClientDialog onboardingId="onb" defaultName="Loja" contract={contract} attached={attached} onClose={() => {}} />);
    submit();

    await waitFor(() => expect(move).toHaveBeenCalledWith({ onboardingId: "onb", clientId: "novo-id", attached }));
    expect(attach).not.toHaveBeenCalled();
  });

  it("só com o anexo, lê o arquivo e preenche o cadastro", async () => {
    settings = { template: "", plan: contract };
    fileText = "CONTRATANTE: LOJA LIDA LTDA, pessoa jurídica, inscrita no CNPJ nº 11.222.333/0001-81. CONTRATADA: X. vigência de 12 (doze) meses, todo dia 20 de cada mês. "
      + "contados a partir de 10/02/2027. em 12 (doze) parcelas mensais de R$ 2.000,00.";
    render(<RegisterClientDialog onboardingId="onb" defaultName="Loja" attached={{ path: "p", name: "c.pdf", size: 1 }} onClose={() => {}} />);

    await waitFor(() => expect(value("Valor mensal (R$)")).toBe("2000"));
    expect([value("Duração (meses)"), value("Dia de pagamento"), value("Início do contrato")]).toEqual(["12", "20", "2027-02-10"]);
    expect(value("Observações")).toContain("Razão social: LOJA LIDA LTDA");
  });
});
