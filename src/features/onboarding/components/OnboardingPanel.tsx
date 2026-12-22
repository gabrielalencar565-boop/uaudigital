import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Settings2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useRole } from "@/hooks/use-role";
import { usePermission } from "@/hooks/use-permission";
import { useSession } from "@/hooks/use-session";
import { useCancelOnboarding, useOnboardings } from "../hooks/use-onboarding";
import { ContractDialog } from "./ContractDialog";
import { NewOnboardingDialog } from "./NewOnboardingDialog";
import { OnboardingCard } from "./OnboardingCard";
import { OnboardingTrail } from "./OnboardingTrail";
import { RegisterClientDialog } from "./RegisterClientDialog";
import { TemplateDialog } from "./TemplateDialog";

/** Aba Onboarding: quem está chegando, à esquerda, e as etapas do cliente escolhido, à direita. */
export function OnboardingPanel() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const canContracts = usePermission("action_view_contracts");
  const { onboardings, isLoading, error } = useOnboardings();
  const cancel = useCancelOnboarding();
  const [dialog, setDialog] = useState<"novo" | "etapas" | "cadastro" | "contrato" | null>(null);
  const close = () => setDialog(null);

  // em andamento primeiro, o mais antigo no topo
  const list = [...onboardings].sort((a, b) => Number(a.trail.complete) - Number(b.trail.complete) || a.startedOn.localeCompare(b.startedOn));
  const selected = list.find((o) => o.id === params.get("id")) ?? list[0] ?? null;
  const open = list.filter((o) => !o.trail.complete).length;
  const select = (id: string) => setParams({ id }, { replace: true });

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Onboarding</h1>
          <p className="text-sm text-muted-foreground">{open === 1 ? "1 cliente chegando" : `${open} clientes chegando`}</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && <Button variant="outline" className="gap-1.5" disabled={!!error} onClick={() => setDialog("etapas")}><Settings2 className="h-4 w-4" /> Editar etapas</Button>}
          <Button className="gap-1.5" disabled={!!error} onClick={() => setDialog("novo")}><Plus className="h-4 w-4" /> Novo onboarding</Button>
        </div>
      </header>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Não deu para carregar o onboarding.</p>
      ) : !selected ? (
        <p className="rounded-2xl border border-dashed border-border/50 p-6 text-center text-sm text-muted-foreground">Nenhum cliente chegando. Toque em Novo onboarding para começar.</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <ul className="space-y-2">
            {list.map((o) => (
              <li key={o.id}>
                <OnboardingCard onboarding={o} selected={o.id === selected.id} onSelect={() => select(o.id)} />
              </li>
            ))}
          </ul>

          <div className="min-w-0 space-y-2">
            <OnboardingTrail onboarding={selected} canRegister={isAdmin} canContracts={canContracts} onRegister={() => setDialog("cadastro")} onContract={() => setDialog("contrato")} onOpen={(path) => navigate(path)} />
            {isAdmin && (
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="text-muted-foreground">Cancelar este onboarding</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancelar o onboarding de {selected.name}?</AlertDialogTitle>
                    <AlertDialogDescription>As etapas e o que já foi marcado são apagados. Se o cliente já foi cadastrado, continua em Clientes.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Voltar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => cancel.mutate(selected.id)}>Cancelar onboarding</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      )}

      {dialog === "novo" && <NewOnboardingDialog onClose={close} onCreated={select} />}
      {dialog === "etapas" && <TemplateDialog onClose={close} />}
      {dialog === "cadastro" && selected && <RegisterClientDialog onboardingId={selected.id} defaultName={selected.name} contract={selected.contract} attached={selected.attached} onClose={close} />}
      {dialog === "contrato" && selected && <ContractDialog onboarding={selected} onClose={close} />}
    </div>
  );
}
