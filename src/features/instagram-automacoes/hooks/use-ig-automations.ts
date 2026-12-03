import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NEW_AUTOMATION_DEFAULTS, type IgAutomation, type IgLogEntry } from "../lib/types";
import type { IgTemplatePatch } from "../lib/templates";

// As tabelas ig_* ainda não estão nos tipos gerados do Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;
const fail = (e: Error) => toast.error(e.message || "Não foi possível salvar.");

export function useIgAutomations() {
  return useQuery({
    queryKey: ["ig_automations"],
    queryFn: async (): Promise<IgAutomation[]> => {
      const { data, error } = await sb.from("ig_automations").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as IgAutomation[];
    },
    staleTime: 15_000,
  });
}

export function useCreateIgAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ clientId, preset }: { clientId: string; preset?: IgTemplatePatch }): Promise<IgAutomation> => {
      const { data, error } = await sb.from("ig_automations").insert({ client_id: clientId, ...NEW_AUTOMATION_DEFAULTS, ...(preset ?? {}) }).select("*").single();
      if (error) throw error;
      return data as IgAutomation;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ig_automations"] }),
    onError: fail,
  });
}

export function useUpdateIgAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<IgAutomation> }) => {
      const { error } = await sb.from("ig_automations").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ig_automations"] }),
    onError: fail,
  });
}

export function useDeleteIgAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb.from("ig_automations").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ig_automations"] }),
    onError: fail,
  });
}

export function useIgLog(automationId: string) {
  return useQuery({
    queryKey: ["ig_message_log", automationId],
    queryFn: async (): Promise<IgLogEntry[]> => {
      const { data, error } = await sb
        .from("ig_message_log")
        .select("id, automation_id, ig_user_id, ig_username, comment_text, status, error, created_at")
        .eq("automation_id", automationId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as IgLogEntry[];
    },
    staleTime: 15_000,
  });
}

export interface IgStats { executions: number; links: number; today: number }
export type IgStatsMap = Record<string, IgStats>;

/** Resumo dos últimos 7 dias por automação, calculado do histórico (ig_message_log). */
export function useIgStats() {
  return useQuery({
    queryKey: ["ig_message_log", "stats7d"],
    queryFn: async (): Promise<IgStatsMap> => {
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const { data, error } = await sb
        .from("ig_message_log")
        .select("automation_id, status, created_at")
        .gte("created_at", since)
        .limit(5000);
      if (error) throw error;
      const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
      const map: IgStatsMap = {};
      for (const r of (data ?? []) as { automation_id: string; status: string; created_at: string }[]) {
        const s = (map[r.automation_id] ??= { executions: 0, links: 0, today: 0 });
        s.executions += 1;
        if (r.status === "link_sent") s.links += 1;
        if (new Date(r.created_at) >= startToday) s.today += 1;
      }
      return map;
    },
    staleTime: 30_000,
  });
}

export interface IgFunnel {
  comments: number;   // comentários que dispararam a automação
  replies: number;    // respostas públicas (todo comentário tratado sem falha)
  dm: number;         // directs enviados
  clicked: number;    // tocaram no botão
  following: number;  // passaram na checagem de seguidor (receberam o link)
  notFollowing: number; // ainda não seguem
  links: number;      // links enviados
}

/** Funil de uma automação, calculado do histórico (cada linha guarda o último estágio alcançado). */
export function useIgFunnel(automationId: string) {
  return useQuery({
    queryKey: ["ig_message_log", "funnel", automationId],
    queryFn: async (): Promise<IgFunnel> => {
      const { data, error } = await sb.from("ig_message_log").select("status").eq("automation_id", automationId).limit(5000);
      if (error) throw error;
      const c: Record<string, number> = {};
      for (const r of (data ?? []) as { status: string }[]) c[r.status] = (c[r.status] ?? 0) + 1;
      const n = (k: string) => c[k] ?? 0;
      const total = Object.values(c).reduce((a, b) => a + b, 0);
      const clicked = n("button_clicked") + n("not_following") + n("link_sent");
      return {
        comments: total,
        replies: total - n("failed"),
        dm: n("dm_sent") + clicked,
        clicked,
        following: n("link_sent"),
        notFollowing: n("not_following"),
        links: n("link_sent"),
      };
    },
    staleTime: 30_000,
  });
}

export interface IgPost {
  id: string;
  type: string;
  caption: string;
  permalink: string | null;
  thumb: string | null;
  timestamp: string | null;
}

/** Últimos posts do Instagram do cliente (lidos ao vivo pela edge function instagram-recent-media). */
export function useIgRecentPosts(clientId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["ig_recent_posts", clientId],
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<IgPost[]> => {
      const { data, error } = await supabase.functions.invoke("instagram-recent-media", { body: { client_id: clientId } });
      if (error) {
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === "function") {
          try { const b = await ctx.json(); if (b?.error) throw new Error(b.error); } catch (e) { if (e instanceof Error && e.message) throw e; }
        }
        throw error;
      }
      if (data?.error) throw new Error(data.error);
      return data.posts ?? [];
    },
  });
}
