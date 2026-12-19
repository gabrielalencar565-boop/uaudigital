import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useInstagramConnections } from "@/features/calendario/hooks/use-instagram";
import { useMediaInsights, useMetricSnapshots, useSyncInsights } from "@/features/resultados/hooks/use-resultados";
import { monthProgress, type Goal, type GoalStatus, type Numbers } from "../lib/month-plan";

const int = (n: number) => n.toLocaleString("pt-BR");
const shortDate = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

const STATUS: Record<GoalStatus, { label: string; text: string; bar: string }> = {
  batida: { label: "batida", text: "text-emerald-500", bar: "bg-emerald-500" },
  no_ritmo: { label: "no ritmo", text: "text-emerald-500", bar: "bg-emerald-500" },
  atras: { label: "atrás", text: "text-amber-500", bar: "bg-amber-500" },
  nao_batida: { label: "não bateu", text: "text-amber-500", bar: "bg-amber-500" },
  sem_dados: { label: "sem dados", text: "text-muted-foreground", bar: "bg-muted-foreground" },
  a_comecar: { label: "a começar", text: "text-muted-foreground", bar: "bg-muted-foreground" },
};

/** Metas do plano rodando do dia 1 ao fim do mês, com os números do Instagram. Uma linha por meta. */
export function MonthGoals({ clientId, month, targets }: { clientId: string; month: string; targets: Numbers }) {
  const snapshots = useMetricSnapshots(clientId);
  const media = useMediaInsights(clientId);
  const sync = useSyncInsights();
  const connected = (useInstagramConnections().data ?? []).some((c) => c.client_id === clientId && c.status === "active");

  const progress = monthProgress(month, targets, snapshots.data ?? [], media.data ?? []);
  if (!progress.goals.length) return null;

  const onTrack = progress.goals.filter((g) => g.status === "batida" || g.status === "no_ritmo").length;
  const when =
    progress.phase === "a_comecar" ? "começa no dia 1º"
    : progress.phase === "encerrado" ? "mês encerrado"
    : `dia ${progress.day} de ${progress.days}`;

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-semibold">Metas · {when}</p>
        {progress.phase !== "a_comecar" && (
          <p className="text-[11px] text-muted-foreground">
            {onTrack} de {progress.goals.length} {progress.phase === "encerrado" ? "batidas" : "no ritmo"}
            {progress.dataUntil ? ` · números até ${shortDate(progress.dataUntil)}` : " · ainda sem números do mês"}
          </p>
        )}
      </div>

      {progress.goals.map((goal) => <GoalRow key={goal.key} goal={goal} />)}

      {progress.phase === "andando" && progress.goals.some((g) => g.pace !== null) && (
        <p className="text-[11px] text-muted-foreground">O risco marca onde a meta deveria estar hoje.</p>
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
    <div className="space-y-1">
      {goal.role && <p className={cn("text-[10px] font-medium", goal.role === "principal" ? "text-violet-400" : "text-muted-foreground")}>{goal.role === "principal" ? "Meta principal" : "Apoio"}</p>}
      <p className={cn("text-xs", goal.role === "principal" && "text-sm font-medium")}>{goal.label}</p>
      <div className="relative h-1.5 rounded-full bg-border">
        <div className={cn("h-full rounded-full", status.bar)} style={{ width: `${filled}%` }} />
        {goal.pace !== null && <span className="absolute -top-[3px] h-3 w-0.5 bg-foreground" style={{ left: `${Math.min(99, goal.pace * 100)}%` }} />}
      </div>
      <p className="flex justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="tabular-nums"><span className="text-sm font-semibold text-foreground">{goal.current === null ? "—" : int(goal.current)}</span> de {int(goal.target)}</span>
        <span className={status.text}>{goal.key === "post_tipico" && goal.status === "atras" ? "abaixo" : status.label}</span>
      </p>
    </div>
  );
}
