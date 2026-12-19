import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { StepDeadline } from "./StepDeadline";
import type { TrailStep } from "../lib/onboarding";

const mutate = vi.fn();
vi.mock("../hooks/use-onboarding", () => ({ useSetDueDate: () => ({ mutate, isPending: false }) }));

const step = { id: "s1", title: "Primeiro cronograma", days: 15, dueOn: "2027-01-03", afterSignature: false, lateDays: 0 } as TrailStep;

describe("prazo da etapa", () => {
  it("mostra os dias e salva a data contada a partir do início", () => {
    render(<StepDeadline step={step} startedOn="2026-12-19" />);
    const trigger = screen.getByRole("button", { name: "Mudar o prazo de Primeiro cronograma" });
    expect(trigger.textContent).toContain("até 03/01 (15 dias)");

    fireEvent.click(trigger);
    fireEvent.change(screen.getByLabelText("Prazo em dias a partir do início"), { target: { value: "20" } });
    expect(screen.getByText("Vence em 08/01")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(mutate).toHaveBeenCalledWith({ stepId: "s1", dueOn: "2027-01-08" }, expect.anything());
  });

  it("antes da assinatura, não mostra data e guarda só os dias", () => {
    mutate.mockClear();
    render(<StepDeadline step={{ ...step, dueOn: null, afterSignature: true }} startedOn="2026-12-19" />);
    const trigger = screen.getByRole("button", { name: "Mudar o prazo de Primeiro cronograma" });
    expect(trigger.textContent).toBe("15 dias após a assinatura");

    fireEvent.click(trigger);
    fireEvent.change(screen.getByLabelText("Dias após a assinatura"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(mutate).toHaveBeenCalledWith({ stepId: "s1", dueOn: "2026-12-29" }, expect.anything());
  });
});
