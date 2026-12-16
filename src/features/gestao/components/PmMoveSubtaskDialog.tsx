import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useClients, useTeamMembers } from "@/features/data/queries";
import { usePmAllChildTasks, usePmTaskById, usePmTasks, useUpdatePmTask } from "../hooks/use-pm-data";
import { usePeriodicStages } from "../hooks/use-periodic-stages";
import { getStageBadgeFor } from "../lib/stage-badge";
import { addDays, isoOf, moveUpdates, searchTargets, targetCandidates, tasksByDay, weekDays, weekStartOf } from "../lib/move-subtask-targets";
import type { PmTask } from "../pm-types";
import { PmCreateTaskDialog } from "./PmCreateTaskDialog";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WEEKDAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const ALL = "all";

function formatDay(iso: string | null) {
  if (!iso) return "Sem prazo";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentTask: PmTask;
  subtasks: PmTask[];
  onMoved?: () => void;
}

export function PmMoveSubtaskDialog({ open, onOpenChange, parentTask, subtasks, onMoved }: Props) {
  const tasksQ = usePmTasks(open);
  const childrenQ = usePmAllChildTasks(open);
  const periodicQ = usePeriodicStages();
  const clientsQ = useClients();
  const teamQ = useTeamMembers();
  const updateTask = useUpdatePmTask();

  const [weekStart, setWeekStart] = useState(() => weekStartOf(new Date()));
  const [query, setQuery] = useState("");
  const [clientId, setClientId] = useState(ALL);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  // dia em que a tarefa nova nasce (o + de cada coluna); sem dia, o prazo fica como o fluxo definir
  const [createDate, setCreateDate] = useState<string | null>(null);
  const createdQ = usePmTaskById(createdId);

  useEffect(() => {
    if (!open) return;
    setWeekStart(weekStartOf(parentTask.due_date ? new Date(`${parentTask.due_date}T00:00:00`) : new Date()));
    setQuery("");
    setClientId(ALL);
    setTargetId(null);
    setCreatedId(null);
    setCreateOpen(false);
    setCreateDate(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const clientOptions = useMemo(() => (clientsQ.data ?? []).map((c) => ({ id: c.id, name: c.name })), [clientsQ.data]);
  const memberOptions = useMemo(() => (teamQ.data ?? []).map((m) => ({ id: m.user_id, name: m.display_name, avatar: m.avatar_url ?? undefined })), [teamQ.data]);
  const membersMap = useMemo(() => Object.fromEntries(memberOptions.map((m) => [m.id, { name: m.name, avatar: m.avatar }])), [memberOptions]);

  const clientName = useMemo(() => new Map((clientsQ.data ?? []).map((c) => [c.id, c.name])), [clientsQ.data]);
  const memberById = useMemo(() => new Map((teamQ.data ?? []).map((m) => [m.user_id, m])), [teamQ.data]);
  const childrenByParent = useMemo(() => {
    const map = new Map<string, PmTask[]>();
    for (const c of childrenQ.data ?? []) {
      if (!c.parent_task_id) continue;
      map.set(c.parent_task_id, [...(map.get(c.parent_task_id) ?? []), c]);
    }
    return map;
  }, [childrenQ.data]);

  const candidates = useMemo(
    () => targetCandidates(tasksQ.data ?? [], { excludeId: parentTask.id, clientId: clientId === ALL ? null : clientId }),
    [tasksQ.data, parentTask.id, clientId],
  );
  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const byDay = useMemo(() => tasksByDay(candidates, days), [candidates, days]);
  const found = useMemo(() => searchTargets(candidates, query), [candidates, query]);
  const searching = query.trim().length > 0;

  const todayIso = isoOf(new Date());
  const shownMonth = addDays(weekStart, 3);
  const years = useMemo(() => {
    const y = new Date().getFullYear();
    return [y - 1, y, y + 1, y + 2];
  }, []);
  const rangeLabel = `${days[0].date.getDate()} a ${days[6].date.getDate()} de ${MONTHS[days[6].date.getMonth()].toLowerCase()}`;

  const created = createdQ.data && createdQ.data.id === createdId ? createdQ.data : null;
  const target = candidates.find((t) => t.id === targetId) ?? (created && created.id === targetId ? created : null);
  const createdOutOfView = !!created && target?.id === created.id && !days.some((d) => d.iso === created.due_date);

  const openCreate = (iso: string | null) => {
    setCreateDate(iso);
    setCreateOpen(true);
  };

  const onCreated = (id: string) => {
    if (createDate) {
      updateTask.mutate({ id, due_date: createDate });
      setWeekStart(weekStartOf(new Date(`${createDate}T00:00:00`)));
    }
    setCreatedId(id);
    setTargetId(id);
    setQuery("");
  };

  useEffect(() => {
    if (created?.due_date) setWeekStart(weekStartOf(new Date(`${created.due_date}T00:00:00`)));
  }, [created?.id, created?.due_date]);
  const many = subtasks.length > 1;
  const subtitle = many ? `${subtasks.length} subtarefas` : `“${subtasks[0]?.title ?? ""}”`;

  const confirm = async () => {
    if (!target || saving) return;
    setSaving(true);
    try {
      for (const sub of subtasks) {
        await updateTask.mutateAsync({ id: sub.id, ...moveUpdates(sub, target) });
      }
      toast.success(`${many ? `${subtasks.length} subtarefas movidas` : "Subtarefa movida"} para “${target.title}”`);
      onOpenChange(false);
      onMoved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível mover");
    } finally {
      setSaving(false);
    }
  };

  const card = (t: PmTask, showDate: boolean) => {
    const badge = getStageBadgeFor(t, childrenByParent.get(t.id) ?? [], periodicQ.data ?? []);
    const member = t.assignee_id ? memberById.get(t.assignee_id) : undefined;
    const on = t.id === targetId;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => setTargetId(t.id)}
        className={cn(
          "w-full rounded-xl border p-2 text-left shadow-[0_1px_3px_0_hsl(var(--foreground)/0.06)] transition-all hover:-translate-y-0.5",
          on ? "border-2 border-sidebar bg-sidebar/10" : "border-border/30 bg-card/60 hover:bg-card",
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className={cn("inline-flex h-5 items-center rounded-md px-2 text-[9px] font-bold tracking-wide text-white", badge.bg)} style={badge.style}>
            {badge.abbr}
          </span>
          {on ? <Check className="h-4 w-4 text-sidebar" /> : null}
        </div>
        {t.is_extra_demand ? <Badge variant="secondary" className="mt-1 h-4 gap-0.5 rounded-md px-1.5 text-[8px]">★ Extra</Badge> : null}
        <div className="mt-2 flex items-center gap-2">
          <UserAvatar avatarUrl={member?.avatar_url ?? undefined} name={member?.display_name} className="h-7 w-7 shrink-0" fallbackClassName="text-[8px] font-bold" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{clientName.get(t.client_id) ?? "—"}</p>
            <p className="truncate text-xs text-muted-foreground">{member?.display_name ?? "Sem responsável"}</p>
          </div>
        </div>
        <p className="mt-1.5 truncate text-[11px] text-muted-foreground" title={t.title}>
          {showDate ? `${formatDay(t.due_date)} · ` : ""}{t.title}
        </p>
      </button>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="z-[200] w-[96vw] max-w-6xl grid-cols-[minmax(0,1fr)] overflow-hidden">
        <DialogHeader>
          <DialogTitle className="truncate">Mover {subtitle} para…</DialogTitle>
          <DialogDescription>Escolha a tarefa que vai receber {many ? "as subtarefas" : "a subtarefa"}, do jeito que aparece na Agenda.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar tarefa..." className="pl-8" />
          </div>
          <Select value={clientId} onValueChange={setClientId}>
            <SelectTrigger className="w-[190px]"><SelectValue placeholder="Todos os clientes" /></SelectTrigger>
            <SelectContent className="z-[250]">
              <SelectItem value={ALL}>Todos os clientes</SelectItem>
              {(clientsQ.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" className="h-9 gap-1" onClick={() => openCreate(null)}>
            <Plus className="h-4 w-4" /> Nova tarefa
          </Button>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setWeekStart((w) => addDays(w, -7))} aria-label="Semana anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" className="h-9" onClick={() => setWeekStart(weekStartOf(new Date()))}>Hoje</Button>
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setWeekStart((w) => addDays(w, 7))} aria-label="Próxima semana">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Select value={String(shownMonth.getMonth() + 1)} onValueChange={(v) => setWeekStart(weekStartOf(new Date(shownMonth.getFullYear(), Number(v) - 1, 1)))}>
            <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent className="z-[250]">{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={String(shownMonth.getFullYear())} onValueChange={(v) => setWeekStart(weekStartOf(new Date(Number(v), shownMonth.getMonth(), 1)))}>
            <SelectTrigger className="w-[90px]"><SelectValue /></SelectTrigger>
            <SelectContent className="z-[250]">{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        {createdOutOfView && created ? (
          <div className="max-w-sm">
            <p className="mb-1 text-xs text-muted-foreground">Tarefa nova, escolhida como destino</p>
            {card(created, false)}
          </div>
        ) : null}

        {tasksQ.isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Carregando…</p> : null}

        {!tasksQ.isLoading && searching ? (
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Resultados da busca ({found.length})</p>
            {found.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma tarefa encontrada.</p>
            ) : (
              <div className="grid max-h-[26rem] grid-cols-2 gap-2 overflow-y-auto pr-1 md:grid-cols-3 lg:grid-cols-4">
                {found.map((t) => card(t, true))}
              </div>
            )}
          </div>
        ) : null}

        {!tasksQ.isLoading && !searching ? (
          <div>
            <p className="mb-2 text-xs text-muted-foreground">{rangeLabel} · role para o lado para ver os outros dias</p>
            <div className="overflow-x-auto pb-1">
              <div className="grid min-w-[1040px] grid-cols-7 gap-2">
                {days.map(({ date, iso }) => {
                  const list = byDay.get(iso) ?? [];
                  const isToday = iso === todayIso;
                  return (
                    <div key={iso} className={cn("rounded-xl border p-2", isToday ? "border-sidebar/60" : "border-border/40")}>
                      <div className="mb-2 flex items-baseline justify-between gap-1">
                        <p className="text-sm">
                          <span className={cn("text-lg font-bold", isToday && "text-sidebar")}>{date.getDate()}</span>{" "}
                          <span className={cn("text-xs text-muted-foreground", isToday && "text-sidebar")}>{WEEKDAY_NAMES[date.getDay()]}</span>
                        </p>
                        <span className="flex items-center gap-1">
                          {list.length > 0 ? <span className="text-[10px] text-muted-foreground">{list.length}</span> : null}
                          <button
                            type="button"
                            onClick={() => openCreate(iso)}
                            className="grid h-5 w-5 place-items-center rounded-md text-muted-foreground transition hover:bg-sidebar/10 hover:text-sidebar"
                            title="Nova tarefa neste dia"
                            aria-label={`Nova tarefa em ${formatDay(iso)}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </div>
                      <div className="flex max-h-[22rem] min-h-[6rem] flex-col gap-1.5 overflow-y-auto">
                        {list.length === 0 ? <p className="py-4 text-center text-xs text-muted-foreground">Sem tarefas</p> : list.map((t) => card(t, false))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={confirm} disabled={!target || saving}>{saving ? "Movendo…" : "Mover para cá"}</Button>
        </DialogFooter>
      </DialogContent>
      <PmCreateTaskDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        clients={clientOptions}
        members={memberOptions}
        membersMap={membersMap}
        onCreated={onCreated}
        layered
        dateHint={createDate ? `Prazo: ${formatDay(createDate)}` : undefined}
      />
    </Dialog>
  );
}
