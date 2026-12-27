import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useRole } from "@/hooks/use-role";
import { getFixedAssignee, useDefaultFlowWithDates } from "@/features/gestao/components/PmStageFlowConfig";
import { useClientGoals } from "@/features/plano-mes/hooks/use-client-goals";
import { buildGoalAlerts, type ClientInfo } from "@/features/plano-mes/lib/client-goals";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas fora dos tipos gerados
const sb = supabase as any;

/** Metas que faltam nos clientes em que a pessoa é a responsável pelo planejamento (admin sem cliente próprio vê todos). */
export function useMyGoalAlerts() {
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const { stageAssignees } = useDefaultFlowWithDates();
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

  const clientsQ = useQuery({
    queryKey: ["client_goals_ticker_clients"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ClientInfo[]> => {
      const { data, error } = await sb.from("clients").select("id, name, logo_url").eq("is_active", true).eq("is_freelancer_sentinel", false);
      if (error) throw error;
      return data ?? [];
    },
  });

  const clients = useMemo(() => {
    const all = clientsQ.data ?? [];
    const mine = all.filter((c) => getFixedAssignee(stageAssignees, "planejamento", c.id) === user?.id);
    return mine.length === 0 && isAdmin ? all : mine;
  }, [clientsQ.data, stageAssignees, user?.id, isAdmin]);

  const goals = useClientGoals(clients, todayKey);
  return { rows: goals.rows, alerts: buildGoalAlerts(goals.rows), todayKey };
}
