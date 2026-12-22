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
  ClientFiles: ({ clientId, kind }: { clientId: string; kind: string }) => <span>{kind} de {clientId}</span>,
  AttachedContract: ({ file }: { file: { name: string } }) => <span>{file.name}</span>,
}));
vi.mock("@/components/ui/date-picker", () => ({ DatePicker: () => null }));
vi.mock("../hooks/use-onboarding", () => {
  const idle = () => ({ mutate: vi.fn(), isPending: false });
  return { useSetAssignee: idle, useSetStartDate: idle, useSetStepDone: idle };
});

const row = (position: number, title: string, action: StepRow["action"]): StepRow =>
  ({ id: title, position, title, who: "", due_on: "2026-12-22", action, done_at: null, assignee_id: null });

const show = (clientId: string | null, rows = [row(1, "Briefing", "briefing"), row(2, "Acessos", "acessos")], canRegister = true, canContracts = canRegister) => {
  const onOpen = vi.fn();
  const onRegister = vi.fn();
  const onContract = vi.fn();
  const onboarding: Onboarding = { id: "o", name: "Loja", startedOn: "2026-12-19", clientId, contract: null, attached: null, trail: buildTrail(rows, {}, "2026-12-19", "2026-12-19") };
  render(<OnboardingTrail onboarding={onboarding} canRegister={canRegister} canContracts={canContracts} onOpen={onOpen} onRegister={onRegister} onContract={onContract} />);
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

describe("etapa do briefing", () => {
  it("mostra o briefing dos Documentos na etapa, também para quem não vê contratos", () => {
    show("c1", [row(1, "Briefing", "briefing")], false, false);
    expect(screen.getByText("briefing de c1")).toBeTruthy();
  });

  it("sem o cliente cadastrado não há o que mostrar", () => {
    show(null, [row(1, "Briefing", "briefing")]);
    expect(screen.queryByText(/briefing de/)).toBeNull();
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

  it("cargo liberado vê o contrato mesmo sem ser administrador", () => {
    show("c1", contract, false, true);
    expect(screen.getByRole("button", { name: "Criar contrato" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anexar contrato" })).toBeTruthy();
  });

  it("com o cliente cadastrado, o contrato dos Documentos continua na etapa", () => {
    show("c1", contract);
    expect(screen.getByText("contrato de c1")).toBeTruthy();
  });

  it("sem a permissão, a equipe vê a etapa mas não o contrato nem a assinatura", () => {
    show("c1", contract, false, false);
    expect(screen.getByText("Contrato")).toBeTruthy();
    expect(screen.getByText(/aguardando assinatura/)).toBeTruthy();
    expect(screen.queryByText("contrato de c1")).toBeNull();
    expect(screen.queryByRole("button", { name: /contrato/i })).toBeNull();
  });
});
