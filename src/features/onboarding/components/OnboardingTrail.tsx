import { AlertCircle, CheckCircle2, Circle, CircleDashed } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { useSetAssignee, useSetStartDate, useSetStepDone, type Onboarding } from "../hooks/use-onboarding";
import { ACTIONS, addDays, dayOf, type TrailStep } from "../lib/onboarding";
import { AttachedContract, ClientFiles } from "./ContractAttachment";
import { SignContract } from "./SignContract";
import { StepAssignee } from "./StepAssignee";
import { StepDeadline } from "./StepDeadline";

const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

const doneText = (step: TrailStep) =>
  step.auto ? "Feito · encontrado no Fluxo" : `${step.action === "contrato" ? "Assinado" : "Feito"} em ${shortDay(dayOf(step.done_at!))}`;

/** As etapas do cliente que está chegando, na ordem, com quem faz e até quando. */
export function OnboardingTrail({ onboarding, canRegister, canContracts, onRegister, onContract, onOpen }: {
  onboarding: Onboarding; canRegister: boolean; canContracts: boolean; onRegister: () => void; onContract: () => void; onOpen: (path: string) => void;
}) {
  const setDone = useSetStepDone();
  const setAssignee = useSetAssignee();
  const setStart = useSetStartDate();
  const { trail, clientId } = onboarding;
  const hasContract = !!(onboarding.contract || onboarding.attached || onboarding.documented);

  // as telas de destino são do cliente: sem cadastro, o botão leva primeiro a cadastrar
  const goTo = (query: string) => {
    if (clientId) return onOpen(`/clientes/${clientId}?${query}`);
    if (!canRegister) return toast.error("Um administrador precisa cadastrar o cliente no Fluxo primeiro.");
    toast.info("Cadastre o cliente no Fluxo primeiro.");
    onRegister();
  };

  return (
    <section className="rounded-2xl border border-border/40 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{onboarding.name}</h2>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{trail.doneCount} de {trail.total} etapas{trail.complete ? " · concluído" : ` · dia ${trail.day}`}</span>
          <span className="ml-2">Início</span>
          <DatePicker value={onboarding.startedOn} disabled={setStart.isPending} className="h-8 px-2 text-xs"
            onChange={(startedOn) => startedOn !== onboarding.startedOn && setStart.mutate({ onboarding, startedOn })} />
        </div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", trail.complete ? "bg-emerald-500" : "bg-violet-500")} style={{ width: `${trail.total ? (trail.doneCount / trail.total) * 100 : 0}%` }} />
      </div>

      {trail.signature && (
        <p className="mt-2 text-xs text-muted-foreground">
          {trail.signature.signedOn
            ? `Contrato assinado em ${shortDay(trail.signature.signedOn)} · o prazo de ${trail.signature.days} dias termina em ${shortDay(addDays(trail.signature.signedOn, trail.signature.days))}`
            : `O prazo de ${trail.signature.days} dias começa quando o cliente assinar o contrato.`}
        </p>
      )}

      <ol className="mt-3">
        {trail.steps.map((step) => {
          const Icon = step.done ? CheckCircle2 : step.lateDays > 0 ? AlertCircle : step.current ? Circle : CircleDashed;
          const action = step.action ? ACTIONS[step.action] : null;
          const register = step.action === "cadastrar";
          return (
            <li key={step.id} className="flex flex-wrap items-center gap-3 border-t border-border/30 py-3">
              <Icon className={cn("h-5 w-5 shrink-0", step.done ? "text-emerald-500" : step.lateDays > 0 ? "text-rose-500" : step.current ? "text-violet-400" : "text-muted-foreground")} />
              <div className="min-w-[180px] flex-1">
                <p className={cn("text-sm", step.current && "font-semibold")}>
                  {step.title}
                  {step.lateDays > 0 && <span className="ml-2 text-xs font-medium text-rose-500">{step.lateDays} {step.lateDays > 1 ? "dias" : "dia"} de atraso</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {step.done ? doneText(step) : (
                    <>
                      {step.who && `${step.who} · `}
                      <StepDeadline step={step} startedOn={onboarding.startedOn} />
                    </>
                  )}
                  {!step.done && action?.query && step.action !== "contrato" && !clientId && " · cadastre no Fluxo para abrir"}
                  {!step.done && register && !canRegister && " · um administrador cadastra"}
                  {!step.done && step.action === "contrato" && !canContracts && " · aguardando assinatura"}
                </p>
                {step.action === "contrato" && canContracts && onboarding.attached && <AttachedContract onboardingId={onboarding.id} file={onboarding.attached} />}
                {/* depois do cadastro o arquivo mora nos Documentos, mas continua aparecendo aqui */}
                {step.action === "contrato" && canContracts && clientId && <ClientFiles clientId={clientId} kind="contrato" />}
                {step.action === "briefing" && clientId && <ClientFiles clientId={clientId} kind="briefing" />}
              </div>
              <StepAssignee value={step.assignee_id} label={`Responsável por ${step.title}`} onChange={(assigneeId) => setAssignee.mutate({ stepId: step.id, assigneeId })} />
              <div className="flex justify-end gap-1.5 sm:min-w-[260px]">
                {register && clientId && <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => onOpen(`/clientes/${clientId}`)}>Abrir cliente</Button>}
                {register && !step.done && canRegister && <Button size="sm" className="h-8 text-xs" onClick={onRegister}>Cadastrar cliente</Button>}
                {!step.done && step.action === "acessos" && clientId && <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => goTo("secao=documentos")}>Senhas</Button>}
                {step.action === "contrato" && canContracts && (
                  <Button variant={!step.done && !hasContract ? "default" : "ghost"} size="sm" className="h-8 text-xs" onClick={onContract}>{hasContract ? "Ver contrato" : "Criar contrato"}</Button>
                )}
                {!step.done && action?.query && (step.action !== "contrato" || (canContracts && clientId)) && (
                  <Button variant={step.action === "contrato" ? "ghost" : step.current ? "default" : "outline"} size="sm" className="h-8 text-xs" onClick={() => goTo(action.query!)}>{action.button}</Button>
                )}
                {!step.done && step.action === "contrato" && canContracts && <SignContract stepId={step.id} primary={step.current && hasContract} />}
                {!step.done && !action?.auto && step.action !== "contrato" && <Button variant={step.current && !action ? "default" : "outline"} size="sm" className="h-8 text-xs" disabled={setDone.isPending} onClick={() => setDone.mutate({ stepId: step.id, done: true })}>Marcar como feito</Button>}
                {step.done && !step.auto && (step.action !== "contrato" || canContracts) && <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" disabled={setDone.isPending} onClick={() => setDone.mutate({ stepId: step.id, done: false })}>Desfazer</Button>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
