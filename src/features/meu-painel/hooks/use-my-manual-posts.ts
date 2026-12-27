import { useQuery } from "@tanstack/react-query";
import { addDays, format } from "date-fns";

import { supabase } from "@/integrations/supabase/client";
import { useViewedUser } from "@/features/meu-painel/view-as";
import { useMyProfile } from "@/hooks/use-my-profile";
import { DEFAULT_STAGE_ROLES } from "@/lib/role-stage-mapping";
import { lateDays } from "@/features/calendario/lib/manual-post";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas fora dos tipos gerados
const sb = supabase as any;

// Cargo de quem agenda/posta (a etapa "Agendamento" do fluxo): é ele que precisa lembrar de postar à mão.
const POSTER_ROLE = DEFAULT_STAGE_ROLES.agendamento ?? "Social Media";
// Passado esse prazo sem ninguém marcar, deixa de pedir (o Cronograma segue mostrando o atraso).
const LOOKBACK_DAYS = 30;

export interface MyManualPost {
  id: string;
  taskId: string;
  clientId: string;
  clientName: string;
  clientLogoUrl: string | null;
  title: string | null;
  publishDate: string;
  publishTime: string | null;
  /** 0 = é hoje; ≥ 1 = dias de atraso. */
  daysLate: number;
  caption: string | null;
  videoUrl: string | null;
  thumbUrl: string | null;
  /** Primeiro nome de quem a pessoa está cobrindo neste cliente (substituição temporária), se for o caso. */
  coveringFor: string | null;
}

/**
 * Posts de "postagem manual" (Reels Teste) que vencem hoje ou já passaram do dia sem serem marcados como
 * postados, dos clientes dos squads em que a pessoa é Social Media, mais os que ela cobre numa substituição temporária
 * (e menos os em que está ausente). Alimenta o lembrete em Minhas tarefas.
 */
