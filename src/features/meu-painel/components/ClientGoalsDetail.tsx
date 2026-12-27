import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Lightbulb } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useMediaInsights, useMetricSnapshots } from "@/features/resultados/hooks/use-resultados";
import { SHORT_GOAL_LABEL, weeklyValues, type ClientGoalRow } from "@/features/plano-mes/lib/client-goals";
import { DEFAULT_CUT, type Goal } from "@/features/plano-mes/lib/month-plan";
import { guessNiche, referenceLinks } from "@/features/plano-mes/lib/niche";
import { weekPlan } from "@/features/plano-mes/lib/week-plan";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas fora dos tipos gerados
const sb = supabase as any;
const int = (n: number) => n.toLocaleString("pt-BR");

/** Todas as metas do mês do cliente, com gráficos, e o que fazer nesta semana. */
export function ClientGoalsDetail({ row, todayKey, onClose }: { row: ClientGoalRow | null; todayKey: string; onClose: () => void }) {
  return (
    <Dialog open={!!row} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto text-foreground" onOpenAutoFocus={(e) => e.preventDefault()}>
        {row && <Body row={row} todayKey={todayKey} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ row, todayKey }: { row: ClientGoalRow; todayKey: string }) {
  const { client, goals, month } = row;
  const navigate = useNavigate();
  const snapshots = useMetricSnapshots(client.id);
  const media = useMediaInsights(client.id);
  const cutQ = useQuery({
    enabled: !!month,
    queryKey: ["client_goals_cut", client.id, month],
    queryFn: async (): Promise<number> => {
      const { data, error } = await sb.from("client_month_plans").select("targets").eq("client_id", client.id).eq("month", month).maybeSingle();
      if (error) throw error;
      return data?.targets?.corte ?? DEFAULT_CUT;
    },
  });

  const loading = snapshots.isLoading || media.isLoading;
  const running = !!month && month <= todayKey;
  const daysLeft = running ? new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate() - Number(todayKey.slice(8, 10)) : null;

  const allMedia = media.data ?? [];

  // o nicho corrigido à mão fica guardado neste navegador
  const nicheKey = `client_niche:${client.id}`;
  const [typed, setTyped] = useState(() => localStorage.getItem(nicheKey));
  const niche = typed ?? guessNiche(client.name, allMedia.map((m) => m.caption));
  const changeNiche = (value: string) => {
    setTyped(value);
    localStorage.setItem(nicheKey, value);
  };

  const { summary, tips } = weekPlan({
    goals: running ? goals : [],
    month: running && month ? month : `${todayKey.slice(0, 7)}-01`,
    todayKey,
    cut: cutQ.data ?? DEFAULT_CUT,
    snapshots: snapshots.data ?? [],
    media: allMedia,
  });

  return (
    <>
      <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
        {client.logo_url && <img src={client.logo_url} alt="" className="h-10 w-10 rounded-full object-cover" />}
        <div>
          <DialogTitle className="text-base">{client.name}</DialogTitle>
          <DialogDescription>
            {goals.length === 0
              ? "Sem metas para este mês"
              : daysLeft === null
                ? "O mês das metas ainda não começou"
                : daysLeft === 0 ? "Último dia do mês" : `${daysLeft} ${daysLeft === 1 ? "dia" : "dias"} para fechar o mês`}
          </DialogDescription>
        </div>
      </DialogHeader>

      {goals.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {goals.map((goal) => (
            <GoalCard key={goal.key} goal={goal} weeks={running && month ? weeklyValues(goal.key, month, todayKey, cutQ.data ?? DEFAULT_CUT, snapshots.data ?? [], allMedia) : []} />
          ))}
        </div>
      )}

      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Lightbulb className="h-4 w-4 text-amber-500" />O que fazer esta semana</h3>
        {loading && <p className="text-sm text-muted-foreground">Lendo o relatório…</p>}
        {!loading && (
          <>
            <p className="text-sm text-muted-foreground">{summary}</p>
            <ol className="divide-y divide-border rounded-xl border border-border">
              {tips.map((tip, i) => (
                <li key={tip.ask} className="flex gap-3 p-3 text-sm">
                  <TipNumber n={i + 1} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{tip.ask}</p>
                    <p className="mt-0.5 text-muted-foreground">{tip.why}</p>
                    {tip.url && <a href={tip.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary hover:underline">Ver o post</a>}
                  </div>
                  {tip.thumb && <img src={tip.thumb} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover" />}
                </li>
              ))}
              <li className="flex gap-3 p-3 text-sm">
                <TipNumber n={tips.length + 1} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Dá uma olhada no que está em alta e cria algo em cima</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      aria-label="Nicho do cliente"
                      value={niche}
                      onChange={(e) => changeNiche(e.target.value)}
                      placeholder="digite o nicho"
                      className="h-7 w-40 rounded-full border border-border bg-background px-3 text-xs outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    {niche.trim() && referenceLinks(niche).map((link) => (
                      <a key={link.label} href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium transition hover:bg-accent/40">
                        {link.label}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              </li>
            </ol>
          </>
        )}
      </section>

      <Button className="w-full sm:w-auto sm:self-end" onClick={() => navigate(`/clientes/${client.id}?secao=planejamento`)}>
        {goals.length ? "Abrir planejamento" : "Definir plano do mês"}
      </Button>
    </>
  );
}

const TipNumber = ({ n }: { n: number }) => (
  <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{n}</span>
);

function GoalCard({ goal, weeks }: { goal: Goal; weeks: number[] }) {
  const behind = goal.status === "atras" || goal.status === "nao_batida";
  const fill = behind ? "bg-amber-500" : "bg-emerald-500";
  const max = Math.max(...weeks, 1);
  const missing = goal.current === null ? null : goal.target - goal.current;

  return (
    <div className="rounded-xl border border-border p-3">
      <p className="truncate text-xs text-muted-foreground" title={goal.label}>{SHORT_GOAL_LABEL[goal.key]}</p>
      <p className="text-xl font-semibold tabular-nums">
        {goal.current === null ? "—" : int(goal.current)} <span className="text-xs font-normal text-muted-foreground">de {int(goal.target)}</span>
      </p>
      <div className="relative mt-1.5 h-2 rounded-full bg-muted">
        <div className={cn("h-full rounded-full", fill)} style={{ width: `${Math.min(100, ((goal.current ?? 0) / goal.target) * 100)}%` }} />
        {goal.pace !== null && <span title="Onde deveria estar hoje" className="absolute -top-1 h-4 w-0.5 rounded-full bg-foreground" style={{ left: `${Math.min(99, goal.pace * 100)}%` }} />}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {goal.status === "a_comecar" ? "começa no dia 1º" : missing === null ? "ainda sem números" : missing <= 0 ? "meta alcançada" : `${missing === 1 ? "falta" : "faltam"} ${int(missing)}`}
      </p>
      {weeks.length > 0 && (
        <>
          <div aria-hidden="true" className="mt-2 flex h-9 items-end gap-1">
            {weeks.map((value, i) => (
              <span key={i} title={`Semana ${i + 1}: ${int(value)}`} className={cn("flex-1 rounded", fill)} style={{ height: `${Math.max(6, (Math.max(0, value) / max) * 100)}%` }} />
            ))}
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">semana a semana</p>
        </>
      )}
    </div>
  );
}
