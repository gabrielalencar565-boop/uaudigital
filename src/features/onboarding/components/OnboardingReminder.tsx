import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { useViewedUser } from "@/features/meu-painel/view-as";
import { useMyOnboardingSteps, useSetStepDone } from "../hooks/use-onboarding";
import { ACTIONS } from "../lib/onboarding";

type Mine = ReturnType<typeof useMyOnboardingSteps>;

const due = (step: Mine[number]["step"]) => `${step.lateDays > 0 ? "venceu em" : "até"} ${step.dueOn!.slice(8, 10)}/${step.dueOn!.slice(5, 7)}`;

/** Em Minhas tarefas: um cartão por cliente em onboarding, com o andamento e as etapas no nome da pessoa. */
export function OnboardingReminder() {
  const navigate = useNavigate();
  const steps = useMyOnboardingSteps();
  const setDone = useSetStepDone();
  const { viewing } = useViewedUser();
  const [openId, setOpenId] = useState<string | null>(null);
  if (steps.length === 0) return null;

  // já vêm em ordem de prazo, então o primeiro de cada cliente é o próximo
  const clients = new Map<string, Mine>();
  for (const item of steps) clients.set(item.onboarding.id, [...(clients.get(item.onboarding.id) ?? []), item]);

  return (
    <div className="mx-3 mb-3 space-y-2">
      <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Onboarding · {steps.length}</p>
      {[...clients.entries()].map(([id, mine]) => {
        const { onboarding, step: next } = mine[0]!;
        const total = onboarding.trail.steps.length;
        const done = onboarding.trail.steps.filter((s) => s.done).length;
        const open = openId === id;
        return (
          <div key={id} className="rounded-2xl border border-border/60 bg-muted/30">
            <button type="button" aria-expanded={open} className="block w-full p-3 text-left" onClick={() => setOpenId(open ? null : id)}>
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{onboarding.name}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{done} de {total}</span>
                <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
              </span>
              <span className="my-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-violet-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                Próximo: <span className={cn(next.lateDays > 0 && "text-rose-500")}>{next.title}, {due(next)}</span>
              </span>
            </button>
            {open && (
              <div className="border-t border-border/60 py-1">
                {mine.map(({ step }) => (
                  <div key={step.id} className="flex items-center gap-2 px-3 py-1.5">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate(`/onboarding-clientes?id=${id}`)}>
                      <span className="block truncate text-sm">{step.title}</span>
                      <span className={cn("block text-xs", step.lateDays > 0 ? "text-rose-500" : "text-muted-foreground")}>{due(step)}</span>
                    </button>
                    {step.action !== "contrato" && !(step.action && ACTIONS[step.action].auto) && (
                      <button type="button" aria-label={`Marcar ${step.title} como feito`} disabled={setDone.isPending || !!viewing} onClick={() => setDone.mutate({ stepId: step.id, done: true })}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/60 text-muted-foreground transition hover:border-emerald-500 hover:text-emerald-500">
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
