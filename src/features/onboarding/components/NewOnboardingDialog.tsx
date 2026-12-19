import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { todayKey, useStartOnboarding, useTemplate } from "../hooks/use-onboarding";

/** Só o nome: o cadastro no Fluxo é uma etapa, feita depois. */
export function NewOnboardingDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const template = useTemplate();
  const start = useStartOnboarding();
  const [name, setName] = useState("");
  const [startedOn, setStartedOn] = useState(todayKey);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) return toast.error("Escreva o nome do cliente.");
    start.mutate({ name: name.trim(), startedOn, steps: template.data! }, { onSuccess: (id) => { onCreated(id); onClose(); } });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Novo onboarding</DialogTitle>
          <DialogDescription>Os prazos das etapas contam a partir da data de início.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="onboarding-name">Nome do cliente que está chegando</Label>
            <Input id="onboarding-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Data de início</Label>
            <DatePicker value={startedOn} onChange={setStartedOn} className="w-full" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={!template.data || start.isPending}>Começar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
