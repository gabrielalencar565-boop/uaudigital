import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OnboardingTrail } from "./OnboardingTrail";
import { buildTrail, type StepRow } from "../lib/onboarding";
import type { Onboarding } from "../hooks/use-onboarding";

vi.mock("sonner", () => ({ toast: { info: vi.fn(), error: vi.fn() } }));
vi.mock("./StepAssignee", () => ({ StepAssignee: () => null }));
vi.mock("./StepDeadline", () => ({ StepDeadline: () => null }));
vi.mock("./SignContract", () => ({ SignContract: () => null }));
vi.mock("./ContractAttachment", () => ({
  ClientContracts: ({ clientId }: { clientId: string }) => <span>contratos de {clientId}</span>,
  AttachedContract: ({ file }: { file: { name: string } }) => <span>{file.name}</span>,
}));
vi.mock("@/components/ui/date-picker", () => ({ DatePicker: () => null }));
vi.mock("../hooks/use-onboarding", () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return { useSetAssignee: idle, useSetStartDate: idle, useSetStepDone: idle };
});

const row = (position: number, title: string, action: StepRow["action"]): StepRow =>
  ({ id: title, position, title, who: "", due_on: "2026-12-22", action, done_at: null, assignee_id: null });

const show = (clientId: string | null, rows = [row(1, "Briefing", "briefing"), row(2, "Acessos", "acessos")], canRegister = true) => {
  const onOpen = vi.fn();
  const onRegister = vi.fn();
  const onContract = vi.fn();
  const onboarding: Onboarding = { id: "o", name: "Loja", startedOn: "2026-12-19", clientId, contract: null, attached: null, trail: buildTrail(rows, {}, "2026-12-19", "2026-12-19") };
  render(<OnboardingTrail onboarding={onboarding} canRegister={canRegister} onOpen={onOpen} onRegister={onRegister} onContract={onContract} />);
  return { onOpen, onRegister, onContract };
};

describe("botão da etapa", () => {
  it("leva ao lugar de fazer, no lugar de marcar como feito", () => {
    const { onOpen } = show("c1");
    expect(screen.queryByRole("button", { name: "Marcar como feito" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Anexar briefing" }));
    expect(onOpen).toHaveBeenLastCalledWith("/clientes/c1?secao=documentos&anexar=briefing");
    fireEvent.click(screen.getByRole("button", { name: "Conectar Instagram" }));
    expect(onOpen).toHaveBeenLastCalledWith("/clientes/c1?secao=configuracoes&ver=instagram");
  });

  it("sem o cliente cadastrado, abre o cadastro", () => {
    const { onOpen, onRegister } = show(null);
    fireEvent.click(screen.getByRole("button", { name: "Anexar briefing" }));
    expect(onRegister).toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe("etapa do contrato", () => {
  const contract = [row(1, "Contrato", "contrato")];

  it("cria o contrato antes de cadastrar o cliente", () => {
    const { onContract, onRegister } = show(null, contract);
    expect(screen.queryByRole("button", { name: "Anexar contrato" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Criar contrato" }));
    expect(onContract).toHaveBeenCalled();
    expect(onRegister).not.toHaveBeenCalled();
  });

  it("quem não é administrador não vê o contrato", () => {
    show("c1", contract, false);
    expect(screen.queryByRole("button", { name: "Criar contrato" })).toBeNull();
    expect(screen.getByRole("button", { name: "Anexar contrato" })).toBeTruthy();
  });

  it("com o cliente cadastrado, o contrato dos Documentos continua na etapa", () => {
    show("c1", contract);
    expect(screen.getByText("contratos de c1")).toBeTruthy();
  });
});
