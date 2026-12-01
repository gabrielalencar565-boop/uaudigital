import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Trash2, ExternalLink, ArrowUpRight, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";

import { supabase } from "@/integrations/supabase/client";
import type { TaskAssigneeRow } from "@/features/data/task-assignees-queries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { TeamMemberRow } from "@/features/data/queries";
import { STAGES, type StageKey } from "@/lib/uau";
import { catalogStageLabel } from "@/features/gestao/pm-constants";
import { STAGE_BADGE_CLASS } from "@/features/agenda/components/AgendaWeekTaskItem";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { usePmTasks } from "@/features/gestao/hooks/use-pm-data";
import { PmTaskDetailDialog } from "@/features/gestao/components/PmTaskDetailDialog";
import { openTaskInCalendario } from "@/features/calendario/open-in-calendario";  
import { useTeamMembers } from "@/features/data/queries";
import { useQuery as useQ } from "@tanstack/react-query";
import { useRole } from "@/hooks/use-role";
import type { PmTask } from "@/features/gestao/pm-types";
import { normalizePmTagStageKey } from "@/features/gestao/utils/normalize-pm-tag-stage";
import { getPendingAppeal, setPendingAppeal, subscribePendingAppeal } from "@/lib/pending-appeal-store";
import { scoreMonthFilter } from "../lib/score-month";
import { dependsOnSubtasks, planOverrides, stageGroupOf, type PointChange } from "../lib/override-group";

type TaskForReport = {
  id: string;
  title: string | null;
  due_date: string;
  status: "pendente" | "em_andamento" | "concluido";
  completed_at: string | null;
  assigned_user_id: string;
  client_id: string;
  stage: StageKey;
  is_extra_demand: boolean;
  quantity: number;
  point_value: number | null;
  late_penalty_value: number | null;
  description: string | null;
  client?: { name: string } | null;
};

type OverrideRow = {
  task_id: string;
  override_points: number;
  reason: string | null;
};

type ScoringConfigRow = {
  stage: string;
  label: string | null;
  base_points: number;
  late_penalty: number;
  uses_quantity: boolean;
  extra_demand_multiplier: number;
};

/** Extract pm_task_id from task description like pm:<uuid>:<stage>:<user> */
function extractPmTaskId(description: string | null): string | null {
  if (!description || !description.startsWith("pm:")) return null;
  const parts = description.split(":");
  if (parts.length >= 3) return parts[1];
  return null;
}

/** Default badge style for periodic/custom stages that have no STAGE_BADGE_CLASS entry */
const PERIODIC_BADGE_STYLE = { bg: "bg-black dark:bg-white/10", fg: "text-white dark:text-white" };

function getStageBadgeStyle(task: Pick<TaskForReport, "description" | "stage">) {
  const stageKey = getReportStageKey(task);
  if (stageKey.startsWith("custom_")) return PERIODIC_BADGE_STYLE;
  return STAGE_BADGE_CLASS[task.stage] ?? PERIODIC_BADGE_STYLE;
}

function getReportStageKey(task: Pick<TaskForReport, "description" | "stage">): string {
  if (!task.description?.startsWith("pm:")) return task.stage;
  const parts = task.description.split(":");
  return parts[2] || task.stage;
}

function getReportStageLabel(stageKey: string, configMap: Map<string, ScoringConfigRow>) {
  return catalogStageLabel(stageKey, configMap.get(stageKey)?.label ?? stageKey.replace(/^custom_/, "").replace(/_/g, " "));
}

