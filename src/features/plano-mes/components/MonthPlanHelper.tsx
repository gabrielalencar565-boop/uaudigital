import { useQuery } from "@tanstack/react-query";
import { BarChart3, Bookmark, CalendarPlus, Check, Lightbulb, Plus, Sparkles, Trophy } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { monthLabel } from "@/features/gestao/lib/content-month";
import type { AiReading } from "@/features/resultados/lib/ai-reading";
import type { MediaInsight, MetricSnapshot } from "@/features/resultados/lib/report-metrics";
import { useMonthPlan } from "../hooks/use-month-plan";
import { monthProgress, shiftMonth } from "../lib/month-plan";
import { reviewLastPeriod, type PlanIdea } from "../lib/month-review";

const int = (n: number) => n.toLocaleString("pt-BR");
const IDEA_ICONS: Record<string, typeof Trophy> = { formato: BarChart3, continuar: Trophy, salvar: Bookmark, frequencia: CalendarPlus };

function Stat({ value, label, className }: { value: string; label: string; className?: string }) {
  return (
    <div className="rounded-lg bg-background/70 px-3 py-2">
      <p className={cn("text-xl font-bold leading-tight tabular-nums", className)}>{value}</p>
      <p className="text-[11px] leading-snug text-muted-foreground">{label}</p>
    </div>
  );
}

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
          <div className="grid grid-cols-3 gap-2">
            <Stat value={int(review.posts)} label={review.posts === 1 ? "post em 30 dias" : "posts em 30 dias"} />
            <Stat value={int(review.typical)} label="contas por post típico" />
            {review.change === null ? (
              <Stat value="—" label="sem comparação ainda" className="text-muted-foreground" />
            ) : (
              <Stat value={`${review.change >= 0 ? "+" : "−"}${Math.abs(review.change)}%`} label="contra os 30 dias antes" className={review.change >= 0 ? "text-emerald-500" : "text-amber-500"} />
            )}
          </div>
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
          <div className="space-y-1.5">
            <p className="text-xs font-medium">Ideias para as entregas</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ideas.map((idea) => {
                const used = added.includes(idea.delivery);
                const Icon = IDEA_ICONS[idea.id] ?? Sparkles;
                return (
                  <div key={idea.id} className="flex flex-col items-start gap-1 rounded-lg bg-background/70 p-3">
                    <Icon className="h-4 w-4 text-violet-400" />
                    <p className="text-xs font-semibold leading-snug">{idea.title}</p>
                    <p className="line-clamp-3 flex-1 text-[11px] leading-snug text-muted-foreground">{idea.why}</p>
                    <button type="button" disabled={used} onClick={() => onAdd(idea.delivery, idea.quantity)}
                      className={cn("mt-1 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition",
                        used ? "border-transparent text-emerald-500" : "border-violet-500/50 bg-violet-500/15 text-violet-600 hover:bg-violet-500/25 dark:text-violet-300")}>
                      {used ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />} {used ? "No plano" : "Usar"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
