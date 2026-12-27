import { useNavigate } from "react-router-dom";
import { Check, Rocket } from "lucide-react";

import { cn } from "@/lib/utils";
import { useViewedUser } from "@/features/meu-painel/view-as";
import { useMyOnboardingSteps, useSetStepDone } from "../hooks/use-onboarding";
import { ACTIONS } from "../lib/onboarding";

/** Em Minhas tarefas: as etapas de onboarding que estão no nome da pessoa. */
export function OnboardingReminder() {
  const navigate = useNavigate();
  const steps = useMyOnboardingSteps();
  const setDone = useSetStepDone();
  const { viewing } = useViewedUser();
  if (steps.length === 0) return null;

  return (
    <div className="mx-3 mb-2 rounded-xl border border-violet-500/35 bg-violet-500/[0.06] py-1">
      <p className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-violet-500">
        <Rocket className="h-3.5 w-3.5" /> Onboarding · {steps.length}
      </p>
      {steps.map(({ step, onboarding }) => (
        <div key={step.id} className="flex items-center gap-2 px-3 py-1.5">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate(`/onboarding-clientes?id=${onboarding.id}`)}>
            <span className="block truncate text-sm">{step.title}</span>
            <span className={cn("block truncate text-xs", step.lateDays > 0 ? "text-rose-500" : "text-muted-foreground")}>
              {onboarding.name} · {step.lateDays > 0 ? "venceu em" : "até"} {step.dueOn!.slice(8, 10)}/{step.dueOn!.slice(5, 7)}
            </span>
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
  );
}
