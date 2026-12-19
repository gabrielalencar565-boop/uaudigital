import { useQuery } from "@tanstack/react-query";
import { Check, Lightbulb, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { monthLabel } from "@/features/gestao/lib/content-month";
import type { AiReading } from "@/features/resultados/lib/ai-reading";
import type { MediaInsight, MetricSnapshot } from "@/features/resultados/lib/report-metrics";
import { useMonthPlan } from "../hooks/use-month-plan";
import { monthProgress, shiftMonth } from "../lib/month-plan";
import { reviewLastPeriod, type PlanIdea } from "../lib/month-review";

const int = (n: number) => n.toLocaleString("pt-BR");

/** A "Leitura com IA" mais recente dos Resultados, se o cliente tiver uma salva. */
function useSavedReading(clientId: string) {
  return useQuery({
    queryKey: ["content_reading_for_plan", clientId],
    queryFn: async (): Promise<AiReading | null> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from("content_readings").select("reading").eq("client_id", clientId).maybeSingle();
      if (error) throw error;
      return data?.reading ?? null;
    },
  });
}

/** Mostra como foi o período anterior e dá ideias que entram no plano com um toque. */
export function MonthPlanHelper({ clientId, month, media, snapshots, added, startOpen, onAdd, onObjective }: {
  clientId: string; month: string; media: MediaInsight[]; snapshots: MetricSnapshot[];
  added: string[]; startOpen: boolean; onAdd: (label: string, quantity: number) => void; onObjective: (text: string) => void;
}) {
  const review = reviewLastPeriod(media);
  const reading = useSavedReading(clientId).data;
  const previousMonth = shiftMonth(month, -1);
  const previous = useMonthPlan(clientId, previousMonth).data;
  const progress = previous && Object.keys(previous.targets ?? {}).length ? monthProgress(previousMonth, previous.targets, snapshots, media) : null;

  const aiIdeas: PlanIdea[] = (reading?.ideias ?? []).slice(0, 4).map((idea, i) => ({
    id: `ia-${i}`, title: idea.titulo, why: `${idea.formato} · ${idea.objetivo}`, delivery: `${idea.formato}: ${idea.titulo}`, quantity: 1,
  }));
  const directions = (reading?.plano ?? []).filter((p) => p.prioridade === "alta").slice(0, 2);
  const ideas = [...review.ideas, ...aiIdeas];

  if (!review.posts && !ideas.length && !progress) return null;

  return (
    <details open={startOpen} className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <Lightbulb className="h-4 w-4 text-violet-400" /> Ajuda para montar: como foi até aqui
      </summary>

      <div className="mt-3 space-y-3">
        {review.typical !== null && (
          <p className="text-xs text-muted-foreground">
            Nos últimos 30 dias: <b className="text-foreground">{review.posts} posts</b>, e um post típico alcançou <b className="text-foreground">{int(review.typical)} contas</b>
            {review.change !== null && (
              <>, <b className={review.change >= 0 ? "text-emerald-500" : "text-amber-500"}>{Math.abs(review.change)}% {review.change >= 0 ? "a mais" : "a menos"}</b> que nos 30 dias anteriores</>
            )}.
          </p>
        )}

        {progress && progress.phase !== "a_comecar" && (
          <p className="text-xs text-muted-foreground">
            Metas de {monthLabel(previousMonth).split(" ")[0].toLowerCase()}:{" "}
            {progress.goals.map((g) => `${g.label.toLowerCase()} ${g.current === null ? "sem dados" : `${int(g.current)} de ${int(g.target)}`}`).join(" · ")}.
          </p>
        )}

        {directions.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium">Para onde ir (toque para usar como objetivo)</p>
            <div className="flex flex-wrap gap-1.5">
              {directions.map((d) => (
                <button key={d.titulo} type="button" title={d.porque} onClick={() => onObjective(d.titulo)} className="rounded-full border border-border/60 px-3 py-1 text-left text-xs hover:border-violet-500/50 hover:text-violet-400">
                  {d.titulo}
                </button>
              ))}
            </div>
          </div>
        )}

        {ideas.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium">Ideias para as entregas</p>
            {ideas.map((idea) => {
              const used = added.includes(idea.delivery);
              return (
                <div key={idea.id} className="flex items-center gap-2 border-t border-border/30 py-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs">{idea.title}</p>
                    <p className="text-[11px] text-muted-foreground">{idea.why}</p>
                  </div>
                  <Button variant="ghost" size="sm" className="h-7 shrink-0 gap-1 text-xs" disabled={used} onClick={() => onAdd(idea.delivery, idea.quantity)}>
                    {used ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />} {used ? "No plano" : "Usar"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </details>
  );
}
