import { useState, type FormEvent } from "react";
import { Pencil } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSetDueDate } from "../hooks/use-onboarding";
import { addDays, type TrailStep } from "../lib/onboarding";

const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

const plural = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

/** O prazo da etapa, contado em dias do início ou da assinatura do contrato; tocar para mudar. */
export function StepDeadline({ step, startedOn }: { step: TrailStep; startedOn: string }) {
  const save = useSetDueDate();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const typed = Number(value);
  const valid = value.trim() !== "" && Number.isInteger(typed) && typed >= 0 && typed <= 365;
  const from = step.dueOn && addDays(step.dueOn, -step.days);
  const count = step.afterSignature
    ? step.days === 0 ? "no dia da assinatura" : `${plural(step.days)} após a assinatura`
    : step.days === 0 ? "no 1º dia" : plural(step.days);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    save.mutate({ stepId: step.id, dueOn: addDays(startedOn, typed) }, { onSuccess: () => setOpen(false) });
  };

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setValue(String(step.days)); }}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Mudar o prazo de ${step.title}`}
          className={cn("inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 hover:text-foreground", step.lateDays > 0 && "text-rose-500")}>
          {step.dueOn ? `${step.lateDays > 0 ? "venceu em" : "até"} ${shortDay(step.dueOn)} (${count})` : count}
          <Pencil className="h-3 w-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-60 rounded-xl p-3" align="start">
        <form className="space-y-2" onSubmit={submit}>
          <label className="block text-xs font-medium" htmlFor={`prazo-${step.id}`}>{step.afterSignature ? "Dias após a assinatura" : "Prazo em dias a partir do início"}</label>
          <div className="flex gap-2">
            <Input id={`prazo-${step.id}`} type="number" min={0} max={365} autoFocus value={value} onChange={(e) => setValue(e.target.value)} className="h-9" />
            <Button type="submit" size="sm" className="h-9" disabled={!valid || save.isPending}>Salvar</Button>
          </div>
          <p className="text-xs text-muted-foreground">{!valid ? "Use um número de 0 a 365." : from ? `Vence em ${shortDay(addDays(from, typed))}` : "A data aparece quando o contrato for assinado."}</p>
        </form>
      </PopoverContent>
    </Popover>
  );
}