function yyyymm(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function getLastDayOfMonth(year: number, month: number) {
  // Cria uma data no dia 0 do próximo mês, que é o último dia do mês atual
  return new Date(year, month, 0).getDate();
}

function isOnTime(task: TaskForReport) {
  if (task.status !== "concluido" || !task.completed_at) return null;
  const completedSP = new Date(task.completed_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return completedSP <= task.due_date;
}

function calcPoints(task: TaskForReport, configMap: Map<string, ScoringConfigRow>, year: number, month: number, pmTagsMap?: Map<string, string[]>): number {
  const onTime = isOnTime(task);
  if (onTime === null) return 0;

  // Legacy scoring for months before April 2026
  const useOld = year < 2026 || (year === 2026 && month < 3);
  if (useOld) {
    if (task.stage === "pdf" || task.stage === "agendamento") return 0;
    return onTime ? 1 : -1;
  }

  const cfg = configMap.get(getReportStageKey(task));
  if (!onTime) {
    if (task.late_penalty_value != null) return task.late_penalty_value;

    let penalty = cfg?.late_penalty ?? -1;
    const pmId = extractPmTaskId(task.description);
    if (pmId && pmTagsMap) {
      const tags = pmTagsMap.get(pmId);
      if (tags) {
        for (const tag of tags) {
          const tagName = tag.split(":")[0];
          const tagKey = normalizePmTagStageKey(tagName);
          const tagCfg = configMap.get(tagKey);
          if (tagCfg) penalty += tagCfg.late_penalty;
        }
      }
    }
    return penalty;
  }

  // On-time scoring — use snapshot if available
  if (task.point_value != null) return task.point_value;
  if (!cfg) return 1;

  let pts = cfg.base_points;
  if (cfg.uses_quantity) {
    pts *= (task.quantity ?? 1);
    if (task.is_extra_demand) pts *= cfg.extra_demand_multiplier;
  }
  return pts;
}

/** Calculate the points a task WOULD earn if delivered on time (for exception dropdown) */
function calcExpectedPoints(task: TaskForReport, configMap: Map<string, ScoringConfigRow>, pmTagsMap?: Map<string, string[]>): number {
  // If there's a snapshot, use it (reflects tag-based scoring already computed)
  if (task.point_value != null && task.point_value > 0) return task.point_value;

  const cfg = configMap.get(getReportStageKey(task));
  if (!cfg) return 1;

  let pts = cfg.base_points;

  // For tag-based stages (design, edicao_videos), sum tag points from pm_tasks
  const pmId = extractPmTaskId(task.description);
  if (pmId && pmTagsMap) {
    const tags = pmTagsMap.get(pmId);
    if (tags && tags.length > 0) {
      let tagSum = 0;
      for (const tag of tags) {
        const tagName = tag.split(":")[0];
        const tagKey = normalizePmTagStageKey(tagName);
        const tagCfg = configMap.get(tagKey);
        if (tagCfg) tagSum += tagCfg.base_points;
      }
      if (tagSum > 0) pts = tagSum;
    }
  }

  if (cfg.uses_quantity) {
    pts *= (task.quantity ?? 1);
    if (task.is_extra_demand) {
      const mult = cfg.extra_demand_multiplier > 0 ? cfg.extra_demand_multiplier : 1;
      pts *= mult;
    }
  }

  return pts;
}

export function AdminDeadlineReport({
  year,
  month,
  team,
  currentUserId,
}: {
  year: number;
  month: number;
  team: TeamMemberRow[];
  currentUserId: string;
}) {
  const qc = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string>(team[0]?.user_id ?? "");
  const [detailTask, setDetailTask] = useState<TaskForReport | null>(null);
  const [pmTaskToOpen, setPmTaskToOpen] = useState<PmTask | null>(null);
  const [customInputTaskId, setCustomInputTaskId] = useState<string | null>(null);
  const [customInputValue, setCustomInputValue] = useState("");
  const [pendingAppealOpen, setPendingAppealOpen] = useState<{ pmTaskId: string; userId: string } | null>(null);

  const pmTasksQ = usePmTasks(); 
  const teamMembersQ = useTeamMembers();
  const role = useRole();

  const clientsQ = useQ({
    queryKey: ["clients_map_perf"],
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, name");
      return data ?? [];
    },
  });

  const clientsMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of clientsQ.data ?? []) map[c.id] = c.name;
    return map;
  }, [clientsQ.data]);

  const membersMap = useMemo(() => {
    const map: Record<string, { name: string; avatar?: string }> = {};
    for (const m of teamMembersQ.data ?? []) {
      map[m.user_id] = { name: m.display_name, avatar: m.avatar_url ?? undefined };
    }
    return map;
  }, [teamMembersQ.data]);

  const membersList = useMemo(() => {
    return (teamMembersQ.data ?? []).map(m => ({ id: m.user_id, name: m.display_name }));
  }, [teamMembersQ.data]);

  const tasksQ = useQuery({
    queryKey: ["deadline_report_tasks", year, month],
    queryFn: async (): Promise<TaskForReport[]> => {
      const start = `${yyyymm(year, month)}-01`;
      const lastDay = getLastDayOfMonth(year, month);
      const end = `${yyyymm(year, month)}-${String(lastDay).padStart(2, "0")}`;
      const { data, error } = await supabase
        .from("tasks")
        .select("id,title,due_date,status,completed_at,assigned_user_id,client_id,stage,is_extra_demand,quantity,point_value,late_penalty_value,description,client:clients(name)")
        .is("deleted_at", null)
        .or(scoreMonthFilter(start, end))
        .order("due_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as any;
    },
  });

  const assigneesQ = useQuery({
    enabled: (tasksQ.data?.length ?? 0) > 0,
    queryKey: ["deadline_report_assignees", year, month],
    queryFn: async (): Promise<TaskAssigneeRow[]> => {
      const ids = (tasksQ.data ?? []).map((t) => t.id);
      const { data, error } = await supabase
        .from("task_assignees")
        .select("id, task_id, user_id, added_by, created_at")
        .in("task_id", ids);
      if (error) throw error;
      return (data ?? []) as TaskAssigneeRow[];
    },
  });

  // Map task_id -> list of user_ids assigned
  const assigneesByTask = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of assigneesQ.data ?? []) {
      const list = map.get(a.task_id) ?? [];
      list.push(a.user_id);
      map.set(a.task_id, list);
    }
    return map;
  }, [assigneesQ.data]);

  // Returns all user_ids associated with a task (always includes assigned_user_id + any task_assignees)
  function getTaskUserIds(task: TaskForReport): string[] {
    const assignees = assigneesByTask.get(task.id);
    const ids = new Set<string>([task.assigned_user_id]);
    if (assignees) assignees.forEach(a => ids.add(a));
    return Array.from(ids);
  }

  const overridesQ = useQuery({
    enabled: (tasksQ.data?.length ?? 0) > 0,
    queryKey: ["deadline_report_overrides", year, month],
    queryFn: async (): Promise<OverrideRow[]> => {
      const ids = (tasksQ.data ?? []).map((t) => t.id);
      const { data, error } = await supabase
        .from("task_deadline_overrides")
        .select("task_id,override_points,reason")
        .in("task_id", ids);
      if (error) throw error;
      return (data ?? []) as OverrideRow[];
    },
  });

  const appealsQ = useQuery({
    enabled: (tasksQ.data?.length ?? 0) > 0,
    queryKey: ["deadline_report_appeals", year, month],
    queryFn: async () => {
      const legacyIds = (tasksQ.data ?? []).map((t) => t.id);
      const pmIds = (tasksQ.data ?? [])
        .map((t) => extractPmTaskId(t.description))
        .filter(Boolean) as string[];
      const allIds = Array.from(new Set([...legacyIds, ...pmIds]));
      if (allIds.length === 0) return [];
      const { data, error } = await supabase
        .from("task_appeals")
        .select("id, task_id, user_id, reason, status, review_note, reviewed_at, reviewed_by, created_at")
        .in("task_id", allIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const appealsByTaskUser = useMemo(() => {
    // Index appeals by both legacy tasks.id::user and pm_task_id::user so lookups work
    // regardless of which id the appeal was saved under (LateAppealDialog passes pm_task_id).
    // A single pm_task_id may correspond to MULTIPLE legacy mirror rows (one per assignee
    // and/or split subtask). Map the appeal onto every matching mirror row so the badge
    // shows on all relevant rows in the report — not just an arbitrary last one.
    const map = new Map<string, any>();
    const tasksById = new Map((tasksQ.data ?? []).map((t) => [t.id, t] as const));
    const tasksByPmId = new Map<string, TaskForReport[]>();
    for (const t of tasksQ.data ?? []) {
      const pmId = extractPmTaskId(t.description);
      if (pmId) {
        const list = tasksByPmId.get(pmId) ?? [];
        list.push(t);
        tasksByPmId.set(pmId, list);
      }
    }
    for (const a of (appealsQ.data ?? []) as any[]) {
      map.set(`${a.task_id}::${a.user_id}`, a);
      const asLegacy = tasksById.get(a.task_id);
      if (asLegacy) {
        const pmId = extractPmTaskId(asLegacy.description);
        if (pmId) map.set(`${pmId}::${a.user_id}`, a);
      }
      const asPmList = tasksByPmId.get(a.task_id) ?? [];
      for (const asPm of asPmList) {
        map.set(`${asPm.id}::${a.user_id}`, a);
      }
    }
    return map;
  }, [appealsQ.data, tasksQ.data]);


  const scoringConfigQ = useQuery({
    queryKey: ["scoring_config"],
    queryFn: async (): Promise<ScoringConfigRow[]> => {
      const { data, error } = await supabase
        .from("scoring_config")
        .select("stage, label, base_points, late_penalty, uses_quantity, extra_demand_multiplier");
      if (error) throw error;
      return (data ?? []) as ScoringConfigRow[];
    },
  });

  const scoringConfigMap = useMemo(
    () => new Map((scoringConfigQ.data ?? []).map((c) => [c.stage, c])),
    [scoringConfigQ.data],
  );

  // Fetch pm_tasks tags to compute tag-based late penalties
  const pmTagsQ = useQuery({
    enabled: (tasksQ.data?.length ?? 0) > 0,
    queryKey: ["pm_tasks_tags_for_report", year, month],
    queryFn: async () => {
      // Extract all pm_task_ids from task descriptions
      const pmIds = (tasksQ.data ?? [])
        .map((t) => extractPmTaskId(t.description))
        .filter(Boolean) as string[];
      if (pmIds.length === 0) return [] as { id: string; tags: string[] | null }[];
      const { data, error } = await supabase
        .from("pm_tasks")
        .select("id, tags")
        .in("id", pmIds);
      if (error) throw error;
      return (data ?? []) as { id: string; tags: string[] | null }[];
    },
  });

  const pmTagsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const pt of pmTagsQ.data ?? []) {
      if (pt.tags && pt.tags.length > 0) map.set(pt.id, pt.tags);
    }
    return map;
  }, [pmTagsQ.data]);

  const overrideByTaskId = useMemo(
    () => new Map((overridesQ.data ?? []).map((o) => [o.task_id, o])),
    [overridesQ.data],
  );

  const teamById = useMemo(() => new Map(team.map((m) => [m.user_id, m])), [team]);

  const summary = useMemo(() => {
    const base = team.map((m) => ({
      user_id: m.user_id,
      name: m.display_name,
      onTime: 0,
      late: 0,
      total: 0,
    }));
    const byUser = new Map(base.map((b) => [b.user_id, b]));

    for (const t of tasksQ.data ?? []) {
      if (t.status !== "concluido") continue;

      const userIds = getTaskUserIds(t);
      const override = overrideByTaskId.get(t.id);
      const pts = override ? override.override_points : calcPoints(t, scoringConfigMap, year, month, pmTagsMap);
      const onTime = isOnTime(t);

      for (const uid of userIds) {
        const s = byUser.get(uid);
        if (!s) continue;
        if (onTime === true) s.onTime += 1;
        if (onTime === false) s.late += 1;
        s.total += pts;
      }
    }

    return Array.from(byUser.values()).sort((a, b) => b.total - a.total);
  }, [team, tasksQ.data, overrideByTaskId, assigneesByTask, scoringConfigMap, pmTagsMap]);

  // Auto-recompute: compare report totals with stored performance_scores.metas_prazos
  const storedScoresQ = useQuery({
    queryKey: ["performance_scores_metas", year, month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("performance_scores")
        .select("user_id, metas_prazos")
        .eq("year", year)
        .eq("month", month);
      if (error) throw error;
      return data ?? [];
    },
  });

  const recomputedRef = useRef(false);
  useEffect(() => { recomputedRef.current = false; }, [year, month]);
  useEffect(() => {
    if (recomputedRef.current) return;
    if (!storedScoresQ.data || !summary.length || tasksQ.isLoading || scoringConfigQ.isLoading) return;

    const storedMap = new Map((storedScoresQ.data ?? []).map(s => [s.user_id, s.metas_prazos]));
    const mismatches: { userId: string }[] = [];

    for (const s of summary) {
      const stored = storedMap.get(s.user_id) ?? 0;
      if (stored !== s.total) {
        mismatches.push({ userId: s.user_id });
      }
    }

    if (mismatches.length === 0) return;
    recomputedRef.current = true;

    (async () => {
      for (const { userId } of mismatches) {
        try {
          await supabase.rpc("recompute_metas_prazos", {
            _user_id: userId,
            _year: year,
            _month: month,
          });
        } catch (e) {
          console.error("Auto-recompute failed for", userId, e);
        }
      }
      qc.invalidateQueries({ queryKey: ["performance_scores"] });
      qc.invalidateQueries({ queryKey: ["performance_scores_metas", year, month] });
    })();
  }, [storedScoresQ.data, summary, tasksQ.isLoading, scoringConfigQ.isLoading]);

  // Auto-resync tasks with old description format (no user suffix) — stale data from before multi-assignee fix
  const resyncedRef = useRef(false);
  useEffect(() => { resyncedRef.current = false; }, [year, month]);
  useEffect(() => {
    if (resyncedRef.current) return;
    if (!tasksQ.data || tasksQ.isLoading) return;

    // Find tasks with old format: "pm:<uuid>:<stage>" (exactly 3 parts, no user suffix)
    const stale = (tasksQ.data ?? []).filter((t) => {
      if (!t.description || !t.description.startsWith("pm:")) return false;
      const parts = t.description.split(":");
      return parts.length === 3; // old format without user_id suffix
    });

    if (stale.length === 0) return;
    resyncedRef.current = true;

    (async () => {
      for (const t of stale) {
        const parts = t.description!.split(":");
        const pmTaskId = parts[1];
        const stage = parts[2];
        try {
          await supabase.rpc("pm_resync_correction", {
            _pm_task_id: pmTaskId,
            _completed_stage: stage,
          });
        } catch (e) {
          console.error("Auto-resync failed for", pmTaskId, stage, e);
        }
      }
      qc.invalidateQueries({ queryKey: ["deadline_report_tasks", year, month] });
      qc.invalidateQueries({ queryKey: ["deadline_report_assignees", year, month] });
      qc.invalidateQueries({ queryKey: ["performance_scores"] });
      qc.invalidateQueries({ queryKey: ["performance_scores_metas", year, month] });
    })();
  }, [tasksQ.data, tasksQ.isLoading]);

  // Listen for "open appeal review" requests coming from the notifications bell.
  // Uses both a shared store (survives across component mounts) and the legacy
  // CustomEvent (for callers already mounted). The store makes it work even when
  // the bell click happens *before* this component mounts (e.g. tab switch).
  useEffect(() => {
    const applyPending = (p: { pmTaskId: string; userId: string } | null) => {
      if (!p) return;
      setPendingAppealOpen({ pmTaskId: p.pmTaskId, userId: p.userId });
      setSelectedUserId(p.userId);
    };
    // Consume any pending appeal set before we mounted.
    applyPending(getPendingAppeal());
    const unsub = subscribePendingAppeal(applyPending);

    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { pmTaskId?: string; userId?: string } | undefined;
      if (!detail?.pmTaskId || !detail.userId) return;
      setPendingAppealOpen({ pmTaskId: detail.pmTaskId, userId: detail.userId });
      setSelectedUserId(detail.userId);
    };
    window.addEventListener("open-appeal-review", handler);
    return () => {
      unsub();
      window.removeEventListener("open-appeal-review", handler);
    };
  }, []);

  // Resolve the pending appeal once tasks are loaded — find the matching task and open the detail dialog.
  useEffect(() => {
    if (!pendingAppealOpen) return;
    if (!tasksQ.data) return;
    const match = (tasksQ.data ?? []).find((t) => {
      if (t.id === pendingAppealOpen.pmTaskId) return true;
      return extractPmTaskId(t.description) === pendingAppealOpen.pmTaskId;
    });
    if (match) {
      setDetailTask(match);
      setPendingAppealOpen(null);
      setPendingAppeal(null);
    }
  }, [pendingAppealOpen, tasksQ.data]);

  const userTasks = useMemo(() => {
    return (tasksQ.data ?? [])
      .filter((t) => {
        if (t.status !== "concluido") return false;
        const userIds = getTaskUserIds(t);
        return userIds.includes(selectedUserId);
      })
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [tasksQ.data, selectedUserId, assigneesByTask]);

  const handleOpenPmTask = (task: TaskForReport) => {
    const pmId = extractPmTaskId(task.description);
    if (!pmId) return;
    const pmTask = (pmTasksQ.data ?? []).find(t => t.id === pmId);
    if (pmTask) {
      setPmTaskToOpen(pmTask);
      setDetailTask(null);
    }
  };

  /** Aplica a mudança a todos os marcados na tarefa (mesma etapa) e recalcula os pontos de cada um. */
  const applyPointChange = async (taskId: string, change: PointChange) => {
    const target = (tasksQ.data ?? []).find((t) => t.id === taskId);
    if (!target) throw new Error("Tarefa não encontrada no relatório");

    const group = stageGroupOf(target.description);
    let rows: TaskForReport[] = [target];
    if (group) {
      const { data, error } = await supabase
        .from("tasks")
        .select("id,title,due_date,status,completed_at,assigned_user_id,client_id,stage,is_extra_demand,quantity,point_value,late_penalty_value,description")
        .like("description", `pm:${group.pmTaskId}:%`)
        .is("deleted_at", null);
      if (error) throw error;
      rows = ((data ?? []) as any as TaskForReport[]).filter((t) => stageGroupOf(t.description)?.stageKey === group.stageKey);
    }

    const stageKey = getReportStageKey(target);
    const bySubtasks = dependsOnSubtasks(stageKey, scoringConfigMap.get(stageKey)?.uses_quantity);
    const plan = planOverrides(target, rows, change, {
      bySubtasks,
      // por subtarefas vale o que já foi calculado para a pessoa, mesmo que seja zero
      expectedFor: (row) => (bySubtasks && row.point_value != null ? row.point_value : calcExpectedPoints(row, scoringConfigMap, pmTagsMap)),
    });

    const removed = plan.filter((p) => p.points === null).map((p) => p.taskId);
    if (removed.length) {
      const { error } = await supabase.from("task_deadline_overrides").delete().in("task_id", removed);
      if (error) throw error;
    }
    const saved = plan.filter((p) => p.points !== null);
    if (saved.length) {
      const { error } = await supabase
        .from("task_deadline_overrides")
        .upsert(
          saved.map((p) => ({ task_id: p.taskId, override_points: p.points as number, created_by: currentUserId })),
          { onConflict: "task_id" },
        );
      if (error) throw error;
    }

    const changedIds = new Set(plan.map((p) => p.taskId));
    const userIds = new Set(rows.filter((r) => changedIds.has(r.id)).map((r) => r.assigned_user_id));
    getTaskUserIds(target).forEach((id) => userIds.add(id));
    await Promise.all(
      Array.from(userIds).map((uid) => supabase.rpc("recompute_metas_prazos", { _user_id: uid, _year: year, _month: month })),
    );
    return changedIds.size;
  };

  const setOverrideMut = useMutation({
    mutationFn: async (input: { taskId: string; value: string }) => {
      if (input.value === "auto") return applyPointChange(input.taskId, { kind: "auto" });

      const points = Number(input.value);
      if (isNaN(points)) throw new Error("Valor inválido");
      const task = (tasksQ.data ?? []).find((t) => t.id === input.taskId);
      const isStagePoints =
        points !== 0 && points !== -1 && !!task && points === calcExpectedPoints(task, scoringConfigMap, pmTagsMap);
      return applyPointChange(input.taskId, isStagePoints ? { kind: "expected" } : { kind: "value", points });
    },
    onSuccess: async (changed) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["deadline_report_overrides", year, month] }),
        qc.invalidateQueries({ queryKey: ["performance_scores"] }),
      ]);
      toast.success(changed > 1 ? `Exceção salva para ${changed} pessoas` : "Exceção salva");
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao salvar"),
  });

  const deleteTaskMut = useMutation({
    mutationFn: async (taskId: string) => {
      const task = (tasksQ.data ?? []).find((t) => t.id === taskId);
      // Soft-delete the task
      const { error } = await supabase
        .from("tasks")
        .update({ deleted_at: new Date().toISOString(), deleted_by: currentUserId })
        .eq("id", taskId);
      if (error) throw error;

      // Remove any override
      await supabase.from("task_deadline_overrides").delete().eq("task_id", taskId);

      // Recompute scores for affected users
      if (task) {
        const userIds = getTaskUserIds(task);
        await Promise.all(
          userIds.map((uid) =>
            supabase.rpc("recompute_metas_prazos", {
              _user_id: uid,
              _year: year,
              _month: month,
            }),
          ),
        );
      }
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["deadline_report_tasks", year, month] }),
        qc.invalidateQueries({ queryKey: ["deadline_report_overrides", year, month] }),
        qc.invalidateQueries({ queryKey: ["performance_scores"] }),
      ]);
      toast.success("Tarefa removida do relatório");
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao apagar tarefa"),
  });

  const reviewAppealMut = useMutation({
    mutationFn: async (input: { appealId: string; taskId: string; userId: string; decision: "aprovado" | "rejeitado"; note?: string }) => {
      const { error } = await supabase
        .from("task_appeals")
        .update({
          status: input.decision,
          reviewed_at: new Date().toISOString(),
          reviewed_by: currentUserId,
          review_note: input.note ?? null,
        })
        .eq("id", input.appealId);
      if (error) throw error;

      // Aprovada: perdoa o atraso e dá os pontos da etapa a todos os marcados na tarefa
      if (input.decision === "aprovado") await applyPointChange(input.taskId, { kind: "expected" });
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["deadline_report_appeals", year, month] }),
        qc.invalidateQueries({ queryKey: ["deadline_report_overrides", year, month] }),
        qc.invalidateQueries({ queryKey: ["performance_scores"] }),
      ]);
      toast.success("Análise registrada");
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao revisar"),
  });


  return (
    <div className="space-y-4">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Relatório — Entregas no prazo x atrasadas</CardTitle>
            <CardDescription>
              Mesmo mês dos pontos do Painel • Admin pode marcar exceções por tarefa (forçar pontuação da etapa / 0 / -1) para ajustar Metas/Prazos
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Colaborador</TableHead>
                  <TableHead className="text-center">No prazo</TableHead>
                  <TableHead className="text-center">Atrasadas</TableHead>
                  <TableHead className="text-center">Saldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.map((s) => (
                  <TableRow key={s.user_id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-center tabular-nums">{s.onTime}</TableCell>
                    <TableCell className="text-center tabular-nums">{s.late}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="secondary" className="tabular-nums">
                        {s.total}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {summary.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                      Sem tarefas concluídas neste mês.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Detalhamento por colaborador</CardTitle>
            <CardDescription>Escolha alguém e marque exceções apenas quando precisar</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Select value={selectedUserId} onValueChange={(v) => setSelectedUserId(v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {team.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.display_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  const first = team[0]?.user_id ?? "";
                  setSelectedUserId(first);
                }}
              >
                Reset
              </Button>
            </div>

            <div className="rounded-lg border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                     <TableHead>Tarefa</TableHead>
                     <TableHead className="text-center">Etapa</TableHead>
                     <TableHead className="text-center">Prazo</TableHead>
                     <TableHead className="text-center">Concluiu</TableHead>
                     <TableHead className="text-center">Auto</TableHead>
                     <TableHead className="text-center">Exceção</TableHead>
                     <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {userTasks.map((t) => {
                    const auto = calcPoints(t, scoringConfigMap, year, month, pmTagsMap);
                    const expected = calcExpectedPoints(t, scoringConfigMap, pmTagsMap);
                    const override = overrideByTaskId.get(t.id);
                    const fixedValues = ["auto", String(expected), "0", "-1"];
                    const rawCurrent = override ? String(override.override_points) : "auto";
                    const isCustomValue = override && !fixedValues.includes(rawCurrent);
                    const current = isCustomValue ? "custom" : rawCurrent;

                    return (
                      <TableRow key={t.id}>
                        <TableCell>
                          <button
                            type="button"
                            className="min-w-0 text-left group cursor-pointer"
                            onClick={() => {
                              const hasAppeal = appealsByTaskUser.has(`${t.id}::${selectedUserId}`);
                              if (hasAppeal) { setDetailTask(t); return; }
                              const pmId = extractPmTaskId(t.description);
                              if (pmId) {
                                const pmTask = (pmTasksQ.data ?? []).find(p => p.id === pmId);
                                if (pmTask) { setPmTaskToOpen(pmTask); return; }
                              }
                              setDetailTask(t);
                            }}
                          >
                            <p className="truncate font-medium group-hover:text-primary group-hover:underline flex items-center gap-1">
                              {t.title ?? (t.client?.name ? `Cliente: ${t.client.name}` : "Tarefa")}
                              <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-60 shrink-0" />
                              {(() => {
                                const ap = appealsByTaskUser.get(`${t.id}::${selectedUserId}`) as any;
                                if (!ap) return null;
                                return (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => { e.stopPropagation(); setDetailTask(t); }}
                                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setDetailTask(t); } }}
                                    className="inline-flex cursor-pointer"
                                  >
                                    <Badge
                                      variant={ap.status === "aprovado" ? "secondary" : ap.status === "rejeitado" ? "destructive" : "default"}
                                      className={cn(
                                        "text-[11px] font-semibold px-2.5 py-0.5 hover:opacity-80 shadow-sm",
                                        ap.status === "pendente" && "bg-yellow-400 hover:bg-yellow-400 text-black border-transparent ring-1 ring-yellow-500/60",
                                      )}
                                    >
                                      {ap.status === "pendente" ? "📋 Em análise" : ap.status === "aprovado" ? "✓ Aprovado" : "✕ Rejeitado"}
                                    </Badge>
                                  </span>
                                );
                              })()}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">{teamById.get(t.assigned_user_id)?.role_title}</p>
                          </button>
                        </TableCell>

                        <TableCell className="text-center">
                          {(() => {
                            const stageKey = getReportStageKey(t);
                            const stageTone = getStageBadgeStyle(t);
                            return (
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                  stageTone.bg,
                                  stageTone.fg,
                                )}
                              >
                                {getReportStageLabel(stageKey, scoringConfigMap)}
                              </span>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">
                          {(() => {
                            const [y, m, d] = t.due_date.split("-");
                            return `${d}/${m}`;
                          })()}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">
                          {t.completed_at ? (() => {
                            const dt = new Date(t.completed_at);
                            return format(dt, "dd/MM");
                          })() : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={auto >= 0 ? "secondary" : "destructive"} className="tabular-nums">
                            {auto}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          {customInputTaskId === t.id ? (
                            <div className="flex items-center gap-1 mx-auto w-[160px]">
                              <Input
                                type="number"
                                autoFocus
                                value={customInputValue}
                                onChange={(e) => setCustomInputValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && customInputValue !== "") {
                                    setOverrideMut.mutate({ taskId: t.id, value: customInputValue });
                                    setCustomInputTaskId(null);
                                    setCustomInputValue("");
                                  } else if (e.key === "Escape") {
                                    setCustomInputTaskId(null);
                                    setCustomInputValue("");
                                  }
                                }}
                                onBlur={() => {
                                  if (customInputValue !== "") {
                                    setOverrideMut.mutate({ taskId: t.id, value: customInputValue });
                                  }
                                  setCustomInputTaskId(null);
                                  setCustomInputValue("");
                                }}
                                className="h-8 text-center"
                                placeholder="Ex: -2"
                              />
                            </div>
                          ) : (
                          <Select
                            value={current}
                            onValueChange={(v) => {
                              if (v === "custom") {
                setCustomInputTaskId(t.id);
                                setCustomInputValue(override ? String(override.override_points) : String(auto));
                                return;
                              }
                              setOverrideMut.mutate({ taskId: t.id, value: v });
                            }}
                          >
                            <SelectTrigger className="mx-auto w-[160px]">
                              <SelectValue placeholder="Auto" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="auto">Auto</SelectItem>
                              <SelectItem value={String(expected)}>Forçar +{expected}</SelectItem>
                              <SelectItem value="0">Forçar 0</SelectItem>
                              <SelectItem value="-1">Forçar -1</SelectItem>
                              <SelectItem value="custom">
                                <span className="flex items-center gap-1">
                                  <Pencil className="h-3 w-3" />
                                  {isCustomValue ? `Personalizado: ${override.override_points}` : "Personalizar..."}
                                </span>
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" title="Apagar tarefa">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Apagar tarefa do relatório?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Esta tarefa será removida e não será mais contabilizada em nenhum lugar (pontuação, metas, desempenho).
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={() => deleteTaskMut.mutate(t.id)}
                                >
                                  Apagar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {userTasks.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        Nenhuma tarefa concluída para este colaborador no mês.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Task detail dialog */}
      <Dialog open={!!detailTask} onOpenChange={(open) => !open && setDetailTask(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {detailTask?.title ?? (detailTask?.client?.name ? `Cliente: ${detailTask.client.name}` : "Tarefa")}
            </DialogTitle>
          </DialogHeader>

          {detailTask && (() => {
            const stageDef = STAGES.find((s) => s.key === detailTask.stage);
            const stageTone = getStageBadgeStyle(detailTask);
            const assignees = assigneesByTask.get(detailTask.id);
            const assignedNames = (assignees && assignees.length > 0 ? assignees : [detailTask.assigned_user_id])
              .map((uid) => teamById.get(uid)?.display_name ?? "—");
            const override = overrideByTaskId.get(detailTask.id);
            const auto = calcPoints(detailTask, scoringConfigMap, year, month, pmTagsMap);
            const onTime = isOnTime(detailTask);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs mb-0.5">Cliente</p>
                    <p className="font-medium">{detailTask.client?.name ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs mb-0.5">Etapa</p>
                    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold", stageTone.bg, stageTone.fg)}>
                      {getReportStageLabel(getReportStageKey(detailTask), scoringConfigMap)}
                    </span>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs mb-0.5">Prazo</p>
                    <p className="font-medium tabular-nums">{format(new Date(detailTask.due_date + "T12:00:00"), "dd/MM/yyyy")}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs mb-0.5">Concluída em</p>
                    <p className="font-medium tabular-nums">
                      {detailTask.completed_at ? format(new Date(detailTask.completed_at), "dd/MM/yyyy HH:mm") : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs mb-0.5">Status</p>
                    <Badge variant={onTime === true ? "secondary" : onTime === false ? "destructive" : "outline"}>
                      {onTime === true ? "No prazo" : onTime === false ? "Atrasada" : "Pendente"}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs mb-0.5">Pontuação</p>
                    <p className="font-medium tabular-nums">
                      {override ? `${override.override_points} (exceção)` : auto}
                    </p>
                  </div>
                </div>

                <Separator />

                <div className="text-sm">
                  <p className="text-muted-foreground text-xs mb-1">Responsáveis</p>
                  <div className="flex flex-wrap gap-1.5">
                    {assignedNames.map((name, i) => (
                      <Badge key={i} variant="outline" className="text-xs">{name}</Badge>
                    ))}
                  </div>
                </div>

                {detailTask.is_extra_demand && (
                  <Badge variant="secondary" className="text-xs">Demanda extra • Qtd: {detailTask.quantity}</Badge>
                )}

                {(() => {
                  const appeal = appealsByTaskUser.get(`${detailTask.id}::${selectedUserId}`) as any;
                  if (!appeal) return null;
                  return (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                          📋 Pedido de análise de justificativa
                        </p>
                        <Badge variant={appeal.status === "aprovado" ? "secondary" : appeal.status === "rejeitado" ? "destructive" : "outline"} className="text-[10px]">
                          {appeal.status === "pendente" ? "Pendente" : appeal.status === "aprovado" ? "Aprovado" : "Rejeitado"}
                        </Badge>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{appeal.reason}</p>
                      {appeal.status === "pendente" ? (
                        <div className="flex gap-2 pt-1">
                          <Button
                            size="sm"
                            className="flex-1"
                            onClick={() => reviewAppealMut.mutate({ appealId: appeal.id, taskId: detailTask.id, userId: selectedUserId, decision: "aprovado" })}
                            disabled={reviewAppealMut.isPending}
                          >
                            Aprovar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            onClick={() => reviewAppealMut.mutate({ appealId: appeal.id, taskId: detailTask.id, userId: selectedUserId, decision: "rejeitado" })}
                            disabled={reviewAppealMut.isPending}
                          >
                            Rejeitar
                          </Button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          Revisado em {appeal.reviewed_at ? format(new Date(appeal.reviewed_at), "dd/MM/yyyy HH:mm") : "—"}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {extractPmTaskId(detailTask.description) && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-2"
                    onClick={() => handleOpenPmTask(detailTask)}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    Abrir tarefa na Gestão
                  </Button>
                )}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {pmTaskToOpen && (
        <PmTaskDetailDialog
          task={pmTaskToOpen}
          open={true}
          onClose={() => setPmTaskToOpen(null)}
          clientsMap={clientsMap}
          membersMap={membersMap}
          members={membersList}
          isAdmin={role.isAdmin}
          onOpenInCalendario={(taskId) => { setPmTaskToOpen(null); openTaskInCalendario(taskId); }}
        />
      )}
    </div>
  );
}
