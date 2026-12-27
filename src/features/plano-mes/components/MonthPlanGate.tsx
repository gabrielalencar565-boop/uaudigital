import { useState, type ReactNode } from "react";
import { Lock, Pencil, Target } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useRole } from "@/hooks/use-role";
import { cn } from "@/lib/utils";
import { useSession } from "@/hooks/use-session";
import { useMonthPlan, useSaveMonthPlan } from "../hooks/use-month-plan";
import { METRICS, OBJECTIVES, PLAN_RULE_START, isFilled, isLocked, metricLabel, planTitle } from "../lib/month-plan";
import { MonthGoals } from "./MonthGoals";
import { MonthPlanDialog } from "./MonthPlanDialog";
import { OBJECTIVE_ICONS } from "./objective-icons";

const int = (n: number) => n.toLocaleString("pt-BR");

/**
 * Mostra o plano do mês acima do conteúdo e diz a quem está dentro se o mês está travado.
 * Antes de PLAN_RULE_START não mostra nada.
 */
export function MonthPlanGate({ clientId, clientName, month, always, side, children }: {
  clientId: string | null; clientName?: string; month: string | null; children: (locked: boolean) => ReactNode;
  /** mostra o plano também nos meses anteriores à regra (sem travar) */
  always?: boolean;
  /** plano e metas numa coluna à direita do conteúdo (aba Planejamento) */
  side?: boolean;
}) {
  const applies = !!clientId && !!month && (always || month >= PLAN_RULE_START);
  const query = useMonthPlan(applies ? clientId : null, month);
  const save = useSaveMonthPlan();
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const [open, setOpen] = useState(false);

  if (!applies) return <>{children(false)}</>;

  const plan = query.data ?? null;
  // Enquanto carrega (ou se a consulta falhar) ninguém é travado nem destravado por engano na tela.
  const known = query.isSuccess;
  const locked = known && isLocked(month, plan);
  const filled = isFilled(plan);
  const objectiveType = OBJECTIVES.find((o) => o.key === plan?.objective_type);
  const ObjectiveIcon = objectiveType ? OBJECTIVE_ICONS[objectiveType.key] : Target;
  const total = plan?.deliveries?.reduce((sum, d) => sum + d.quantity, 0) ?? 0;

  const release = () =>
    save.mutate({ client_id: clientId, month, released_at: new Date().toISOString() }, {
      onSuccess: () => toast.success("Mês liberado sem plano."),
      onError: () => toast.error("Não deu para liberar o mês."),
    });

  const cards = (
    <>
      {known && locked && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <Lock className="h-5 w-5 shrink-0 text-amber-500" />
          <div className="min-w-[14rem] flex-1">
            <p className="text-sm font-semibold">{planTitle(month)} ainda não foi definido</p>
            <p className="text-xs text-muted-foreground">Preencha objetivo, entregas, metas e KPI para liberar a criação de conteúdos.</p>
          </div>
          {isAdmin && <Button variant="ghost" size="sm" disabled={save.isPending} onClick={release}>Liberar sem plano</Button>}
          <Button size="sm" className="gap-1.5 rounded-full" onClick={() => setOpen(true)}>
            <Target className="h-3.5 w-3.5" /> Definir plano
          </Button>
        </div>
      )}

      {known && !locked && filled && plan && !side && (
        <div className="space-y-2 rounded-2xl border border-border/40 bg-card p-4">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-violet-400" />
            <p className="min-w-0 flex-1 text-sm font-semibold">{planTitle(month)}: {plan.objective}</p>
            <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => setOpen(true)}>
              <Pencil className="h-3 w-3" /> Editar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Entregas:</span> {plan.deliveries.map((d) => `${d.quantity} ${d.label}`).join(" · ")}
          </p>
          {Object.keys(plan.targets ?? {}).length > 0 && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Metas:</span>{" "}
              {METRICS.filter((m) => plan.targets[m.key]).map((m) => `${metricLabel(m.key, plan.targets.corte).toLowerCase()}: ${int(plan.targets[m.key]!)}`).join(" · ")}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">KPI:</span> {[plan.kpi_main, plan.kpi_support, plan.kpi_client].filter(Boolean).join(" · ")}
          </p>
        </div>
      )}

      {known && !locked && filled && plan && side && (
        <div className="space-y-4 rounded-2xl border border-border/40 bg-card p-4">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-violet-400" />
            <p className="min-w-0 flex-1 text-sm font-semibold">{planTitle(month)}</p>
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Editar plano" onClick={() => setOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="rounded-xl bg-violet-500/15 p-3">
            {objectiveType && (
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                <ObjectiveIcon className="h-3.5 w-3.5" /> {objectiveType.label}
              </p>
            )}
            <p className="mt-1 break-words text-sm font-semibold leading-snug">{plan.objective}</p>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-semibold">Entregas</p>
              <p className="text-[11px] text-muted-foreground">{total} no total</p>
            </div>
            <ul className="mt-2 space-y-2">
              {plan.deliveries.map((d, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-violet-500/15 px-1 text-xs font-bold tabular-nums text-violet-600 dark:text-violet-300">{d.quantity}</span>
                  <span className="min-w-0 break-words pt-0.5 text-xs leading-snug">{d.label}</span>
                </li>
              ))}
            </ul>
          </div>
          <MonthGoals clientId={clientId} month={month} targets={plan.targets ?? {}} />
          {plan.kpi_client && (
            <div className="rounded-xl bg-muted/40 p-3">
              <p className="text-[11px] font-semibold text-muted-foreground">Cliente informa</p>
              <p className="mt-0.5 break-words text-xs">{plan.kpi_client}</p>
            </div>
          )}
        </div>
      )}

      {known && !locked && !filled && (
        <div className={cn("flex gap-3 rounded-2xl border border-dashed border-border/50 px-4 py-2.5 text-xs text-muted-foreground", side ? "flex-col items-stretch" : "items-center")}>
          <span className="min-w-0 flex-1">
            {planTitle(month)}: {plan?.released_at ? "liberado sem plano por um admin." : "ainda sem plano (obrigatório a partir de fevereiro de 2027)."}
          </span>
          <Button variant={side ? "outline" : "ghost"} size="sm" className="h-7 text-xs" onClick={() => setOpen(true)}>Definir plano</Button>
        </div>
      )}
    </>
  );
  const editor = open && <MonthPlanDialog clientId={clientId} clientName={clientName} month={month} plan={plan} onClose={() => setOpen(false)} />;

  if (side) {
    // a largura que conta é a da própria aba: estreita, o plano sobe para cima do conteúdo
    return (
      <div className="[container-type:inline-size]">
        <div className="grid items-start gap-4 [@container(min-width:600px)]:grid-cols-[minmax(0,1fr)_240px] [@container(min-width:900px)]:grid-cols-[minmax(0,1fr)_300px]">
          <aside className="min-w-0 space-y-3 [@container(min-width:600px)]:order-2">{cards}</aside>
          <div className="min-w-0 [@container(min-width:600px)]:order-1">{children(locked)}</div>
        </div>
        {editor}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {cards}
      {children(locked)}
      {editor}
    </div>
  );
}
