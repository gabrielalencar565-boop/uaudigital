import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { todayKey, useSetStepDone } from "../hooks/use-onboarding";

/** A assinatura pede a data em que o cliente assinou: é dela que o prazo começa. */
export function SignContract({ stepId, primary }: { stepId: string; primary: boolean }) {
  const setDone = useSetStepDone();
  const [open, setOpen] = useState(false);
  const [signedOn, setSignedOn] = useState(todayKey);
  const today = todayKey();
  const valid = !!signedOn && signedOn <= today;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) setDone.mutate({ stepId, done: true, doneOn: signedOn }, { onSuccess: () => setOpen(false) });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant={primary ? "default" : "outline"} size="sm" className="h-8 text-xs">Cliente assinou</Button>
      </PopoverTrigger>
      <PopoverContent className="w-60 rounded-xl p-3" align="end">
        <form className="space-y-2" onSubmit={submit}>
          <label className="block text-xs font-medium" htmlFor={`assinado-${stepId}`}>Data da assinatura</label>
          <Input id={`assinado-${stepId}`} type="date" max={today} value={signedOn} onChange={(e) => setSignedOn(e.target.value)} className="h-9" />
          <Button type="submit" size="sm" className="h-9 w-full" disabled={!valid || setDone.isPending}>Começar o prazo</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
