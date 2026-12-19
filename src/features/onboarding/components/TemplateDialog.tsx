import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSaveTemplate, useTemplate } from "../hooks/use-onboarding";
import { ACTIONS, cleanSteps, type StepAction, type TemplateStep } from "../lib/onboarding";
import { StepAssignee } from "./StepAssignee";

/** As etapas da agência: o que se faz, quem faz, em quantos dias e o que o botão abre. */
export function TemplateDialog({ onClose }: { onClose: () => void }) {
  const template = useTemplate();
  const save = useSaveTemplate();
  const [edited, setEdited] = useState<TemplateStep[] | null>(null);
  const steps = edited ?? template.data ?? [];

  const signature = steps.findIndex((s) => s.action === "contrato");
  const change = (index: number, patch: Partial<TemplateStep>) => setEdited(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  // o prazo é da posição: quem sobe para o começo passa a vencer no começo
  const move = (index: number, by: -1 | 1) => {
    const next = [...steps];
    next[index] = { ...steps[index + by], days: steps[index].days };
    next[index + by] = { ...steps[index], days: steps[index + by].days };
    setEdited(next);
  };
  const submit = () => {
    const clean = cleanSteps(steps);
    if (!clean.length) return toast.error("Deixe pelo menos uma etapa.");
    save.mutate(clean, { onSuccess: () => { toast.success("Etapas salvas"); onClose(); } });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Etapas do onboarding</DialogTitle>
          <DialogDescription>Valem para os próximos onboardings. Até a assinatura, os dias contam do início (0 é o 1º dia); depois dela, contam da assinatura. Ao mudar a ordem, o prazo fica com a posição.</DialogDescription>
        </DialogHeader>
        <ol className="space-y-3">
          {steps.map((step, i) => (
            <Fragment key={i}>
            <li className="space-y-2 rounded-xl border border-border/40 p-3">
              <div className="flex items-center gap-2">
                <Input aria-label={`Nome da etapa ${i + 1}`} placeholder="Nome da etapa" value={step.title} onChange={(e) => change(i, { title: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" aria-label={`Subir etapa ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Descer etapa ${i + 1}`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Tirar etapa ${i + 1}`} onClick={() => setEdited(steps.filter((_, x) => x !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)]">
                <Input aria-label={`Quem faz a etapa ${i + 1}`} placeholder="Quem faz" value={step.who} onChange={(e) => change(i, { who: e.target.value })} />
                <Input aria-label={`Prazo da etapa ${i + 1} em dias`} type="number" min={0} value={step.days} onChange={(e) => change(i, { days: Number(e.target.value) })} />
                <select aria-label={`Botão da etapa ${i + 1}`} value={step.action ?? ""} onChange={(e) => change(i, { action: (e.target.value || null) as StepAction | null })}
                  className="col-span-2 h-10 rounded-[10px] border border-border/50 bg-background px-2 text-sm sm:col-span-1">
                  <option value="">Só marcar como feito</option>
                  {Object.entries(ACTIONS).map(([key, a]) => <option key={key} value={key}>{a.label}</option>)}
                </select>
              </div>
              <StepAssignee value={step.assignee_id ?? null} label={`Responsável padrão da etapa ${i + 1}`} onChange={(assignee_id) => change(i, { assignee_id })} />
            </li>
            {i === signature && i < steps.length - 1 && (
              <li className="px-1 text-xs font-medium text-violet-500">Daqui para baixo, os dias contam a partir da assinatura do contrato.</li>
            )}
            </Fragment>
          ))}
        </ol>
        <Button type="button" variant="ghost" size="sm" className="w-fit gap-1.5" onClick={() => setEdited([...steps, { title: "", who: "", days: steps.at(-1)?.days ?? 0, action: null }])}>
          <Plus className="h-4 w-4" /> Adicionar etapa
        </Button>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="button" onClick={submit} disabled={!template.data || save.isPending}>Salvar etapas</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
