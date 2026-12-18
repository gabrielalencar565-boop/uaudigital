import { FluxoSection } from "./components/FluxoSection";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CapturasPanel, usePendingCaptureCount } from "@/features/agenda/components/CapturasPanel";
import { tabPath } from "@/lib/app-routes";
import { PM_STAGES } from "./pm-constants";
import { useIsMobile } from "@/hooks/use-mobile";
import { Clock, Plus, Search, LayoutGrid, CalendarDays, FolderOpen, Settings2, CheckCircle2, FileSpreadsheet, Trash2, FileText, Users, ChevronLeft, ChevronRight, ChevronDown, CalendarRange, Cake, Star, Calendar, TriangleAlert, PanelRightOpen, ArrowLeft, Flag, MoreHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { addDays, addMonths, differenceInCalendarDays, subMonths, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";


import { useSession } from "@/hooks/use-session";
import { useRole } from "@/hooks/use-role";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { openTaskInCalendario } from "@/features/calendario/open-in-calendario";
import { getPendingCalendarioFocus, subscribePendingCalendarioFocus, type CalendarioFocusRequest } from "@/lib/pending-calendario-focus-store";
import { usePmTasks, usePmAllChildTasks, useUpdatePmTask, useDeletePmTask } from "./hooks/use-pm-data";
import { DeleteTrashNote } from "./components/DeleteTrashNote";
import { useDeleteTask, useTasks, useTeamMembers, useMagicNumberConfig } from "@/features/data/queries";
import { useTaskAssigneesByMonth } from "@/features/data/task-assignees-queries";
import { PmClientView } from "./components/PmClientView";
import { PmTeamWeekView } from "./components/PmTeamWeekView";
import { CalendarioPublicacaoPanel } from "@/features/calendario/components/CalendarioPublicacaoPanel";
import { PmTaskDetailDialog } from "./components/PmTaskDetailDialog";
import { PmCreateTaskDialog } from "./components/PmCreateTaskDialog";
import { useStageFlows } from "./components/PmStageFlowConfig";
import { FlowStudio } from "./components/FlowStudio";
import { CascadeStudio } from "./components/CascadeStudio";
import { PmAssigneeFlowConfig } from "./components/PmAssigneeFlowConfig";
import type { StageAssignees } from "./components/PmStageFlowConfig";
import { PmPautaView } from "./components/PmPautaView";
import { extraDisplayStage } from "./lib/extra-rules";
import { getStageBadgeFor, stripPeriodicTime, getPeriodicTime, getPeriodicStageFallbackLabel, STAGE_BADGE_BG } from "./lib/stage-badge";
import { AgendaTimeline } from "./components/AgendaTimeline";
import { AgendaDayByPerson } from "./components/AgendaDayByPerson";
import { stageLabel, stageAbbr, getStageCircleColor, tagColor, tagDisplay, isHexColor, TAG_COLORS } from "./pm-constants";
import { cn } from "@/lib/utils";
import type { PmTask } from "./pm-types";
import { toast } from "sonner";
import { AgendaQuickCreateDialog } from "./components/AgendaQuickCreateDialog";
import { usePeriodicStages, isPeriodicStageKey } from "./hooks/use-periodic-stages";
import { useAgendaSpecialDates } from "@/features/agenda/hooks/use-agenda-dates";
import { getIconById } from "@/features/agenda/components/IconPicker";
import { AgendaReportsPanel } from "@/features/agenda/components/AgendaReportsPanel";
import { TaskTrashPanel } from "@/features/agenda/components/TaskTrashPanel";
import { MultiFilter } from "./components/MultiFilter";
import { myClientIds } from "./lib/my-clients";
import { useSquads, useSquadMembers, useClientSquads } from "@/features/projetos/hooks/use-squads";
import { useAvatarDirectory } from "@/hooks/use-avatar-directory";

const VIEW_TITLES: Record<string, string> = {
  agenda: "Agenda de tarefas",
  clientes: "Tarefas por cliente",
  equipe: "Pauta",
  pauta: "Montagem de pauta",
  cronograma: "Cronograma",
  fluxo: "Configuração de fluxos",
  responsaveis: "Responsáveis por etapa"
};

export function GestaoPanel({
  forcedView,
  initialTaskId,
  onTaskOpen,
  onTaskDialogClose,
}: {
  forcedView?: string;
  // Id de tarefa vindo da URL (ex.: /tarefas/:taskId) — abre o diálogo já na
  // primeira renderização, inclusive em link direto/F5.
  initialTaskId?: string;
  onTaskOpen?: (taskId: string) => void;
  onTaskDialogClose?: () => void;
} = {}) {
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const { label: magicLabel } = useMagicNumberConfig();

  const [view, setView] = useState<"agenda" | "clientes" | "equipe" | "calendario" | "pauta" | "cronograma" | "fluxo" | "responsaveis">(
    forcedView as any ?? "agenda"
  );
  const effectiveView = forcedView ? (forcedView as any) : view;
  const navigate = useNavigate();
  // Agenda has a second sub-tab: the recording requests that clients send through the public link (?secao=capturas)
  const [searchParams, setSearchParams] = useSearchParams();
  const capturasMode = effectiveView === "agenda" && searchParams.get("secao") === "capturas";
  const pendingCaptures = usePendingCaptureCount();
  const setAgendaSection = (next: string) => {
    const copy = new URLSearchParams(searchParams);
    if (next === "capturas") copy.set("secao", "capturas");
    else copy.delete("secao");
    setSearchParams(copy, { replace: true });
  };
  const hideViewTabs = !!forcedView;
  const [search, setSearch] = useState("");
  // Vazio = todos
  const [filterClients, setFilterClients] = useState<string[]>([]);
  const [filterAssignees, setFilterAssignees] = useState<string[]>([]);
  const [filterStage, setFilterStage] = useState("__all__");
  const { data: periodicStages = [] } = usePeriodicStages();

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(initialTaskId ?? null);
  // Mantém em sincronia quando o id vem de fora (URL) — link direto, F5, voltar do navegador.
  useEffect(() => {
    setSelectedTaskId(initialTaskId ?? null);
  }, [initialTaskId]);
  const openTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    onTaskOpen?.(taskId);
  };
  const closeTask = () => {
    setSelectedTaskId(null);
    onTaskDialogClose?.();
  };
  const [calendarFocusRequest, setCalendarFocusRequest] = useState<CalendarioFocusRequest | null>(() => getPendingCalendarioFocus());
  useEffect(() => subscribePendingCalendarioFocus((v) => { if (v) setCalendarFocusRequest(v); }), []);
  const openTaskInCalendarioAndClose = (taskId: string) => {
    setSelectedTaskId(null);
    openTaskInCalendario(taskId);
  };
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaultStatus, setCreateDefaultStatus] = useState<string | undefined>();
  const [createDefaultAssignee, setCreateDefaultAssignee] = useState<string | undefined>();
  const [createForcedDueDate, setCreateForcedDueDate] = useState<string | undefined>();
  const patchTaskDueDate = useUpdatePmTask();

  // Agenda calendar state
  const [agendaCursor, setAgendaCursor] = useState(() => startOfMonth(new Date()));
  // Canto direito do cabeçalho da Agenda: os alertas e o menu "⋯" são desenhados ali pela própria agenda
  const [agendaActionsEl, setAgendaActionsEl] = useState<HTMLDivElement | null>(null);

  // Data
  // Cronograma (Instagram calendar), Fluxos and Responsáveis don't read `allTasks`/
  // `childTasksMap` at all — before this, every view fetched the full company-wide task list
  // (and the ~9k-row all-subtasks scan below) unconditionally, even for the one view that
  // never used it, making it needlessly heavy to open. See usePmAllChildTasks() for the
  // measured cost.
  const needsFullTaskData = !["calendario", "fluxo", "responsaveis"].includes(effectiveView);
  const tasksQ = usePmTasks(needsFullTaskData);
  const allTasks = tasksQ.data ?? [];
  const tasks = useMemo(() => allTasks.filter((t) => !(t as any).is_draft), [allTasks]);

  // Load stage assignees to expand filter by fixed assignee
  const flowsQ = useStageFlows();
  const stageAssignees = useMemo(() => {
    const flows = flowsQ.data ?? [];
    const defaultFlow = flows.find((f) => f.is_default) ?? flows[0];
    return (defaultFlow?.stage_assignees ?? {}) as StageAssignees;
  }, [flowsQ.data]);

  // Get client IDs where one of the filtered assignees is the fixed PLANEJAMENTO assignee only.
  // Used to also surface planejamento tasks that haven't been explicitly assigned yet.
  const fixedAssigneeClientIds = useMemo(() => {
    if (filterAssignees.length === 0) return new Set<string>();
    const clientIds = new Set<string>();
    const planejamentoMap = stageAssignees["planejamento"];
    if (planejamentoMap) {
      for (const [clientId, userId] of Object.entries(planejamentoMap)) {
        if (filterAssignees.includes(userId as string)) clientIds.add(clientId);
      }
    }
    return clientIds;
  }, [filterAssignees, stageAssignees]);

  const allChildTasksQ = usePmAllChildTasks(needsFullTaskData);
  const childTasksMap = useMemo(() => {
    const map: Record<string, PmTask[]> = {};
    (allChildTasksQ.data ?? []).forEach((t) => {
      const pid = t.parent_task_id!;
      if (!map[pid]) map[pid] = [];
      map[pid].push(t);
    });
    return map;
  }, [allChildTasksQ.data]);

  // Tasks opened by id from outside the loaded root-task list (e.g. a child
  // task reached from the Calendário de Publicação's "Abrir tarefa original")
  // aren't in `allTasks`, which only holds root tasks — fetch it directly.
  const missingTaskId = selectedTaskId && !allTasks.find((t) => t.id === selectedTaskId) ? selectedTaskId : null;
  const fallbackTaskQ = useQuery({
    queryKey: ["pm_task_by_id", missingTaskId],
    enabled: !!missingTaskId,
    queryFn: async () => {
      const { data, error } = await supabase.from("pm_tasks").select("*").eq("id", missingTaskId!).single();
      if (error) throw error;
      return data as unknown as PmTask;
    },
  });

  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null;
    return allTasks.find((t) => t.id === selectedTaskId) ?? fallbackTaskQ.data ?? null;
  }, [selectedTaskId, allTasks, fallbackTaskQ.data]);

  // Clients
  const clientsQ = useQuery({
    // Chave própria dentro de "clients_all": outras telas guardam essa lista sem a logo
    queryKey: ["clients_all", "logo"],
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, name, logo_url").eq("is_active", true).order("name");
      return data ?? [];
    }
  });
  const clientsMap = useMemo(() => {
    const m: Record<string, string> = {};
    (clientsQ.data ?? []).forEach((c) => {m[c.id] = c.name;});
    return m;
  }, [clientsQ.data]);

  // "Meus clientes": os clientes dos squads da pessoa logada
  const squadsQ = useSquads();
  const squadMembersQ = useSquadMembers();
  const clientSquadsQ = useClientSquads();
  const myClients = useMemo(
    () => myClientIds(user?.id, (clientsQ.data ?? []).map((c) => c.id), squadsQ.data ?? [], squadMembersQ.data ?? [], clientSquadsQ.data ?? []),
    [user?.id, clientsQ.data, squadsQ.data, squadMembersQ.data, clientSquadsQ.data]
  );
  const onlyMyClients = myClients.length > 0 && filterClients.length === myClients.length && myClients.every((id) => filterClients.includes(id));

  // Team members
  const membersQ = useTeamMembers();
  const avatarDirectory = useAvatarDirectory({ includeProfiles: false });
  const avatarsPrimed = avatarDirectory.isReady;
  const membersMap = useMemo(() => {
    const m: Record<string, {name: string;avatar?: string;}> = {};
    (membersQ.data ?? []).forEach((tm) => {m[tm.user_id] = { name: tm.display_name, avatar: tm.avatar_url ?? undefined };});
    return m;
  }, [membersQ.data]);
  const membersList = useMemo(() => (membersQ.data ?? []).map((m) => ({ id: m.user_id, name: m.display_name, avatar: m.avatar_url ?? undefined })), [membersQ.data]);
  const membersForSpecialDates = useMemo(
    () => (membersQ.data ?? []).map((m) => ({ user_id: m.user_id, display_name: m.display_name, birth_date: m.birth_date ?? null })),
    [membersQ.data]
  );

  return (
    <div className="space-y-4">
      {/* Header — título + filtros alinhados (Pauta traz seu próprio cabeçalho/barra) */}
      {effectiveView !== "equipe" && effectiveView !== "calendario" &&
      <div className="flex flex-col gap-3 opacity-0" style={{ animation: "fadeUp 0.6s ease-out forwards", animationDelay: "0s" }}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {/* Flow settings is opened from Configurações, so it gets a way back there */}
          {effectiveView === "fluxo" && (
            <Button variant="ghost" size="icon" onClick={() => navigate(tabPath("configuracoes"))} aria-label="Voltar para Configurações">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <h2 className="font-bold tracking-tight text-2xl sm:text-3xl">{capturasMode ? "Agenda de Gravação" : VIEW_TITLES[effectiveView] ?? "Tarefas"}</h2>
          {effectiveView === "agenda" && (
            <Tabs value={capturasMode ? "capturas" : "agenda"} onValueChange={setAgendaSection}>
              <TabsList className="h-10 w-fit gap-1 rounded-full bg-muted/40 p-1">
                <TabsTrigger value="agenda" className="h-8 rounded-full px-5 text-sm data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-md">Tarefas</TabsTrigger>
                <TabsTrigger value="capturas" className="h-8 gap-2 rounded-full px-5 text-sm data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-md">
                  Agenda de Gravação
                  <span className="rounded-full bg-violet-500/20 px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-violet-300">beta</span>
                  {pendingCaptures > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold leading-4 text-white">{pendingCaptures}</span>}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          {effectiveView === "agenda" && !capturasMode && <div ref={setAgendaActionsEl} className="ml-auto flex items-center gap-1.5" />}
        </div>
        {/* The flow settings are about the pipeline itself, not about tasks: no task search or filters there */}
        {effectiveView !== "fluxo" && !capturasMode && <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/30 bg-muted/20 p-2">
          <div className="relative flex-1 min-w-[160px] sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar tarefa..." value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 w-full pl-9 rounded-full text-sm border-border/30 bg-background/60" />
          </div>
          {effectiveView === "agenda" && myClients.length > 0 && (
            <Button
              type="button"
              variant="outline"
              aria-pressed={onlyMyClients}
              onClick={() => setFilterClients(onlyMyClients ? [] : myClients)}
              className={cn(
                "h-9 gap-1.5 rounded-full px-3 text-sm font-medium",
                onlyMyClients ? "border-transparent bg-sidebar text-sidebar-foreground shadow-md hover:bg-sidebar hover:text-sidebar-foreground" : "border-border/30 bg-background/60",
              )}
            >
              <Star className="h-3.5 w-3.5" />
              Meus clientes · {myClients.length}
            </Button>
          )}
          <MultiFilter
            options={(clientsQ.data ?? []).map((c) => ({
              id: c.id,
              name: c.name,
              icon: <UserAvatar avatarUrl={c.logo_url} name={c.name} className="h-6 w-6" fallbackClassName="text-[9px] bg-primary/10 text-primary" />,
            }))}
            selected={filterClients}
            onChange={setFilterClients}
            single={effectiveView === "cronograma"}
            allLabel="Todos os clientes"
            countLabel="clientes"
            searchPlaceholder="Buscar cliente..."
          />
          <MultiFilter
            options={(membersQ.data ?? []).map((m) => ({
              id: m.user_id,
              name: m.display_name,
              icon: <UserAvatar avatarUrl={m.avatar_url ?? undefined} name={m.display_name} loading={!avatarsPrimed && !!m.avatar_url} className="h-6 w-6" fallbackClassName="text-[9px] bg-primary/10 text-primary" />,
            }))}
            selected={filterAssignees}
            onChange={setFilterAssignees}
            allLabel="Todos os responsáveis"
            countLabel="responsáveis"
            searchPlaceholder="Buscar pessoa..."
          />
          <Select value={filterStage} onValueChange={setFilterStage}>
            <SelectTrigger className="h-9 w-auto min-w-[130px] rounded-full text-sm border-border/30 bg-background/60">
              <SelectValue placeholder="Todas as etapas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas as etapas</SelectItem>
              {PM_STAGES.filter(s => !["roteiro", "edicao"].includes(s.key)).map((s) =>
                <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
              )}
              {periodicStages.length > 0 && (
                <>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground border-t mt-1 pt-2">
                    Periódicas
                  </div>
                  {periodicStages.map(p => (
                    <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
                  ))}
                </>
              )}
            </SelectContent>
          </Select>
        </div>}
      </div>
      }













































      

      {/* View tabs — hidden when sidebar drives the view */}
      {!hideViewTabs &&
      <Tabs value={effectiveView} onValueChange={(v) => setView(v as any)}>
          <TabsList className="bg-muted/40 h-10 p-1 rounded-xl gap-0.5">
            <TabsTrigger value="agenda" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <CalendarDays className="h-3.5 w-3.5" /> Agenda
            </TabsTrigger>
            <TabsTrigger value="clientes" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <FolderOpen className="h-3.5 w-3.5" /> Por Cliente
            </TabsTrigger>
            <TabsTrigger value="equipe" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <Users className="h-3.5 w-3.5" /> Por Pessoa
            </TabsTrigger>
            <TabsTrigger value="pauta" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <FileSpreadsheet className="h-3.5 w-3.5" /> Montagem de Pauta
            </TabsTrigger>
            <TabsTrigger value="cronograma" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <CalendarRange className="h-3.5 w-3.5" /> Cronograma
            </TabsTrigger>
            <TabsTrigger value="fluxo" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <Settings2 className="h-3.5 w-3.5" /> Fluxo
            </TabsTrigger>
            <TabsTrigger value="responsaveis" className="gap-1.5 text-xs h-8 rounded-lg data-[state=active]:shadow-sm">
              <Users className="h-3.5 w-3.5" /> Responsáveis
            </TabsTrigger>
          </TabsList>
        </Tabs>
      }

      {/* View content */}
      <div className="mt-4">
        {capturasMode && <CapturasPanel />}
        {effectiveView === "agenda" && !capturasMode &&
        <AgendaCalendarView
          tasks={tasks}
          childTasksMap={childTasksMap}
          clientsMap={clientsMap}
          membersMap={membersMap}
          teamMembers={membersForSpecialDates}
          userId={user?.id ?? null}
          onTaskClick={(t) => openTask(t.id)}
          filterClients={filterClients}
          filterAssignees={filterAssignees}
          search={search}
          cursor={agendaCursor}
          setCursor={setAgendaCursor}
          fixedAssigneeClientIds={fixedAssigneeClientIds}
          clients={(clientsQ.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
          members={membersList}
          avatarsPrimed={avatarsPrimed}
          isAdmin={isAdmin}
          filterStage={filterStage}
          headerActionsEl={agendaActionsEl} />

        }
        {effectiveView === "clientes" &&
        <PmClientView
          tasks={tasks}
          childTasksMap={childTasksMap}
          clientsMap={clientsMap}
          membersMap={membersMap}
          onTaskClick={(t) => openTask(t.id)} />

        }
        {effectiveView === "equipe" &&
        <PmTeamWeekView
          tasks={tasks}
          clientsMap={clientsMap}
          membersMap={membersMap}
          clients={(clientsQ.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
          currentUserId={user?.id ?? null}
          onTaskClick={(t) => openTask(t.id)}
          onAddClick={(userId, dayKey) => {
            setCreateDefaultStatus(undefined);
            setCreateDefaultAssignee(userId);
            setCreateForcedDueDate(dayKey);
            setCreateOpen(true);
          }} />

        }
        {effectiveView === "calendario" &&
        <CalendarioPublicacaoPanel
          onOpenTask={(taskId) => openTask(taskId)}
          focusRequest={calendarFocusRequest}
          onFocusHandled={() => setCalendarFocusRequest(null)}
        />
        }
        {effectiveView === "pauta" &&
        <PmPautaView
          tasks={allTasks}
          clientsMap={clientsMap}
          membersMap={membersMap}
          members={membersList}
          clients={(clientsQ.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
          isAdmin={isAdmin}
          onTaskClick={(t) => openTask(t.id)} />

        }
        {effectiveView === "cronograma" &&
        <CronogramaGlobalView
          tasks={tasks}
          childTasksMap={childTasksMap}
          clientsMap={clientsMap}
          membersMap={membersMap}
          filterClient={filterClients[0] ?? "__all__"}
          onTaskClick={(t) => openTask(t.id)} />

        }
        {effectiveView === "fluxo" &&
        <div className="space-y-4">
            <FlowStudio />
            <CascadeStudio />
            <FluxoSection id="responsaveis" icon={Users} title="Responsáveis por Cliente" description="Quem cuida de cada etapa em cada cliente. O squad do cliente define a equipe; aqui você confere e ajusta.">
              <PmAssigneeFlowConfig hideTitle />
            </FluxoSection>
          </div>
        }
        {effectiveView === "responsaveis" &&
        <PmAssigneeFlowConfig />
        }
      </div>

      {/* Task detail */}
      <PmTaskDetailDialog
        task={selectedTask}
        open={!!selectedTask}
        onClose={closeTask}
        clientsMap={clientsMap}
        membersMap={membersMap}
        members={membersList}
        isAdmin={isAdmin}
        onOpenInCalendario={openTaskInCalendarioAndClose} />
      

      {/* Create task dialog */}
      <PmCreateTaskDialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateDefaultAssignee(undefined);
          setCreateForcedDueDate(undefined);
        }}
        clients={(clientsQ.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
        members={membersList}
        membersMap={membersMap}
        defaultStatus={createDefaultStatus}
        defaultAssigneeId={createDefaultAssignee}
        onCreated={(taskId) => {
          setCreateOpen(false);
          if (createForcedDueDate) {
            patchTaskDueDate.mutate({ id: taskId, due_date: createForcedDueDate });
          }
          setCreateDefaultAssignee(undefined);
          setCreateForcedDueDate(undefined);
          openTask(taskId);
        }} />
      
    </div>);

}

// ─── Agenda Calendar View (matches main Agenda module) ───
function AgendaCalendarView({ tasks, childTasksMap, clientsMap, membersMap, teamMembers, userId, onTaskClick, filterClients, filterAssignees, search, cursor, setCursor, fixedAssigneeClientIds, clients, members, avatarsPrimed, isAdmin, filterStage, headerActionsEl }: {
  tasks: PmTask[];
  childTasksMap: Record<string, PmTask[]>;
  clientsMap: Record<string, string>;
  membersMap: Record<string, { name: string; avatar?: string }>;
  teamMembers: Array<{ user_id: string; display_name: string; birth_date: string | null }>;
  userId: string | null;
  onTaskClick: (t: PmTask) => void;
  filterClients: string[];
  filterAssignees: string[];
  search: string;
  cursor: Date;
  setCursor: React.Dispatch<React.SetStateAction<Date>>;
  fixedAssigneeClientIds: Set<string>;
  clients: { id: string; name: string }[];
  members: { id: string; name: string; avatar?: string }[];
  avatarsPrimed: boolean;
  isAdmin: boolean;
  filterStage: string;
  headerActionsEl: HTMLElement | null;
}) {
  const isMobile = useIsMobile();
  const { label: magicLabel, dayFor } = useMagicNumberConfig();
  const deleteTask = useDeletePmTask();
  const deleteLegacyTask = useDeleteTask();
  const updateTask = useUpdatePmTask();
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreDayKey, setMoreDayKey] = useState<string | null>(null);
  const [expandedDoneDays, setExpandedDoneDays] = useState<Set<string>>(new Set());
  const toggleDoneDay = (k: string) => setExpandedDoneDays(prev => {
    const next = new Set(prev);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  const [agendaView, setAgendaView] = useState<"month" | "week" | "day">("month");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateDate, setQuickCreateDate] = useState<string | undefined>();
  const [reportOpen, setReportOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [draggedTask, setDraggedTask] = useState<PmTask | null>(null);
  const [highlightOverdue, setHighlightOverdue] = useState(false);
  // Tipo da demanda: fluxo do mês (planejadas) ou avulsas (extras). Reuniões periódicas só aparecem em "Tudo".
  const [typeFilter, setTypeFilter] = useState<"all" | "flow" | "extra">("all");
  const { data: periodicStages = [] } = usePeriodicStages();

  const todayKey = format(new Date(), "yyyy-MM-dd");
  // Dia D (nome configurável) do dia: só o dia em que o mês fecha, que pode ser uma exceção (ex.: dezembro fechando dia 18)
  const diaDInfo = (d: Date) => {
    if (d.getDate() !== dayFor(d.getFullYear(), d.getMonth() + 1)) return null;
    return { past: differenceInCalendarDays(d, new Date()) < 0 };
  };

  const isOverdue = (t: PmTask) =>
    (t.due_date ?? "") < todayKey && t.status_global !== "concluido" && t.stage_current !== "entrega";

  const dayHasOverdue = (dayKey: string) =>
    dayKey < todayKey && (tasksByDay.get(dayKey) ?? []).some((t) => t.status_global !== "concluido" && t.stage_current !== "entrega");

  const prevMonth = subMonths(startOfMonth(cursor), 1);
  const nextMonth = addMonths(startOfMonth(cursor), 1);

  const specialDatesPrev = useAgendaSpecialDates(prevMonth.getFullYear(), prevMonth.getMonth() + 1, teamMembers);
  const specialDatesCurrent = useAgendaSpecialDates(cursor.getFullYear(), cursor.getMonth() + 1, teamMembers);
  const specialDatesNext = useAgendaSpecialDates(nextMonth.getFullYear(), nextMonth.getMonth() + 1, teamMembers);

  const specialDatesMap = useMemo(() => {
    const merged = new Map<string, import("@/features/agenda/hooks/use-agenda-dates").SpecialDate[]>();

    const append = (source: Map<string, import("@/features/agenda/hooks/use-agenda-dates").SpecialDate[]>) => {
      source.forEach((items, key) => {
        const prev = merged.get(key) ?? [];
        const combined = [...prev, ...items];
        const deduped = combined.filter((item, idx, arr) => {
          const id = `${item.type}|${item.label}|${item.personName ?? ""}|${item.icon ?? ""}`;
          return arr.findIndex((x) => `${x.type}|${x.label}|${x.personName ?? ""}|${x.icon ?? ""}` === id) === idx;
        });
        merged.set(key, deduped);
      });
    };

    append(specialDatesPrev);
    append(specialDatesCurrent);
    append(specialDatesNext);

    return merged;
  }, [specialDatesPrev, specialDatesCurrent, specialDatesNext]);

  const handleDelete = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPendingDeleteId(taskId);
  };

  const confirmDeleteCronograma = async () => {
    if (!pendingDeleteId) return;
    try {
      if (pendingDeleteId.startsWith("legacy_")) {
        const legacyId = pendingDeleteId.replace("legacy_", "");
        if (!userId) {
          throw new Error("Sessão inválida para remover tarefa");
        }
        await deleteLegacyTask.mutateAsync({ taskId: legacyId, userId });
      } else {
        await deleteTask.mutateAsync(pendingDeleteId);
      }
      
      toast.success("Tarefa removida");
    } catch (err: any) {
      toast.error(err?.message ?? "Erro ao excluir");
    }
    setPendingDeleteId(null);
  };

  const baseTasks = useMemo(() => {
    let list = tasks.filter((t) => t.status_global !== "pausado");
    if (filterClients.length > 0) list = list.filter((t) => filterClients.includes(t.client_id));
    if (filterAssignees.length > 0) {
      list = list.filter((t) =>
        (!!t.assignee_id && filterAssignees.includes(t.assignee_id)) ||
        (t.watchers ?? []).some((id) => filterAssignees.includes(id)) ||
        // Fixed planejamento assignee só vale para tarefas que ainda estão na etapa de planejamento
        // e que não possuem um responsável explícito atribuído.
        (t.stage_current === "planejamento" && !t.assignee_id && fixedAssigneeClientIds.has(t.client_id))
      );
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((t) => t.title.toLowerCase().includes(q) || (clientsMap[t.client_id] ?? "").toLowerCase().includes(q));
    }
    if (filterStage && filterStage !== "__all__") {
      const isPeriodic = isPeriodicStageKey(filterStage);
      list = list.filter((t: any) =>
        isPeriodic ? t.periodic_stage_key === filterStage : (t.stage_current === filterStage && !t.periodic_stage_key)
      );
    }
    return list;
   }, [tasks, filterClients, filterAssignees, search, clientsMap, fixedAssigneeClientIds, filterStage]);

  const isExtraTask = (t: PmTask) => !!t.is_extra_demand && !t.periodic_stage_key;
  const isFlowTask = (t: PmTask) => !t.is_extra_demand;
  const filteredTasks = useMemo(
    () => (typeFilter === "flow" ? baseTasks.filter(isFlowTask) : typeFilter === "extra" ? baseTasks.filter(isExtraTask) : baseTasks),
    [baseTasks, typeFilter],
  );
  // Quantas tarefas de cada tipo há no mês mostrado (com os outros filtros aplicados)
  const typeCounts = useMemo(() => {
    const ym = format(cursor, "yyyy-MM");
    const inMonth = baseTasks.filter((t) => (t.due_date ?? "").startsWith(ym));
    return { all: inMonth.length, flow: inMonth.filter(isFlowTask).length, extra: inMonth.filter(isExtraTask).length };
  }, [baseTasks, cursor]);

  const hasActiveFilter = filterClients.length > 0 || filterAssignees.length > 0 || (filterStage !== "__all__") || !!search;

   const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 });
    const end = endOfMonth(cursor);
    const out: Date[] = [];
    let d = start;
    while (d <= end || out.length % 7 !== 0) {
      out.push(d);
      d = addDays(d, 1);
      if (out.length >= 42) break;
    }
    return out;
  }, [cursor]);

  // Tarefas com início antes da entrega viram uma barra contínua na grade do mês.
  // Por dia, a lista de faixas da semana (tarefa ou vazio), para a barra seguir na mesma altura.
  const spanTasks = useMemo(
    () => filteredTasks.filter((t) => t.start_date && t.due_date && t.start_date < t.due_date),
    [filteredTasks]
  );
  const spanIds = useMemo(() => new Set(spanTasks.map((t) => t.id)), [spanTasks]);
  const spanLanes = useMemo(() => {
    const byDay = new Map<string, (PmTask | null)[]>();
    for (let w = 0; w < days.length; w += 7) {
      const keys = days.slice(w, w + 7).map((d) => format(d, "yyyy-MM-dd"));
      const ws = keys[0], we = keys[keys.length - 1];
      const segs = spanTasks
        .filter((t) => t.start_date! <= we && t.due_date! >= ws)
        .map((t) => ({ t, a: keys.indexOf(t.start_date! < ws ? ws : t.start_date!), b: keys.indexOf(t.due_date! > we ? we : t.due_date!) }))
        .sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a));
      const laneEnd: number[] = [];
      const cols: (PmTask | null)[][] = keys.map(() => []);
      for (const sg of segs) {
        let lane = laneEnd.findIndex((end) => end < sg.a);
        if (lane === -1) { lane = laneEnd.length; laneEnd.push(-1); }
        laneEnd[lane] = sg.b;
        for (let c = sg.a; c <= sg.b; c++) cols[c][lane] = sg.t;
      }
      keys.forEach((k, c) => byDay.set(k, Array.from({ length: laneEnd.length }, (_, i) => cols[c][i] ?? null)));
    }
    return byDay;
  }, [days, spanTasks]);

  const weekStart = useMemo(() => startOfWeek(cursor, { weekStartsOn: 0 }), [cursor]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  // Which day cells actually have a `data-day-key` node in the DOM right now — the mobile
  // month view only renders days within the current month (no leading/trailing padding
  // cells like the desktop grid does), so a day outside this set can't be scrolled to.
  const visibleDayKeys = useMemo(() => {
    const rendered = agendaView === "week" ? weekDays : agendaView === "day" ? [cursor] : (isMobile ? days.filter(d => d.getMonth() === cursor.getMonth()) : days);
    return new Set(rendered.map(d => format(d, "yyyy-MM-dd")));
  }, [agendaView, isMobile, days, weekDays, cursor]);

  // Fetch legacy tasks from `tasks` table for the visible month range
  const legacyMonth = format(cursor, "yyyy-MM");
  const legacyTasksQ = useTasks({ month: legacyMonth });
  const legacyAssigneesQ = useTaskAssigneesByMonth(legacyMonth);

  const legacyAssigneesByTaskId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const row of legacyAssigneesQ.data ?? []) {
      const prev = map.get(row.task_id) ?? [];
      if (!prev.includes(row.user_id)) {
        prev.push(row.user_id);
      }
      map.set(row.task_id, prev);
    }
    return map;
  }, [legacyAssigneesQ.data]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, PmTask[]>();
    // Add pm_tasks
    for (const t of filteredTasks) {
      const key = t.due_date ?? "";
      if (!key) continue;
      const prev = map.get(key) ?? [];
      map.set(key, [...prev, t]);
    }
    // Add legacy tasks converted to PmTask shape (skip pm_sync snapshots)
    for (const lt of typeFilter === "all" ? legacyTasksQ.data ?? [] : []) {
      if (lt.description?.startsWith("pm:")) continue;
      const key = lt.due_date ?? "";
      if (!key) continue;

      // Apply same filters as pm_tasks
      const legacyExtraAssignees = legacyAssigneesByTaskId.get(lt.id) ?? [];
      const allAssignees = [lt.assigned_user_id, ...legacyExtraAssignees];

      if (filterClients.length > 0 && !filterClients.includes(lt.client_id)) continue;
      if (filterAssignees.length > 0 && !allAssignees.some((id) => !!id && filterAssignees.includes(id))) continue;
      if (filterStage !== "__all__") {
        if (isPeriodicStageKey(filterStage)) continue; // legacy tasks never have periodic stages
        if (lt.stage !== filterStage) continue;
      }
      if (search) {
        const s = search.toLowerCase();
        const clientName = clientsMap[lt.client_id] ?? "";
        const titleMatch = (lt.title ?? "").toLowerCase().includes(s);
        const clientMatch = clientName.toLowerCase().includes(s);
        if (!titleMatch && !clientMatch) continue;
      }
      const legacyWatchers = legacyExtraAssignees.filter((id) => id !== lt.assigned_user_id);

      const asPm: PmTask = {
        id: `legacy_${lt.id}`,
        project_id: null,
        client_id: lt.client_id,
        title: lt.title ?? lt.stage,
        description: lt.description ?? null,
        priority: "media",
        status_global: lt.status === "concluido" ? "concluido" : lt.status === "em_andamento" ? "em_andamento" : "backlog",
        stage_current: lt.stage,
        start_date: null,
        due_date: lt.due_date,
        created_by: lt.created_by,
        assignee_id: lt.assigned_user_id,
        watchers: legacyWatchers,
        tags: [],
        created_at: "",
        updated_at: "",
        parent_task_id: null,
        origin_task_id: null,
        cover_url: null,
        is_extra_demand: lt.is_extra_demand ?? false,
        post_type: null,
        posting_date: null,
        posting_time: null,
        caption: null,
      };
      const prev = map.get(key) ?? [];
      map.set(key, [...prev, asPm]);
    }

    // Ordem fixa em todas as listas da Agenda: não concluídas primeiro (as com horário no topo), concluídas por último
    for (const [dayKey, dayTasks] of map) {
      const ordered = dayTasks.slice().sort((a, b) => {
        const aDone = a.status_global === "concluido";
        const bDone = b.status_global === "concluido";
        if (aDone !== bDone) return aDone ? 1 : -1;
        // Com horário marcado vêm antes (do mais cedo pro mais tarde); sem horário mantêm a ordem de sempre
        if (a.due_time && b.due_time) return a.due_time.localeCompare(b.due_time);
        if (a.due_time || b.due_time) return a.due_time ? -1 : 1;
        return 0;
      });
      map.set(dayKey, ordered);
    }

    return map;
  }, [filteredTasks, typeFilter, legacyTasksQ.data, legacyAssigneesByTaskId, filterClients, filterAssignees, filterStage, search, clientsMap]);

  const daySpecialDates = (dayKey: string) => specialDatesMap.get(dayKey) ?? [];

  // Visão por horário (Semana/Dia): marca ou tira o horário e, se o cartão veio de outro dia, muda a data junto.
  const setTaskSchedule = async (taskId: string, dateKey: string, time: string | null) => {
    try {
      await updateTask.mutateAsync({ id: taskId, due_date: dateKey, due_time: time ? `${time}:00` : null } as any);
      toast.success(time ? `Tarefa marcada para ${format(new Date(dateKey + "T00:00:00"), "dd/MM", { locale: ptBR })} às ${time}` : "Horário removido");
    } catch (err: any) {
      toast.error(err?.message ?? "Erro ao salvar o horário");
    }
  };
  // Nas visões por horário: tarefas periódicas (reuniões etc.) mostram o título que a pessoa escreveu, não o cliente, e usam
  // o horário que já carregam (posting_time ou "- HH:MM" no título) quando ainda não têm um horário de entrega.
  const gridTaskName = (t: PmTask) => (t.periodic_stage_key ? stripPeriodicTime(t.title) : (clientsMap[t.client_id] ?? "—"));
  const timeViewTasksByDay = useMemo(() => {
    const out = new Map<string, PmTask[]>();
    for (const [k, list] of tasksByDay) {
      out.set(k, list.map((t) => {
        if (t.due_time || !t.periodic_stage_key) return t;
        const pt = getPeriodicTime(t);
        return pt && /^\d{1,2}:\d{2}/.test(pt) ? { ...t, due_time: `${pt.padStart(5, "0").slice(0, 5)}:00` } : t;
      }));
    }
    return out;
  }, [tasksByDay]);
  const renderSpecialDates = (dayKey: string, compact = false) => {
    const items = daySpecialDates(dayKey);
    if (!items.length) return null;

    return (
      <div className={cn("space-y-1", compact && "space-y-0.5")}>
        {items.map((sd, idx) => {
          const isBirthday = sd.type === "birthday";
          const isHoliday = sd.type === "holiday";
          const label = isBirthday ? sd.personName ?? sd.label : sd.label;
          const IconComp = isBirthday ? Cake : sd.icon ? getIconById(sd.icon) : Star;
          const style = sd.type === "internal" && sd.color
            ? { backgroundColor: `${sd.color}1F`, color: sd.color }
            : undefined;

          return (
            <div key={`${dayKey}-${sd.type}-${idx}`} className={cn("w-full rounded-md bg-background/60 border border-border/10 px-1.5 py-0.5 flex items-center gap-1 opacity-40", compact && "px-1 py-0.5")} style={style}>
              <IconComp className={cn(compact ? "h-2.5 w-2.5" : "h-3 w-3", "shrink-0")} />
              <span className={cn("truncate font-medium", compact ? "text-[9px]" : "text-[10px]")}>{label}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const getTaskAssignees = (task: PmTask) => {
    const assigneeIds = Array.from(
      new Set([task.assignee_id, ...(task.watchers ?? [])].filter((id): id is string => Boolean(id))),
    );

    return assigneeIds
      .map((id) => ({ id, ...membersMap[id] }))
      .filter((member): member is { id: string; name: string; avatar?: string } => Boolean(member.name));
  };

  // Selo da etapa (sigla, cor e estilo): o mesmo cálculo do Meu Painel e das visões Semana/Dia (lib/stage-badge).
  const getStageBadge = (t: PmTask) => getStageBadgeFor(t, childTasksMap[t.id] ?? [], periodicStages);

  const renderTaskCard = (t: PmTask) => {
    const isLegacy = t.id.startsWith("legacy_");
    const isDone = t.parent_task_id ? t.status_global === "concluido" : (t.status_global === "concluido" || t.stage_current === "entrega");
    const periodic = t.periodic_stage_key ? periodicStages.find((p) => p.key === t.periodic_stage_key) : null;
    const periodicTime = t.periodic_stage_key ? getPeriodicTime(t) : null;
    const periodicTitle = t.periodic_stage_key ? stripPeriodicTime(t.title) : null;
    const isAlteracao = t.stage_current === "alteracoes";
    const isAlteracaoPlanejamento = isAlteracao && t.post_type === "planejamento";
    const isAlteracaoWithOrigin = isAlteracao && (t.post_type === "video" || t.post_type === "design");
    const badge = getStageBadge(t);
    const stageBg = badge.bg;
    const abbr = badge.abbr;
    const assignees = getTaskAssignees(t);
    const visibleAssignees = assignees.slice(0, 2);
    const extraAssignees = Math.max(assignees.length - 2, 0);
    const mainAssignee = assignees[0];
    const clientName = clientsMap[t.client_id] ?? "—";

    return (
      <div
        key={t.id}
        draggable={!isLegacy}
        onDragStart={isLegacy ? undefined : (e) => {
          e.dataTransfer.setData("text/plain", t.id);
          setDraggedTask(t);
        }}
        onDragEnd={isLegacy ? undefined : () => setDraggedTask(null)}
        className={cn("w-full rounded-xl border backdrop-blur-sm p-2 text-left transition-all hover:shadow-sm hover:-translate-y-0.5 group/card shadow-[0_1px_3px_0_hsl(var(--foreground)/0.06)]",
          (isAlteracaoWithOrigin || isAlteracaoPlanejamento) ? "border-[#f5b800]/40" : "bg-card/60 hover:bg-card border-border/30",
          isLegacy ? "cursor-default border-border/40 border-dashed" : "cursor-grab active:cursor-grabbing",
          highlightOverdue && isOverdue(t) && "ring-1 ring-red-400 text-white [&_p]:text-white"
        )}
        style={(isAlteracaoWithOrigin || isAlteracaoPlanejamento) && !(highlightOverdue && isOverdue(t)) ? { background: 'linear-gradient(135deg, #FED404 0%, #FF9A02 100%)' } : (highlightOverdue && isOverdue(t) ? { background: '#ff2c2c', borderColor: '#ff2c2c' } : undefined)}
        onClick={isLegacy ? undefined : () => onTaskClick(t)}>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div
            className={cn("inline-flex h-5 items-center rounded-md px-2 text-[9px] font-bold tracking-wide text-white", badge.bg)}
            style={badge.style}
          >
            {badge.abbr}
          </div>
          <div className="flex items-center gap-0.5">
            <div
              className={cn("h-5 w-5 rounded-full flex items-center justify-center",
                isDone ? "bg-success text-success-foreground" : "border border-muted-foreground/25"
              )}
              title={isDone ? "Concluído" : "Pendente"}>
              {isDone && <CheckCircle2 className="h-3.5 w-3.5" />}
            </div>
            <button
              type="button"
              className="h-5 w-5 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
              onClick={(e) => handleDelete(t.id, e)}
              title="Remover">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
        {t.is_extra_demand &&
          <Badge variant="secondary" className="text-[8px] h-4 px-1.5 gap-0.5 mt-1 rounded-md">★ Extra</Badge>
        }
        <div className="mt-2 flex items-center gap-2">
          {visibleAssignees.length > 0 ? (
            <div className="flex flex-col -space-y-1.5 shrink-0">
              {visibleAssignees.map((member) => (
                <UserAvatar
                  key={member.id}
                  avatarUrl={member.avatar}
                  name={member.name}
                  loading={!avatarsPrimed && !!member.avatar}
                  className="h-7 w-7 ring-2 ring-background"
                  fallbackClassName="text-[8px] font-bold bg-primary/10 text-primary"
                />
              ))}
              {extraAssignees > 0 && (
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-muted px-1 text-[9px] font-semibold text-muted-foreground ring-2 ring-background">
                  +{extraAssignees}
                </span>
              )}
            </div>
          ) : (
            <div className="h-7 w-7 shrink-0 rounded-full ring-2 ring-background bg-muted" />
          )}
          <div className="min-w-0">
            {assignees.length === 1 && mainAssignee ? (
              <>
                <p className="truncate text-xs font-semibold leading-4">{periodicTitle ?? mainAssignee.name.split(" ")[0]}</p>
                <p className="truncate text-[11px] text-muted-foreground/60 leading-3">{clientName}</p>
              </>
            ) : (
              <>
                <p className="truncate text-xs font-semibold leading-4">{periodicTitle ?? clientName}</p>
                {periodicTitle && <p className="truncate text-[11px] text-muted-foreground/60 leading-3">{clientName}</p>}
              </>
            )}
          </div>
        </div>
        {t.due_time && (
          <p className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-primary">
            <Clock className="h-3 w-3" />
            {t.due_time.slice(0, 5)}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 opacity-0" style={{ animation: "fadeUp 0.5s ease-out forwards" }}>
      {/* Toolbar da Agenda: visualização + período + ações */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/30 bg-muted/20 px-3 py-2">
        <Tabs value={agendaView} onValueChange={(v) => {
          setAgendaView(v as any);
          // Semana/Dia abrem no dia de hoje quando ele está no mês mostrado (o cursor do mês fica no dia 1)
          if (v !== "month" && cursor.getMonth() === new Date().getMonth() && cursor.getFullYear() === new Date().getFullYear()) setCursor(new Date());
        }}>
          <TabsList className="bg-background/60 h-9 p-1 rounded-full gap-1 border border-border/30">
            <TabsTrigger value="month" className="h-7 rounded-full text-xs data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-sm px-4 transition-all">Mês</TabsTrigger>
            <TabsTrigger value="week" className="h-7 rounded-full text-xs data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-sm px-4 transition-all">Semana</TabsTrigger>
            <TabsTrigger value="day" className="h-7 rounded-full text-xs data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-sm px-4 transition-all">Dia</TabsTrigger>
          </TabsList>
        </Tabs>

        {agendaView !== "month" && (
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label={agendaView === "day" ? "Dia anterior" : "Semana anterior"} onClick={() => setCursor((d) => addDays(d, agendaView === "day" ? -1 : -7))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-9 rounded-full px-3 text-xs" onClick={() => setCursor(new Date())}>Hoje</Button>
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label={agendaView === "day" ? "Próximo dia" : "Próxima semana"} onClick={() => setCursor((d) => addDays(d, agendaView === "day" ? 1 : 7))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Select
            value={String(cursor.getMonth())}
            onValueChange={(v) => {
              const newMonth = Number(v);
              setCursor(d => new Date(d.getFullYear(), newMonth, 1));
            }}
          >
            <SelectTrigger className="h-9 w-[120px] rounded-full text-sm font-medium bg-background/60 border-border/30 capitalize">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              {Array.from({ length: 12 }, (_, i) => (
                <SelectItem key={i} value={String(i)} className="capitalize">
                  {format(new Date(2024, i, 1), "MMMM", { locale: ptBR })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={String(cursor.getFullYear())}
            onValueChange={(v) => {
              const newYear = Number(v);
              setCursor(d => new Date(newYear, d.getMonth(), 1));
            }}
          >
            <SelectTrigger className="h-9 w-[90px] rounded-full text-sm font-medium bg-background/60 border-border/30">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              {Array.from({ length: 5 }, (_, i) => {
                const y = new Date().getFullYear() - 1 + i;
                return <SelectItem key={y} value={String(y)}>{y}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        </div>

        {/* Tipo da demanda: Fluxo do mês (planejadas) × Avulsas (extras) */}
        <div className="ml-auto flex items-center gap-1.5">
          <Tabs value={typeFilter} onValueChange={(v) => setTypeFilter(v as "all" | "flow" | "extra")}>
            <TabsList className="bg-background/60 h-9 p-1 rounded-full gap-1 border border-border/30">
              {([["all", "Tudo"], ["flow", "Fluxo do mês"], ["extra", "Extra"]] as const).map(([k, label]) => (
                <TabsTrigger key={k} value={k} className="h-7 gap-1.5 rounded-full text-xs data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground data-[state=active]:shadow-sm px-3 transition-all">
                  {label}
                  <span className="text-[10px] opacity-60">{typeCounts[k]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {/* No celular não há grade com o "+" por dia (só aparece ao passar o mouse no desktop), então a criação fica aqui. */}
          {isMobile && (
            <Button
              size="sm"
              className="h-8 gap-1 rounded-full px-3"
              onClick={() => {
                setQuickCreateDate(agendaView === "day" ? format(cursor, "yyyy-MM-dd") : todayKey);
                setQuickCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Nova
            </Button>
          )}
        </div>
      </div>

      {/* Alertas e menu "⋯" ficam no canto do cabeçalho da Agenda (ao lado do título) */}
      {headerActionsEl && createPortal(
        <>
          {(() => {
            const todayCount = Array.from(tasksByDay.entries())
              .filter(([k]) => k === todayKey)
              .reduce((sum, [, ts]) => sum + ts.filter(t => t.status_global !== "concluido").length, 0);
            return todayCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const el = document.querySelector(`[data-day-key="${todayKey}"]`);
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              >
                <Badge variant="secondary" className="gap-1 rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer hover:bg-secondary/80 transition-colors">
                  <Calendar className="h-3.5 w-3.5" />
                  {todayCount} hoje
                </Badge>
              </button>
            ) : null;
          })()}
          {(() => {
            const overdueCount = Array.from(tasksByDay.entries())
              .filter(([k]) => k < todayKey)
              .reduce((sum, [, ts]) => sum + ts.filter(t => isOverdue(t)).length, 0);
            return overdueCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setHighlightOverdue((v) => {
                    const next = !v;
                    if (next) {
                      const overdueDays = Array.from(tasksByDay.entries())
                        .filter(([k]) => k < todayKey)
                        .filter(([, ts]) => ts.some(t => isOverdue(t)))
                        .map(([k]) => k)
                        .sort();
                      // Only scroll to a day that's actually rendered in the current
                      // view — the mobile month list doesn't render padding days from
                      // other months like the desktop grid does, so an overdue day from
                      // a previous month has no element to scroll to there.
                      const firstKey = overdueDays.find((k) => visibleDayKeys.has(k));
                      if (firstKey) {
                        requestAnimationFrame(() => {
                          const el = document.querySelector(`[data-day-key="${firstKey}"]`);
                          el?.scrollIntoView({ behavior: "smooth", block: "center" });
                        });
                      } else if (overdueDays.length > 0) {
                        toast.info("As tarefas atrasadas são de um mês anterior. Troque o mês pra ver.");
                      }
                    }
                    return next;
                  });
                }}
                className="focus:outline-none"
              >
                <Badge variant="destructive" className={cn("gap-1 rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer transition-all", highlightOverdue && "ring-2 ring-destructive/60 ring-offset-2 ring-offset-background shadow-md")}>
                  <TriangleAlert className="h-3.5 w-3.5" />
                  {overdueCount} atrasada{overdueCount !== 1 ? "s" : ""}
                </Badge>
              </button>
            ) : null;
          })()}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label="Mais opções" title="Mais opções">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="z-[120]">
              {isAdmin && (
                <DropdownMenuItem onSelect={() => setReportOpen(true)}>
                  <FileText className="mr-2 h-4 w-4" /> Relatório
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setTrashOpen(true)}>
                <Trash2 className="mr-2 h-4 w-4" /> Lixeira
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>,
        headerActionsEl,
      )}

      {/* Dialog de relatórios (admin only) */}
      {isAdmin && (
        <Dialog open={reportOpen} onOpenChange={setReportOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh] p-0 overflow-hidden">
            <AgendaReportsPanel onClose={() => setReportOpen(false)} isAdmin={isAdmin} />
          </DialogContent>
        </Dialog>
      )}

      {/* Dialog de lixeira */}
      <Dialog open={trashOpen} onOpenChange={setTrashOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] p-0 overflow-hidden">
          <TaskTrashPanel onClose={() => setTrashOpen(false)} isAdmin={isAdmin} />
        </DialogContent>
      </Dialog>

      {agendaView === "week" ? (
        /* ── WEEK VIEW ── */
        isMobile ? (
          <div className="space-y-2">
            {weekDays.map((d) => {
              const key = format(d, "yyyy-MM-dd");
              const dayTasks = tasksByDay.get(key) ?? [];
              const dow = format(d, "EEEE", { locale: ptBR });
              const dowTitle = dow.charAt(0).toUpperCase() + dow.slice(1);
               const isToday = key === todayKey;
               const doneCount = dayTasks.filter((t) => t.status_global === "concluido").length;
                const allDone = dayTasks.length > 0 && doneCount === dayTasks.length && !hasActiveFilter;

               return (
                 <div
                   key={key}
                   data-day-key={key}
                   className={cn(
                     "rounded-xl border p-3 transition",
                     isToday ? "border-primary/40 bg-primary/5" : "border-border/30 bg-card/20",
                     !isToday && dayHasOverdue(key) && "border-destructive/50 border-2"
                   )}>
                   <div className="flex items-center gap-2 mb-2">
                     <div className={cn(
                       "grid h-7 w-7 place-items-center rounded-lg text-xs font-bold",
                       isToday ? "bg-sidebar text-sidebar-foreground shadow-sm" : "text-muted-foreground/70"
                     )}>
                       {format(d, "dd")}
                     </div>
                     <span className={cn("text-xs capitalize", isToday && "text-primary font-medium")}>{dowTitle}</span>
                     {dayTasks.length > 0 && (
                       <Badge variant="secondary" className="ml-auto text-[10px]">{doneCount}/{dayTasks.length}</Badge>
                     )}
                     <button
                       type="button"
                       className={cn("grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary transition", dayTasks.length === 0 && "ml-auto")}
                       onClick={() => { setQuickCreateDate(key); setQuickCreateOpen(true); }}
                       title="Nova tarefa"
                       aria-label="Nova tarefa neste dia">
                       <Plus className="h-4 w-4" />
                     </button>
                   </div>
                   {renderSpecialDates(key, true)}
                    {allDone ? (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => toggleDoneDay(key)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-success px-2 py-1.5 text-[11px] font-semibold text-success-foreground hover:opacity-90 transition"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{dayTasks.length} {dayTasks.length === 1 ? "tarefa" : "tarefas"}</span>
                          <ChevronDown className={cn("h-3 w-3 transition-transform", expandedDoneDays.has(key) && "rotate-180")} />
                        </button>
                        {expandedDoneDays.has(key) && dayTasks.map(renderTaskCard)}
                      </div>
                    ) : (
                     <div className="space-y-1.5">
                       {dayTasks.length ? (
                         <>
                           {dayTasks.slice(0, 5).map(renderTaskCard)}
                           {dayTasks.length > 5 && (
                             <button
                               type="button"
                               className="w-full rounded-lg bg-foreground/5 px-2 py-1 text-[10px] font-medium text-muted-foreground/60 hover:bg-foreground/10 hover:text-muted-foreground transition"
                               onClick={() => { setMoreDayKey(key); setMoreOpen(true); }}>
                               +{dayTasks.length - 5} mais
                             </button>
                           )}
                         </>
                       ) : daySpecialDates(key).length === 0 ? (
                         <p className="text-xs text-muted-foreground py-2">Sem tarefas</p>
                       ) : null}
                     </div>
                   )}
                </div>
              );
            })}
          </div>
        ) : (
          <AgendaTimeline
            personOf={(t) => getTaskAssignees(t)[0] ?? null}
            days={weekDays}
            tasksByDay={timeViewTasksByDay}
            todayKey={todayKey}
            nameOf={gridTaskName}
            badgeOf={getStageBadge}
            onTaskClick={onTaskClick}
            onSetTime={setTaskSchedule}
          />
        )
      ) : agendaView === "day" ? (
        /* ── DAY VIEW ── */
        <AgendaDayByPerson
          day={cursor}
          tasks={timeViewTasksByDay.get(format(cursor, "yyyy-MM-dd")) ?? []}
          todayKey={todayKey}
          nameOf={gridTaskName}
          personOf={(t) => getTaskAssignees(t)[0] ?? null}
          badgeOf={getStageBadge}
          onTaskClick={onTaskClick}
          onSetTime={setTaskSchedule}
        />
      ) : isMobile ? (
        /* ── MOBILE MONTH LIST VIEW ── */
        <div className="space-y-2">
          {days.filter(d => d.getMonth() === cursor.getMonth()).map((d) => {
            const key = format(d, "yyyy-MM-dd");
            const dayTasks = tasksByDay.get(key) ?? [];
            const daySpecialCount = daySpecialDates(key).length;
            const isToday = key === todayKey;
            const diaD = diaDInfo(d);

            return (
              <div
                key={key}
                data-day-key={key}
                  className={cn(
                    "rounded-xl border p-3 space-y-2",
                    isToday ? "border-primary/40 bg-primary/5" : "border-border/30 bg-card/20",
                    !isToday && dayHasOverdue(key) && "border-destructive/50 border-2",
                    diaD && "border-primary border-[1.5px]"
                  )}>
                <div className="flex items-center gap-2">
                  <div className={cn(
                    "grid h-7 w-7 place-items-center rounded-lg text-xs font-bold",
                    isToday ? "bg-sidebar text-sidebar-foreground shadow-sm" : "text-muted-foreground/70"
                  )}>
                    {format(d, "d")}
                  </div>
                  <span className="text-xs text-muted-foreground capitalize">
                    {format(d, "EEEE", { locale: ptBR })}
                  </span>
                  {dayTasks.length > 0 && (
                    <Badge variant="secondary" className="ml-auto text-[10px]">{dayTasks.length}</Badge>
                  )}
                  <button
                    type="button"
                    className={cn("grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary transition", dayTasks.length === 0 && "ml-auto")}
                    onClick={() => { setQuickCreateDate(key); setQuickCreateOpen(true); }}
                    title="Nova tarefa"
                    aria-label="Nova tarefa neste dia">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {diaD && (
                  <div className={cn("flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground", diaD.past && "opacity-70")}>
                    <Flag className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{magicLabel}</span>
                  </div>
                )}
                {renderSpecialDates(key, true)}
                <div className="space-y-1.5">
                  {dayTasks.map(renderTaskCard)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ── DESKTOP MONTH GRID VIEW ── */
        <>
          <div className="grid grid-cols-7 gap-2">
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) =>
              <div key={d} className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-center text-primary">{d}</div>
            )}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {days.map((d, idx) => {
              const key = format(d, "yyyy-MM-dd");
              const inMonth = d.getMonth() === cursor.getMonth();
              const dayTasks = (tasksByDay.get(key) ?? []).filter((t) => !spanIds.has(t.id));
              const lanes = spanLanes.get(key) ?? [];
              const col = idx % 7;
              const isToday = key === todayKey;
              const doneCountMonth = dayTasks.filter((t) => t.status_global === "concluido").length;
              const allDoneMonth = dayTasks.length > 0 && doneCountMonth === dayTasks.length && !hasActiveFilter;
              const diaD = inMonth ? diaDInfo(d) : null;

              return (
                <div
                  key={key}
                  data-day-key={key}
                  onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("ring-2", "ring-primary/40"); }}
                  onDragLeave={(e) => { e.currentTarget.classList.remove("ring-2", "ring-primary/40"); }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.currentTarget.classList.remove("ring-2", "ring-primary/40");
                    const taskId = e.dataTransfer.getData("text/plain");
                    if (!taskId || !inMonth || taskId.startsWith("legacy_")) return;
                    try {
                      await updateTask.mutateAsync({ id: taskId, due_date: key });
                      toast.success("Tarefa movida para " + format(d, "dd/MM", { locale: ptBR }));
                    } catch (err: any) {
                      toast.error(err?.message ?? "Erro ao mover tarefa");
                    }
                    setDraggedTask(null);
                  }}
                  className={cn("group/cell relative rounded-2xl border border-[#d9d9d9] bg-card/30 backdrop-blur-sm p-2.5 transition-all calendar-card-hover",
                    allDoneMonth ? "min-h-[64px]" : "min-h-28",
                    inMonth ? "opacity-100" : "opacity-30 border-transparent",
                    isToday && "border-primary/50 ring-2 ring-primary/15 bg-primary/5",
                    !isToday && inMonth && dayHasOverdue(key) && "border-destructive/50 border-2",
                    diaD && "border-primary border-[1.5px]"
                  )}
                  // a coluna da esquerda fica por cima, para o nome da barra passar por cima dos dias seguintes
                  style={{ zIndex: 7 - col }}>
                  {diaD ? (
                    // Dia D: topo preenchido em roxo, com o nome configurado e a contagem
                    <div className={cn("-mx-2.5 -mt-2.5 mb-2 rounded-t-[14px] bg-primary px-2.5 py-2 text-primary-foreground", diaD.past && "opacity-70")}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold leading-none">{format(d, "d")}</span>
                        {!allDoneMonth && (
                          <button
                            type="button"
                            className="h-5 w-5 rounded-md flex items-center justify-center text-primary-foreground/70 hover:text-primary-foreground hover:bg-white/15 transition opacity-0 group-hover/cell:opacity-100"
                            onClick={() => { setQuickCreateDate(key); setQuickCreateOpen(true); }}
                            title="Nova tarefa">
                            <Plus className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold leading-tight">
                        <Flag className="h-3 w-3 shrink-0" />
                        <span className="truncate" title={magicLabel}>{magicLabel}</span>
                      </div>
                    </div>
                  ) : (
                  <div className="flex items-center justify-between mb-2">
                    <div className={cn(
                      "grid h-7 w-7 place-items-center rounded-lg text-xs font-bold",
                      isToday ? "bg-sidebar text-sidebar-foreground shadow-sm" : "text-muted-foreground/70"
                    )}>
                      {format(d, "d")}
                    </div>
                    {inMonth && !allDoneMonth && (
                      <button
                        type="button"
                        className="h-5 w-5 rounded-md flex items-center justify-center text-muted-foreground/40 hover:text-primary hover:bg-primary/10 transition opacity-0 group-hover/cell:opacity-100"
                        onClick={() => { setQuickCreateDate(key); setQuickCreateOpen(true); }}
                        title="Nova tarefa">
                        <Plus className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  )}
                  {lanes.length > 0 && (
                    <div className="mb-1.5 space-y-1.5">
                      {lanes.map((t, i) => {
                        if (!t) return <div key={i} className="h-11" />;
                        const first = key === t.start_date;
                        // o card inteiro fica no primeiro dia (ou no domingo, se veio da semana anterior); os outros dias só guardam o espaço
                        if (!first && col !== 0) return <div key={t.id} className="h-11" />;
                        let rest = 1;
                        while (col + rest < 7 && spanLanes.get(format(days[idx + rest], "yyyy-MM-dd"))?.[i] === t) rest++;
                        const endsHere = format(days[idx + rest - 1], "yyyy-MM-dd") === t.due_date;
                        const isDone = t.status_global === "concluido" || t.stage_current === "entrega";
                        const badge = getStageBadge(t);
                        const assignees = getTaskAssignees(t);
                        const main = assignees[0];
                        const clientName = clientsMap[t.client_id] ?? "—";
                        const period = `${format(parseISO(t.start_date!), "dd/MM")} → ${format(parseISO(t.due_date!), "dd/MM")}`;
                        return (
                          <div
                            key={t.id}
                            role="button"
                            tabIndex={0}
                            title={`${gridTaskName(t)} · ${period}`}
                            onClick={() => onTaskClick(t)}
                            onKeyDown={(e) => { if (e.key === "Enter") onTaskClick(t); }}
                            // largura de "rest" colunas: cada coluna soma 30px (respiro + borda dos dois lados + espaço entre dias)
                            style={{
                              width: `calc(${rest} * (100% + 30px) - 30px + ${first ? 0 : 12}px + ${endsHere ? 0 : 12}px)`,
                              marginLeft: first ? 0 : -12,
                            }}
                            className={cn(
                              "relative flex h-11 cursor-pointer items-center gap-2 border border-border/30 bg-card px-2 shadow-[0_1px_3px_0_hsl(var(--foreground)/0.06)] transition hover:border-primary/40",
                              first ? "rounded-l-xl" : "border-l-0",
                              endsHere ? "rounded-r-xl" : "border-r-0",
                              highlightOverdue && isOverdue(t) && "border-red-400",
                            )}
                          >
                            <div className={cn("inline-flex h-5 shrink-0 items-center rounded-md px-2 text-[9px] font-bold tracking-wide text-white", badge.bg)} style={badge.style}>
                              {badge.abbr}
                            </div>
                            <div className="flex shrink-0 -space-x-1.5">
                              {assignees.slice(0, 2).map((m) => (
                                <UserAvatar key={m.id} avatarUrl={m.avatar} name={m.name} loading={!avatarsPrimed && !!m.avatar}
                                  className="h-7 w-7 ring-2 ring-background" fallbackClassName="text-[8px] font-bold bg-primary/10 text-primary" />
                              ))}
                              {assignees.length === 0 && <div className="h-7 w-7 rounded-full bg-muted ring-2 ring-background" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold leading-4">{assignees.length === 1 && main ? main.name.split(" ")[0] : clientName}</p>
                              <p className="truncate text-[11px] leading-3 text-muted-foreground/60">
                                {assignees.length === 1 && main ? `${clientName} · ` : ""}<span className="font-medium text-primary">até {format(parseISO(t.due_date!), "dd/MM")}</span>
                              </p>
                            </div>
                            <div className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", isDone ? "bg-success text-success-foreground" : "border border-muted-foreground/25")} title={isDone ? "Concluído" : "Pendente"}>
                              {isDone && <CheckCircle2 className="h-3.5 w-3.5" />}
                            </div>
                            <button type="button" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive" onClick={(e) => { e.stopPropagation(); handleDelete(t.id, e); }} title="Remover">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {allDoneMonth ? (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => toggleDoneDay(key)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-success px-2 py-1.5 text-[11px] font-semibold text-success-foreground hover:opacity-90 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{dayTasks.length}</span>
                        <ChevronDown className={cn("h-3 w-3 transition-transform", expandedDoneDays.has(key) && "rotate-180")} />
                      </button>
                      {expandedDoneDays.has(key) && (
                        <div className="space-y-1.5 max-h-[520px] overflow-y-auto overflow-x-hidden">
                          {dayTasks.map(renderTaskCard)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[520px] overflow-y-auto overflow-x-hidden">
                      {renderSpecialDates(key, true)}
                      {dayTasks.slice(0, 5).map(renderTaskCard)}
                      {dayTasks.length > 5 &&
                        <button
                          type="button"
                          className="w-full rounded-lg bg-foreground/5 px-2 py-1 text-[10px] font-medium text-muted-foreground/60 hover:bg-foreground/10 hover:text-muted-foreground transition"
                          onClick={() => { setMoreDayKey(key); setMoreOpen(true); }}>
                          +{dayTasks.length - 5} mais
                        </button>
                      }
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}



      {/* More tasks dialog */}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogTitle>
            {moreDayKey ? format(new Date(`${moreDayKey}T12:00:00`), "dd/MM · EEEE", { locale: ptBR }) : "Tarefas"}
          </DialogTitle>
          <div className="max-h-[60vh] space-y-2.5 overflow-y-auto">
            {/* Mesmo card da grade principal (renderTaskCard) — garante a etiqueta idêntica
               (inclusive o degradê combinado tipo "REV/VDO"), não uma versão simplificada só
               pra esse diálogo. Fecha o diálogo antes do clique abrir o detalhe da tarefa. */}
            {(moreDayKey ? tasksByDay.get(moreDayKey) ?? [] : []).map((t) => {
              const isLegacy = t.id.startsWith("legacy_");
              return (
                <div key={t.id} onClickCapture={() => { if (!isLegacy) setMoreOpen(false); }}>
                  {renderTaskCard(t)}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
      {/* Delete confirmation */}
      <AlertDialog open={!!pendingDeleteId} onOpenChange={(open) => { if (!open) setPendingDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir tarefa?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">Tem certeza que deseja excluir esta tarefa?</span>
              <span className="block text-destructive font-medium">
                ⚠️ Os pontos de performance não serão contabilizados e a etapa será desmarcada no {magicLabel}.
              </span>
              <DeleteTrashNote />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteCronograma} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AgendaQuickCreateDialog
        open={quickCreateOpen}
        onClose={() => setQuickCreateOpen(false)}
        clients={clients}
        members={members}
        defaultDate={quickCreateDate}
      />
    </div>
  );
}

// ─── Cronograma Global View ───
import { CronogramaClientBrowser } from "./components/cronograma/CronogramaClientBrowser";

function CronogramaGlobalView({ tasks, childTasksMap, clientsMap, membersMap, onTaskClick, filterClient
}: {tasks: PmTask[];childTasksMap: Record<string, PmTask[]>;clientsMap: Record<string, string>;membersMap: Record<string, {name: string;avatar?: string;}>;onTaskClick: (t: PmTask) => void;filterClient: string;}) {
  return (
    <CronogramaClientBrowser
      tasks={tasks}
      childTasksMap={childTasksMap}
      clientsMap={clientsMap}
      membersMap={membersMap}
      onTaskClick={onTaskClick}
      filterClient={filterClient} />);
}