import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useTeamMembers } from "@/features/data/queries";
import { AgendaQuickCreateDialog } from "@/features/gestao/components/AgendaQuickCreateDialog";
import { PmPlanningSubtasks } from "@/features/gestao/components/PmPlanningSubtasks";
import { usePmChildTasks, usePmTasks } from "@/features/gestao/hooks/use-pm-data";
import { monthKey, monthLabel } from "@/features/gestao/lib/content-month";
import { useMonthPlan } from "../hooks/use-month-plan";
import { canCreatePlanning, isFilled, planMonthOfTask, shiftMonth } from "../lib/month-plan";
import { MonthPlanGate } from "./MonthPlanGate";

const openTask = (taskId: string) => window.dispatchEvent(new CustomEvent("uau:open-task", { detail: { taskId } }));

/** Aba Planejamento do cliente: o plano do mês em cima e o mesmo planejamento que aparece na Agenda embaixo. */
export function PlanningTab({ clientId, clientName, month, onMonthChange }: {
  clientId: string; clientName: string; month: string; onMonthChange: (month: string) => void;
}) {
  const tasksQ = usePmTasks();
  // pode haver mais de um planejamento no mesmo mês (demandas separadas): mostra todos
  const tasks = useMemo(
    () => (tasksQ.data ?? []).filter(
      (t) => t.client_id === clientId && !t.is_extra_demand && !t.periodic_stage_key && / - Planejamento - /.test(t.title) && planMonthOfTask(t) === month,
    ),
    [tasksQ.data, clientId, month],
  );

  const membersQ = useTeamMembers();
  const membersMap = useMemo(
    () => Object.fromEntries((membersQ.data ?? []).map((m) => [m.user_id, { name: m.display_name, avatar: m.avatar_url ?? undefined }])),
    [membersQ.data],
  );
  const members = useMemo(() => (membersQ.data ?? []).map((m) => ({ id: m.user_id, name: m.display_name })), [membersQ.data]);

  const [creating, setCreating] = useState(false);
  const label = monthLabel(month);

  // a aba abre no mês que está sendo planejado; a meta do mês que está rodando fica a um clique
  const today = new Date();
  const runningMonth = monthKey(today.getFullYear(), today.getMonth());
  const runningPlan = useMonthPlan(clientId, runningMonth).data;
  const hasGoals = (p: typeof runningPlan) => isFilled(p) && Object.keys(p?.targets ?? {}).length > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => onMonthChange(shiftMonth(month, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h3 className="min-w-[12rem] text-center text-base font-semibold">{label}</h3>
        <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => onMonthChange(shiftMonth(month, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        {month !== runningMonth && hasGoals(runningPlan) && (
          <Button variant="ghost" size="sm" className="ml-auto text-xs" onClick={() => onMonthChange(runningMonth)}>
            Ver a meta de {monthLabel(runningMonth).split(" ")[0].toLowerCase()}, em andamento
          </Button>
        )}
      </div>

      <MonthPlanGate clientId={clientId} clientName={clientName} month={month} always side>
        {(locked) => (
          <div className="space-y-3">
            {tasksQ.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando o planejamento...</p>
            ) : tasks.length === 0 ? (
              <div className="space-y-3 rounded-2xl border border-dashed border-border/50 p-10 text-center">
                <p className="text-sm text-muted-foreground">
                  Ainda não há planejamento de {label.toLowerCase()} para {clientName}.
                </p>
                {canCreatePlanning(month) && (
                  <>
                    <Button size="sm" className="gap-1.5 rounded-full" disabled={locked} onClick={() => setCreating(true)}>
                      <Plus className="h-3.5 w-3.5" /> Criar planejamento
                    </Button>
                    {locked && <p className="text-xs text-muted-foreground">Defina o plano do mês para liberar.</p>}
                  </>
                )}
              </div>
            ) : (
              tasks.map((task) => (
                <PlanningCard key={task.id} task={task} membersMap={membersMap} members={members} locked={locked} />
              ))
            )}
          </div>
        )}
      </MonthPlanGate>

      {creating && (
        <AgendaQuickCreateDialog
          open
          onClose={() => setCreating(false)}
          clients={[{ id: clientId, name: clientName }]}
          members={members}
          preset={{ clientId, stage: "planejamento", monthRef: month.slice(5, 7) }}
        />
      )}
    </div>
  );
}

type Task = NonNullable<ReturnType<typeof usePmTasks>["data"]>[number];

function PlanningCard({ task, membersMap, members, locked }: {
  task: Task; membersMap: Record<string, { name: string; avatar?: string }>; members: { id: string; name: string }[]; locked: boolean;
}) {
  const childrenQ = usePmChildTasks(task.id);
  const owner = task.assignee_id ? membersMap[task.assignee_id]?.name : null;
  const due = task.due_date ? new Date(`${task.due_date.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : null;
  // planejamento já concluído fica só para consulta, como na tarefa
  const readOnly = task.status_global === "concluido" && task.stage_current !== "entrega";

  return (
    <div className="space-y-3 rounded-2xl border border-border/40 bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{task.title}</p>
          <p className="text-xs text-muted-foreground">{[owner, due && `entrega ${due}`].filter(Boolean).join(" · ")}</p>
        </div>
        <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => openTask(task.id)}>
          <ExternalLink className="h-3.5 w-3.5" /> Abrir tarefa
        </Button>
      </div>
      {childrenQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando os conteúdos...</p>
      ) : (
        <PmPlanningSubtasks
          parentTask={task}
          childTasks={childrenQ.data ?? []}
          membersMap={membersMap}
          members={members}
          onSelectSubtask={(sub) => openTask(sub.id)}
          sectionTitle="Conteúdos do mês"
          readOnly={readOnly}
          addLocked={locked}
        />
      )}
    </div>
  );
}
