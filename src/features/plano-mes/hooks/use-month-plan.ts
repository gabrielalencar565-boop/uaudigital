import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { MonthPlan } from "../lib/month-plan";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;
const COLUMNS = "client_id, month, objective_type, objective, deliveries, targets, baseline, kpi_main, kpi_support, kpi_client, released_at";

const key = (clientId: string | null, month: string | null) => ["client_month_plan", clientId, month];

export function useMonthPlan(clientId: string | null, month: string | null) {
  return useQuery({
    enabled: !!clientId && !!month,
    queryKey: key(clientId, month),
    queryFn: async (): Promise<MonthPlan | null> => {
      const { data, error } = await sb.from("client_month_plans").select(COLUMNS).eq("client_id", clientId).eq("month", month).maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
}

export function useSaveMonthPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Partial<MonthPlan> & { client_id: string; month: string }) => {
      const { error } = await sb.from("client_month_plans").upsert(values, { onConflict: "client_id,month" });
      if (error) throw error;
    },
    onSuccess: (_data, values) => qc.invalidateQueries({ queryKey: key(values.client_id, values.month) }),
  });
}