export function useMyManualPosts() {
  const { userId, viewing } = useViewedUser();
  const profileQ = useMyProfile();
  const isPoster = (viewing?.cargos ?? profileQ.data?.role_titles ?? []).includes(POSTER_ROLE);
  const todayKey = format(new Date(), "yyyy-MM-dd");

  return useQuery({
    enabled: !!userId && !profileQ.isLoading,
    queryKey: ["my_manual_posts", userId, todayKey, isPoster],
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: async (): Promise<MyManualPost[]> => {
      // substituições que valem hoje: as que eu cubro entram, os clientes em que estou ausente saem
      const { data: subs, error: subErr } = await sb
        .from("assignee_substitutions")
        .select("client_id, absent_user_id, substitute_user_id")
        .lte("start_date", todayKey)
        .gte("end_date", todayKey)
        .or(`absent_user_id.eq.${userId!},substitute_user_id.eq.${userId!}`);
      if (subErr) throw subErr;
      type Sub = { client_id: string; absent_user_id: string; substitute_user_id: string };
      const covering = new Map<string, string>(); // client → quem estou cobrindo
      const away = new Set<string>();
      for (const s of (subs ?? []) as Sub[]) {
        if (s.substitute_user_id === userId!) covering.set(s.client_id, s.absent_user_id);
        else away.add(s.client_id);
      }

      let squadClients: string[] = [];
      if (isPoster) {
        const { data: mySquads, error: sqErr } = await sb.from("squad_members").select("squad_id").eq("user_id", userId!);
        if (sqErr) throw sqErr;
        const squadIds = [...new Set(((mySquads ?? []) as { squad_id: string }[]).map((s) => s.squad_id))];
        if (squadIds.length > 0) {
          const { data: links, error: linkErr } = await sb.from("client_squads").select("client_id").in("squad_id", squadIds);
          if (linkErr) throw linkErr;
          squadClients = ((links ?? []) as { client_id: string }[]).map((l) => l.client_id);
        }
      }
      const clientIds = [...new Set([...squadClients, ...covering.keys()])].filter((id) => !away.has(id) || covering.has(id));
      if (clientIds.length === 0) return [];

      const coveredIds = [...new Set(covering.values())];
      const { data: coveredPeople } = coveredIds.length
        ? await sb.from("team_members").select("user_id, display_name").in("user_id", coveredIds)
        : { data: [] };
      const nameById = new Map<string, string>(((coveredPeople ?? []) as { user_id: string; display_name: string }[]).map((p) => [p.user_id, p.display_name]));

      const { data: calendars, error: calErr } = await sb.from("publication_calendars").select("id, client_id").in("client_id", clientIds);
      if (calErr) throw calErr;
      const clientByCalendar = new Map<string, string>(((calendars ?? []) as { id: string; client_id: string }[]).map((c) => [c.id, c.client_id]));
      if (clientByCalendar.size === 0) return [];

      const { data: pubs, error: pubErr } = await sb
        .from("calendar_publications")
        .select("id, task_id, calendar_id, publish_date, publish_time, instagram_status, caption, cover_attachment_id")
        .in("calendar_id", [...clientByCalendar.keys()])
        .eq("manual_post", true)
        .eq("instagram_scheduled", false)
        .is("deleted_at", null)
        .lte("publish_date", todayKey)
        .gte("publish_date", format(addDays(new Date(), -LOOKBACK_DAYS), "yyyy-MM-dd"))
        .order("publish_date", { ascending: true })
        .order("publish_time", { ascending: true, nullsFirst: false });
      if (pubErr) throw pubErr;
      const rows = ((pubs ?? []) as { id: string; task_id: string; calendar_id: string; publish_date: string; publish_time: string | null; instagram_status: string | null; caption: string | null; cover_attachment_id: string | null }[])
        .filter((p) => p.instagram_status !== "published");
      if (rows.length === 0) return [];

      const [{ data: clients }, { data: tasks }, { data: atts }] = await Promise.all([
        sb.from("clients").select("id, name, logo_url").in("id", clientIds),
        sb.from("pm_tasks").select("id, title").in("id", rows.map((r) => r.task_id)),
        sb.from("pm_attachments").select("id, task_id, public_url, thumbnail_url, file_type").in("task_id", rows.map((r) => r.task_id)).eq("category", "final").order("order_index", { ascending: true }),
      ]);
      type Att = { id: string; task_id: string; public_url: string | null; thumbnail_url: string | null; file_type: string | null };
      const attsByTask = new Map<string, Att[]>();
      for (const a of (atts ?? []) as Att[]) attsByTask.set(a.task_id, [...(attsByTask.get(a.task_id) ?? []), a]);
      const clientById = new Map<string, { name: string; logo_url: string | null }>(((clients ?? []) as { id: string; name: string; logo_url: string | null }[]).map((c) => [c.id, c]));
      const titleByTask = new Map<string, string | null>(((tasks ?? []) as { id: string; title: string | null }[]).map((t) => [t.id, t.title]));

      return rows.flatMap((r) => {
        const clientId = clientByCalendar.get(r.calendar_id);
        const client = clientId ? clientById.get(clientId) : undefined;
        if (!clientId || !client) return [];
        const list = attsByTask.get(r.task_id) ?? [];
        const cover = list.find((a) => a.id === r.cover_attachment_id) ?? list.find((a) => !a.file_type?.startsWith("video/"));
        return [{
          id: r.id,
          taskId: r.task_id,
          clientId,
          clientName: client.name,
          clientLogoUrl: client.logo_url,
          title: titleByTask.get(r.task_id) ?? null,
          publishDate: r.publish_date,
          publishTime: r.publish_time,
          daysLate: r.publish_date < todayKey ? lateDays(r.publish_date, todayKey) : 0,
          caption: r.caption,
          videoUrl: list.find((a) => a.file_type?.startsWith("video/"))?.public_url ?? null,
          thumbUrl: cover?.thumbnail_url ?? cover?.public_url ?? null,
          coveringFor: covering.has(clientId) ? (nameById.get(covering.get(clientId)!) ?? "colega").split(" ")[0] : null,
        }];
      });
    },
  });
}
