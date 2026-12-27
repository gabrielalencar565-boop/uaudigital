import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useViewedUser } from "@/features/meu-painel/view-as";
import { useMagicNumberConfig } from "@/features/data/queries";
import { getFixedAssignee, useDefaultFlowWithDates } from "@/features/gestao/components/PmStageFlowConfig";
import { monthKey } from "@/features/gestao/lib/content-month";

import { nextBusinessDay, previousBusinessDay } from "./calendar";
import { FLUXO_CONFIG } from "./config";
import { planningStatus } from "./planning";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- colunas fora dos tipos gerados
const sb = supabase as any;

type Client = { id: string; name: string; logo_url: string | null; paused_from: string | null; resumed_from: string | null; ended_at: string | null };

export type PersonPlanning = ReturnType<typeof planningStatus> & {
  userId: string;
  name: string;
  clients: number;
  p01: number;
  p02: number;
  missing: string[];
};

/** Em desenvolvimento dá para simular outro dia com ?hoje=2027-01-07. */
export function currentDate() {
  const simulated = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("hoje") : null;
  return simulated ? new Date(`${simulated}T12:00:00`) : new Date();
}

/** Metas e atrasos de planejamento: os próprios e, para líder e gestão, os do setor. */
export function usePlanningAlerts() {
  const { userId: viewerId } = useViewedUser();
  const { stageAssignees } = useDefaultFlowWithDates();
  const { dayFor } = useMagicNumberConfig();

  const today = currentDate();
  const date = previousBusinessDay(today);
  const year = date.getFullYear();
  const month0 = date.getMonth();
  // conteúdo do mês seguinte (P01) e do outro (P02)
  const next = new Date(year, month0 + 1, 1);
  const after = new Date(year, month0 + 2, 1);
  const p01Month = monthKey(next.getFullYear(), next.getMonth());
  const p02Month = monthKey(after.getFullYear(), after.getMonth());

  const recess = FLUXO_CONFIG.semCobrancaAposMagicDeDezembro && month0 === 11 && date.getDate() > dayFor(year, 12);
  const backOn = nextBusinessDay(new Date(year + 1, 0, 1));

  const data = useQuery({
    queryKey: ["fluxo_planning", p01Month],
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const [clients, sent, profiles] = await Promise.all([
        sb.from("clients").select("id, name, logo_url, paused_from, resumed_from, ended_at").eq("is_active", true).eq("is_freelancer_sentinel", false).eq("participates_magic", true).order("name"),
        // a tarefa de revisão do planejamento nasce quando ele é enviado
        sb.from("pm_tasks").select("client_id, content_month").eq("post_type", "planejamento").is("parent_task_id", null).is("deleted_at", null).in("content_month", [p01Month, p02Month]),
        sb.from("profiles").select("user_id, full_name"),
      ]);
      const error = clients.error ?? sent.error ?? profiles.error;
      if (error) throw error;
      return {
        clients: clients.data as Client[],
        sent: new Set((sent.data as { client_id: string; content_month: string }[]).map((t) => `${t.client_id}|${t.content_month.slice(0, 10)}`)),
        names: new Map((profiles.data as { user_id: string; full_name: string }[]).map((p) => [p.user_id, p.full_name])),
      };
    },
  });

  const working = useMemo(
    () =>
      (data.data?.clients ?? [])
        .filter((c) => !(c.ended_at && c.ended_at <= p01Month) && !(c.paused_from && c.paused_from <= p01Month && !(c.resumed_from && c.resumed_from <= p01Month)))
        .map((c) => ({ id: c.id, name: c.name, logo: c.logo_url, owner: getFixedAssignee(stageAssignees, "planejamento", c.id) ?? null })),
    [data.data, stageAssignees, p01Month],
  );

  const people = useMemo<PersonPlanning[]>(() => {
    if (!data.data) return [];
    const { sent, names } = data.data;
    const byPerson = new Map<string, typeof working>();
    for (const client of working) {
      if (client.owner) byPerson.set(client.owner, [...(byPerson.get(client.owner) ?? []), client]);
    }
    return [...byPerson].map(([userId, mine]) => {
      const p01 = mine.filter((c) => sent.has(`${c.id}|${p01Month}`)).length;
      const p02 = mine.filter((c) => sent.has(`${c.id}|${p02Month}`)).length;
      const status = planningStatus({ today, clients: mine.length, p01, p02 });
      const pending = status.advanced && status.alerts[0]?.rule !== "A3" ? p02Month : p01Month;
      return { ...status, userId, name: names.get(userId) ?? "Sem nome", clients: mine.length, p01, p02, missing: mine.filter((c) => !sent.has(`${c.id}|${pending}`)).map((c) => c.name) };
    });
    // `today` muda a cada renderização; o dia útil em `date` é o que importa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.data, working, p01Month, p02Month, date.getTime()]);

  const seesAll = !!viewerId && [...FLUXO_CONFIG.gestao, ...FLUXO_CONFIG.lideresSocial].includes(viewerId);
  return {
    loading: data.isLoading,
    recess,
    backOn,
    clients: working,
    mine: people.find((p) => p.userId === viewerId) ?? null,
    team: seesAll ? people : [],
  };
}
