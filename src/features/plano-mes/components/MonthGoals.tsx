import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useInstagramConnections } from "@/features/calendario/hooks/use-instagram";
import { useMediaInsights, useMetricSnapshots, useSyncInsights } from "@/features/resultados/hooks/use-resultados";
import { monthProgress, type Goal, type GoalStatus, type Numbers } from "../lib/month-plan";

const int = (n: number) => n.toLocaleString("pt-BR");
const shortDate = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

const GOOD = { tag: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", bar: "bg-emerald-500" };
const WARN = { tag: "bg-amber-500/15 text-amber-600 dark:text-amber-400", bar: "bg-amber-500" };
const IDLE = { tag: "bg-muted text-muted-foreground", bar: "bg-muted-foreground" };

const STATUS: Record<GoalStatus, { label: string; tag: string; bar: string }> = {
  batida: { label: "batida", ...GOOD },
  no_ritmo: { label: "no ritmo", ...GOOD },
  atras: { label: "atrás", ...WARN },
  nao_batida: { label: "não bateu", ...WARN },
  sem_dados: { label: "sem dados", ...IDLE },
  a_comecar: { label: "a começar", ...IDLE },
};

/** A frase embaixo da barra: quanto falta, ou quanto passou. */
function remaining({ current, target, status }: Goal) {
  if (status === "a_comecar") return "começa no dia 1º";
  if (current === null) return "ainda sem números";
  if (current > target) return `${int(current - target)} acima da meta`;
  if (current === target) return "meta alcançada";
  const missing = target - current;
  return `${status === "nao_batida" ? "faltaram" : missing === 1 ? "falta" : "faltam"} ${int(missing)}`;
}

/** Metas do plano rodando do dia 1 ao fim do mês, com os números do Instagram. Uma linha por meta. */
export function MonthGoals({ clientId, month, targets }: { clientId: string; month: string; targets: Numbers }) {
  const snapshots = useMetricSnapshots(clientId);
  const media = useMediaInsights(clientId);
  const sync = useSyncInsights();
  const connected = (useInstagramConnections().data ?? []).some((c) => c.client_id === clientId && c.status === "active");

  const progress = monthProgress(month, targets, snapshots.data ?? [], media.data ?? []);
  if (!progress.goals.length) return null;

  const onTrack = progress.goals.filter((g) => g.status === "batida" || g.status === "no_ritmo").length;
  const left = progress.days - progress.day;
  const when =
    progress.phase === "a_comecar" ? "começa no dia 1º"
    : progress.phase === "encerrado" ? "mês encerrado"
    : left === 0 ? "último dia"
    : `${left} ${left === 1 ? "dia restante" : "dias restantes"}`;

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">Metas</p>
          <p className="text-[11px] text-muted-foreground">{when}</p>
        </div>
        {progress.phase !== "a_comecar" && (
          <p className="text-[11px] text-muted-foreground">
            {onTrack} de {progress.goals.length} {progress.phase === "encerrado" ? "batidas" : "no ritmo"}
            {progress.dataUntil ? ` · números até ${shortDate(progress.dataUntil)}` : " · ainda sem números do mês"}
          </p>
        )}
      </div>

      {progress.goals.map((goal) => <GoalRow key={goal.key} goal={goal} />)}

      {progress.phase === "andando" && progress.goals.some((g) => g.pace !== null) && (
        <p className="text-[11px] text-muted-foreground">O risco mostra onde a meta deveria estar hoje.</p>
      )}
      {connected && progress.phase !== "a_comecar" && (
        <Button variant="outline" size="sm" className="h-7 w-full gap-1.5 text-xs" disabled={sync.isPending} onClick={() => sync.mutate({ clientId })}>
          <RefreshCw className={cn("h-3 w-3", sync.isPending && "animate-spin")} /> Atualizar dados
        </Button>
      )}
    </div>
  );
}

function GoalRow({ goal }: { goal: Goal }) {
  const status = STATUS[goal.status];
  const filled = Math.max(0, Math.min(100, ((goal.current ?? 0) / goal.target) * 100));

  return (
    <div className="space-y-1.5 border-t border-border/50 pt-3">
      {goal.role && <p className={cn("text-[11px] font-semibold", goal.role === "principal" ? "text-violet-600 dark:text-violet-300" : "text-muted-foreground")}>{goal.role === "principal" ? "Meta principal" : "Apoio"}</p>}
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-medium leading-snug">{goal.label}</p>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", status.tag)}>
          {goal.key === "post_tipico" && goal.status === "atras" ? "abaixo" : status.label}
        </span>
      </div>
      <p className="tabular-nums text-muted-foreground">
        <span className="text-2xl font-bold leading-none text-foreground">{goal.current === null ? "—" : int(goal.current)}</span>
        <span className="text-xs"> de {int(goal.target)}</span>
      </p>
      <div className="relative h-2.5 rounded-full bg-border">
        <div className={cn("h-full rounded-full", status.bar)} style={{ width: `${filled}%` }} />
        {goal.pace !== null && <span className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-foreground" style={{ left: `${Math.min(99, goal.pace * 100)}%` }} />}
      </div>
      <p className="text-[11px] text-muted-foreground">{remaining(goal)}</p>
    </div>
  );
}
