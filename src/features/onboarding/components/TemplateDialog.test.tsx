import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TemplateDialog } from "./TemplateDialog";

const mutate = vi.fn();
vi.mock("../hooks/use-onboarding", () => ({
  useTemplate: () => ({
    data: [
      { title: "Contrato", who: "", days: 0, action: null, assignee_id: "u1" },
      { title: "Boas-vindas", who: "", days: 1, action: null, assignee_id: "u2" },
    ],
  }),
  useSaveTemplate: () => ({ mutate, isPending: false }),
}));
vi.mock("./StepAssignee", () => ({ StepAssignee: () => null }));

describe("ordem das etapas", () => {
  it("o prazo fica com a posição; nome e responsável andam juntos", () => {
    render(<TemplateDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Subir etapa 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar etapas" }));

    expect(mutate.mock.calls[0][0].map((s: { title: string; days: number; assignee_id: string }) => [s.title, s.days, s.assignee_id]))
      .toEqual([["Boas-vindas", 0, "u2"], ["Contrato", 1, "u1"]]);
  });

  it("etapa nova entra com o prazo da última, não no 1º dia", () => {
    render(<TemplateDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar etapa" }));
    expect((screen.getByLabelText("Prazo da etapa 3 em dias") as HTMLInputElement).value).toBe("1");
  });
});
