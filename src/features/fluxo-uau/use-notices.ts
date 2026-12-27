import { useQuery } from "@tanstack/react-query";
import { useViewedUser } from "@/features/meu-painel/view-as";
import { addDays, format, subDays } from "date-fns";

import { useInstagramConnections } from "@/features/calendario/hooks/use-instagram";
import { useMagicNumberConfig, useTeamMembers } from "@/features/data/queries";
import { getCycleMonthYear } from "@/features/magic2/Magic2Panel";
import { useMagic2Dashboard } from "@/features/magic2/hooks/use-magic2-dashboard";
import { supabase } from "@/integrations/supabase/client";

import { previousBusinessDay } from "./calendar";
import { FLUXO_CONFIG } from "./config";
import { byUrgency, deadlineNotices, figure, holidayNotice, publicationNotices, taskNotices, type Notice, type NoticeLevel, type OpenTask, type Publication, type Sector } from "./notices";
import type { AlertLevel } from "./planning";
import { currentDate, usePlanningAlerts, type PersonPlanning } from "./use-planning-alerts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- colunas fora dos tipos gerados
const sb = supabase as any;

const LEVEL: Record<AlertLevel, NoticeLevel> = { critico: "grave", atrasado: "atrasado", atencao: "atencao" };

function sectorsOf(roles: string[]): Sector[] {
  const all = roles.join(" ");
  const out: Sector[] = [];
  if (/design|arte/i.test(all)) out.push("design");
  if (/v[ií]deo/i.test(all)) out.push("video");
  if (/social|conte[uú]do/i.test(all)) out.push("social");
  return out;
}

const planningDetails = (p: PersonPlanning) => [...p.alerts.map((a) => a.message), ...(p.missing.length ? [`Faltam: ${p.missing.join(", ")}`] : [])];

