import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useRole } from "@/hooks/use-role";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { getFixedAssignee, useDefaultFlowWithDates } from "@/features/gestao/components/PmStageFlowConfig";
import { useClientGoals } from "@/features/plano-mes/hooks/use-client-goals";
import { ClientGoalsDetail } from "@/features/meu-painel/components/ClientGoalsDetail";
import { buildGoalAlerts, SHORT_GOAL_LABEL, type ClientInfo, type GoalAlert, type GoalAlertLevel } from "@/features/plano-mes/lib/client-goals";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas fora dos tipos gerados
const sb = supabase as any;
const ROTATE_MS = 9000;
const MAX_GOALS = 3;
const short = (n: number) => (n < 10000 ? n.toLocaleString("pt-BR") : new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(n));

const LEVEL: Record<GoalAlertLevel, { label: string; tag: string }> = {
  grave: { label: "grave", tag: "bg-red-400 text-red-950" },
  atencao: { label: "atenção", tag: "bg-amber-300 text-amber-950" },
  sem_dados: { label: "sem números", tag: "bg-white/20 text-white" },
  sem_plano: { label: "sem plano", tag: "bg-white/20 text-white" },
};

const todayInBrazil = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Faixa do banner: os clientes com meta faltando, passando em loop (2 por vez; 1 no celular). Clicar abre o detalhe. */
export function ClientGoalsTicker({ className, perPage: fixedPerPage }: { className?: string; perPage?: 1 | 2 }) {
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const { stageAssignees } = useDefaultFlowWithDates();
  const [openId, setOpenId] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const perPage = fixedPerPage ?? (isMobile ? 1 : 2);
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [held, setHeld] = useState(false);
  const todayKey = todayInBrazil();

  const clientsQ = useQuery({
    queryKey: ["client_goals_ticker_clients"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ClientInfo[]> => {
      const { data, error } = await sb.from("clients").select("id, name, logo_url").eq("is_active", true).eq("is_freelancer_sentinel", false);
      if (error) throw error;
      return data ?? [];
    },
  });

  // os clientes em que a pessoa é a responsável pelo planejamento; admin sem cliente próprio vê todos
  const clients = useMemo(() => {
    const all = clientsQ.data ?? [];
    const mine = all.filter((c) => getFixedAssignee(stageAssignees, "planejamento", c.id) === user?.id);
    return mine.length === 0 && isAdmin ? all : mine;
  }, [clientsQ.data, stageAssignees, user?.id, isAdmin]);

  const goals = useClientGoals(clients, todayKey);
  const alerts = buildGoalAlerts(goals.rows);
  const pages = Math.ceil(alerts.length / perPage);
  const current = pages ? page % pages : 0;
  const rotating = !paused && !held && !openId && pages > 1;
  const openRow = goals.rows.find((r) => r.client.id === openId) ?? null;

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setPage((p) => p + 1), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [rotating, page]);

  if (goals.rows.length === 0) return null;

  const go = (step: number) => setPage((current + step + pages) % pages);
  const control = "grid h-6 w-6 place-items-center rounded-full text-white/70 transition hover:bg-white/15 hover:text-white";

  return (
    <section
      aria-label="Metas dos seus clientes"
      className={cn("border-t border-white/15 pt-3 text-white", className)}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {pages === 0 ? (
        <p className="text-xs text-white/70">Metas dos seus clientes em dia.</p>
      ) : (
        <div className={cn("flex items-center gap-2", fixedPerPage === 1 && "flex-col items-stretch gap-1")}>
          <div key={current} className={cn("grid min-w-0 flex-1 grid-cols-1 gap-3", perPage === 2 && "md:grid-cols-2")} style={{ animation: "fadeUp 0.35s ease-out" }}>
            {alerts.slice(current * perPage, current * perPage + perPage).map((alert) => (
              <Alert key={alert.client.id} alert={alert} onOpen={() => setOpenId(alert.client.id)} />
            ))}
          </div>
          {pages > 1 && (
            <div className={cn("flex shrink-0 flex-col items-center", fixedPerPage === 1 && "flex-row justify-between")}>
              <div className="flex">
                <button type="button" aria-label="Anterior" className={control} onClick={() => go(-1)}><ChevronLeft className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label={paused ? "Continuar" : "Pausar"} className={control} onClick={() => setPaused((v) => !v)}>
                  {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                </button>
                <button type="button" aria-label="Próximo" className={control} onClick={() => go(1)}><ChevronRight className="h-3.5 w-3.5" /></button>
              </div>
              <span className="text-[10px] tabular-nums text-white/60">{current + 1} de {pages}</span>
            </div>
          )}
        </div>
      )}
      <ClientGoalsDetail row={openRow} todayKey={todayKey} onClose={() => setOpenId(null)} />
    </section>
  );
}

function Alert({ alert, onOpen }: { alert: GoalAlert; onOpen: () => void }) {
  const { client, goals, level, state } = alert;
  const style = LEVEL[level];
  const extra = goals.length - MAX_GOALS;

  return (
    <button type="button" onClick={onOpen} title="Ver detalhes" className="flex min-w-0 items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-white/10">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/20 text-xs font-bold">
        {client.logo_url ? <img src={client.logo_url} alt="" className="h-full w-full object-cover" /> : client.name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold leading-tight">{client.name}</span>
          <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold", style.tag)}>{state === "sem_meta" ? "sem meta" : style.label}</span>
          {extra > 0 && <span className="shrink-0 text-[10px] text-white/60">+{extra}</span>}
        </span>
        {goals.length === 0 ? (
          <span className="block text-[11px] leading-snug text-white/70">{state === "sem_meta" ? "Plano sem metas de resultado" : "Defina o plano do mês"}</span>
        ) : (
          <span className="mt-1 flex gap-2.5">
            {goals.slice(0, MAX_GOALS).map((goal) => (
              <span key={goal.key} className="min-w-0 flex-1">
                <span className="block truncate text-[10px] leading-tight text-white/70">{SHORT_GOAL_LABEL[goal.key]}</span>
                <span className="block truncate text-[11px] leading-tight tabular-nums">
                  <b>{goal.current === null ? "—" : short(goal.current)}</b><span className="text-white/60">/{short(goal.target)}</span>
                </span>
                <span className="mt-0.5 block h-1 rounded-full bg-white/25">
                  <span className={cn("block h-1 rounded-full", goal.status === "atras" ? "bg-amber-300" : "bg-emerald-300")} style={{ width: `${Math.min(100, ((goal.current ?? 0) / goal.target) * 100)}%` }} />
                </span>
              </span>
            ))}
          </span>
        )}
      </span>
    </button>
  );
}
