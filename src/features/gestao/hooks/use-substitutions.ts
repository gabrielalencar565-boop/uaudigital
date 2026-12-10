import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabela ainda fora dos tipos gerados
const sb = supabase as any;

export interface Substitution {
  id: string;
  client_id: string;
  absent_user_id: string;
  substitute_user_id: string;
  start_date: string;
  end_date: string;
}

const KEY = ["assignee_substitutions"];

/** Substituições temporárias da agência (férias, ausências). O banco aplica a troca nas tarefas sozinho. */
export function useSubstitutions() {
  return useQuery({
    queryKey: KEY,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<Substitution[]> => {
      const { data, error } = await sb
        .from("assignee_substitutions")
        .select("id, client_id, absent_user_id, substitute_user_id, start_date, end_date")
        .order("start_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Substitution[];
    },
  });
}

export function useCreateSubstitution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Omit<Substitution, "id">) => {
      const { error } = await sb.from("assignee_substitutions").insert(s);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["my_manual_posts"] });
    },
  });
}

export function useDeleteSubstitution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb.from("assignee_substitutions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["my_manual_posts"] });
    },
  });
}