/** Avisos da pessoa logada, do setor dela e, para a gestão, da agência. */
export function useNotices() {
  const { userId: viewerId } = useViewedUser();
  const { data: team } = useTeamMembers();
  const planning = usePlanningAlerts();
  const { dayFor } = useMagicNumberConfig();

  const today = currentDate();
  const date = previousBusinessDay(today);
  const cycle = getCycleMonthYear(today, dayFor);
  const { dashboard } = useMagic2Dashboard(cycle.year, cycle.month);
  const day = format(today, "yyyy-MM-dd");
  const isManager = !!viewerId && FLUXO_CONFIG.gestao.includes(viewerId);
  const isLead = !!viewerId && FLUXO_CONFIG.lideresSocial.includes(viewerId);

  // a tabela de conexões não é lida direto: vem pela mesma função que o calendário usa
  const { data: instagram = [] } = useInstagramConnections();

  const data = useQuery({
    queryKey: ["fluxo_notices", day, isManager],
    enabled: !!viewerId,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const [pubs, tasks, contracts] = await Promise.all([
        sb.from("calendar_publications").select("publish_date, status, instagram_status, title, client_feedback, calendar:publication_calendars!inner(client_id)").is("deleted_at", null).gte("publish_date", format(subDays(today, 30), "yyyy-MM-dd")).lte("publish_date", format(addDays(today, 30), "yyyy-MM-dd")),
        sb.from("pm_tasks").select("stage_current, due_date, assignee_id").is("deleted_at", null).eq("status_global", "backlog"),
        isManager ? sb.from("contract_signatures").select("onboarding_id").eq("sandbox", false).is("signed_path", null) : { data: [] },
      ]);
      const error = pubs.error ?? tasks.error;
      if (error) throw error;
      type Row = Omit<Publication, "client_id"> & { calendar: { client_id: string } };
      return {
        publications: (pubs.data as Row[]).map(({ calendar, ...p }) => ({ ...p, client_id: calendar.client_id })),
        tasks: tasks.data as OpenTask[],
        // tabela restrita: sem permissão, o aviso simplesmente não aparece
        contracts: (contracts.data ?? []).length as number,
      };
    },
  });

  const member = team?.find((m) => m.user_id === viewerId);
  const sectors = sectorsOf(member?.role_titles?.length ? member.role_titles : member?.role_title ? [member.role_title] : []);
  const sees = (sector: Sector) => isManager || sector === "geral" || sectors.includes(sector);

  const list: Notice[] = [];
  if (viewerId && data.data && !planning.loading) {
    const { publications, tasks, contracts } = data.data;
    const sameMonth = cycle.year === date.getFullYear() && cycle.month === date.getMonth() + 1;
    if (!planning.recess && sameMonth && dashboard.totalClients > 0) {
      const notices = deadlineNotices({ today, magicDay: dayFor(cycle.year, cycle.month), overallPct: dashboard.overallPct, stages: dashboard.byStage });
      list.push(...notices.filter((n) => sees(n.sector)));
    }

    if (!planning.recess) {
      const mine = planning.mine;
      if (mine?.alerts[0]) {
        list.push({ id: "planejamento", sector: "social", icon: "planejamento", level: LEVEL[mine.alerts[0].level], title: "Planejamento", message: mine.alerts[0].message, details: planningDetails(mine).slice(1), to: "/pauta" });
      }
      const late = planning.team.filter((p) => p.userId !== viewerId && p.alerts.length);
      if (late.length) {
        const worst = byUrgency(late.map((p) => ({ level: LEVEL[p.alerts[0]!.level] }) as Notice))[0]!.level;
        list.push({ id: "planejamento-equipe", sector: isManager ? "gestao" : "social", icon: "planejamento", level: worst, title: "Planejamento da equipe", figure: figure(late.length, "social media com planejamento pendente", "social medias com planejamento pendente"), message: `${late.length} ${late.length === 1 ? "social media com planejamento pendente" : "social medias com planejamento pendente"}.`, details: late.map((p) => `${p.name}: ${p.alerts[0]!.message}`) });
      }
    }

    const names = new Map(planning.clients.map((c) => [c.id, c.name]));
    if (sees("social")) {
      const own = isManager || isLead ? names : new Map(planning.clients.filter((c) => c.owner === viewerId).map((c) => [c.id, c.name]));
      list.push(...publicationNotices(today, publications, own));
    }

    list.push(...taskNotices(today, tasks, viewerId, sectors[0] ?? "gestao"));

    if (isManager) {
      const add = (notice: Omit<Notice, "sector">) => list.push({ ...notice, sector: "gestao" });
      const orphans = planning.clients.filter((c) => !c.owner).map((c) => c.name);
      if (orphans.length) add({ id: "sem-dono", icon: "pessoa", level: "atencao", title: "Cliente sem responsável", figure: figure(orphans.length, "cliente sem responsável pelo planejamento", "clientes sem responsável pelo planejamento"), who: orphans, message: `${orphans.length} ${orphans.length === 1 ? "cliente sem responsável" : "clientes sem responsável"} pelo planejamento.`, details: orphans });
      const offline = instagram.filter((c) => c.status !== "active" && names.has(c.client_id)).map((c) => names.get(c.client_id)!);
      if (offline.length) add({ id: "instagram", icon: "instagram", level: "atrasado", title: "Instagram desconectado", figure: figure(offline.length, "cliente com Instagram desconectado", "clientes com Instagram desconectado"), who: offline, message: `${offline.length} ${offline.length === 1 ? "cliente sem atualizar" : "clientes sem atualizar"} métricas e publicações.`, details: offline });
      const stuck = tasks.filter((t) => t.stage_current === "revisao" && t.due_date && t.due_date.slice(0, 10) < day).length;
      if (stuck) add({ id: "revisao", icon: "aprovacao", level: "atencao", title: "Revisão parada", figure: figure(stuck, "revisão passou do prazo", "revisões passaram do prazo"), message: `${stuck} ${stuck === 1 ? "revisão passou" : "revisões passaram"} do prazo.`, to: "/pauta" });
      if (contracts) add({ id: "contrato", icon: "contrato", level: "atencao", title: "Contrato sem assinatura", figure: figure(contracts, "contrato aguardando assinatura", "contratos aguardando assinatura"), message: `${contracts} aguardando assinatura.`, to: "/onboarding-clientes" });
    }

    list.push(...holidayNotice(today));
  }

  const logos = new Map(planning.clients.map((c) => [c.name, c.logo]));

  return { loading: data.isLoading || planning.loading, notices: byUrgency(list), logos, recess: planning.recess, backOn: planning.backOn };
}
