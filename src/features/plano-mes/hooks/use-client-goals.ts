import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { buildClientGoalRows, type ClientInfo } from "../lib/client-goals";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas fora dos tipos gerados
const sb = supabase as any;

/** Plano e números do mês de cada cliente da lista, numa consulta só por tabela. */
export function useClientGoals(clients: ClientInfo[], todayKey: string) {
  const ids = clients.map((c) => c.id).sort();
  const monthStart = `${todayKey.slice(0, 7)}-01`;

  const query = useQuery({
    enabled: ids.length > 0,
    queryKey: ["client_goals", monthStart, ids],
    staleTime: 60 * 1000,
    queryFn: async () => {
      const [plans, snapshots, media] = await Promise.all([
        sb.from("client_month_plans").select("client_id, month, targets").in("client_id", ids).gte("month", monthStart),
        sb.from("instagram_metric_snapshots")
          .select("client_id, snapshot_date, followers_count, reach, views, profile_views, profile_link_taps, follower_delta, accounts_engaged, total_interactions")
          .in("client_id", ids).gte("snapshot_date", monthStart).order("snapshot_date", { ascending: true }),
        sb.from("instagram_media_insights")
          .select("client_id, ig_media_id, content_type, posted_at, reach, likes, comments, saves, shares, total_interactions")
          .in("client_id", ids).gte("posted_at", monthStart),
      ]);
      for (const result of [plans, snapshots, media]) if (result.error) throw result.error;
      return { plans: plans.data ?? [], snapshots: snapshots.data ?? [], media: media.data ?? [] };
    },
  });

  return {
    rows: query.data ? buildClientGoalRows(clients, query.data.plans, query.data.snapshots, query.data.media, todayKey) : [],
    isLoading: ids.length > 0 && query.isLoading,
    isError: query.isError,
  };
}
