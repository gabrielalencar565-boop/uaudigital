import { useState, useMemo, useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PDF_KIND_GRADIENT, PDF_UNIDO_BG, pdfKindAbbr, pdfUnidoAbbr } from "../lib/pdf-kind";
import {
  Calendar, CalendarRange, Trophy, UserCircle, Flag, X, ChevronRight, ArrowLeft, Trash2, Combine,
  Layers, Tag, MessageSquare, Plus, Check, CheckCircle2, RotateCcw, Paperclip, ListTodo, FileText, Pencil, Lock,
  Image as ImageIcon, Loader2, Clock, MoreHorizontal, ExternalLink, ChevronDown,
} from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { usePermission } from "@/hooks/use-permission";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker, DatePickerInline } from "@/components/ui/date-picker";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toStorageRenderUrl } from "@/lib/storage-image-url";
import {
  PM_ACTIVE_STAGES, stageLabel, getStageCircleColor,
  parseTag, tagColor, tagDisplay, isHexColor, TAG_COLORS
} from "../pm-constants";
import { usePeriodicStages } from "../hooks/use-periodic-stages";
import { useMagicNumberConfig } from "@/features/data/queries";
import {
  useUpdatePmTask, useCreatePmTask, useDeletePmTask, usePmTaskById, usePmPdfTasksForClient, usePmChildTasks,
  usePmComments, usePmAttachments, usePmSyncStageCompletion, useMergePdfTasks,
} from "../hooks/use-pm-data";
import { usePmTags, useCreatePmTag } from "../hooks/use-pm-tags";
import { fetchTaskPlan, saveTaskPlan } from "../hooks/use-cascades";
import { pushPlan, stepKeyFor, type CascadePlan } from "../lib/cascade";
import { extraOutcome } from "../lib/extra-rules";
import { nextDueBase, nextDueKey } from "../lib/due-dates";
import { effectiveMonthKey, monthLabel } from "../lib/content-month";
import { ContentMonthPicker } from "./ContentMonthPicker";
import { useDefaultFlowWithDates, getNextStages, getFixedAssignee, getFixedWatchers, resolveAssigneeStageKey, computeAlteracaoDueDate, findActualPreviousAssignee } from "./PmStageFlowConfig";
import { PmSubtaskList } from "./PmSubtaskList";
import { PmPlanningSubtasks } from "./PmPlanningSubtasks";
import { MonthPlanGate } from "@/features/plano-mes/components/MonthPlanGate";
import { planMonthOfTask } from "@/features/plano-mes/lib/month-plan";
import { PmCommentsSection } from "./PmCommentsSection";
import { PmAttachmentsSection } from "./PmAttachmentsSection";
import { PmAssigneeSelector } from "./PmAssigneeSelector";
import { AlteracaoReviewPanel } from "./AlteracaoReviewPanel";
import type { PmTask } from "../pm-types";
import { toast } from "sonner";
import { SmartCaptionEditor } from "./SmartCaptionEditor";
import { PostCaptionField } from "./PostCaptionField";
import { LinkOrDateDialog, type LinkPane } from "./LinkOrDateDialog";
import { nextStagePostTypeFilter } from "../lib/link-existing-task";
import { SpellCheckText } from "./SpellCheckText";
import { EditableTitleWithSpellCheck } from "./EditableTitleWithSpellCheck";
import { supabase } from "@/integrations/supabase/client";
import { inferPmPostType, type PmPostType } from "../utils/infer-pm-post-type";
import { resolveAlterationOrigin, WORK_STAGE_BY_ORIGIN, ALTERATION_KEY_BY_ORIGIN, type AlterationOrigin } from "../utils/alteration-origin";
import { broadcastTeamActivity } from "@/hooks/use-team-activity";
import { setViewingTask } from "@/hooks/use-task-viewers";
import { LateAppealDialog } from "@/features/tasks/LateAppealDialog";
import { isTaskLate } from "@/features/tasks/is-task-late";
import { useTaskAttachmentsMap, useTaskCalendarEntry, useTaskCalendarEntriesFor, useRemoveCalendarPublication } from "@/features/calendario/hooks/use-calendar-data";
import { getInstagramFormat, type InstagramFormat } from "@/features/calendario/calendar-types";
import { DeleteTrashNote } from "./DeleteTrashNote";

function initials(n: string) {
  return n.split(" ").filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() ?? "").join("");
}

// Mirrors randomToken() in supabase/functions/drive-upload/index.ts — used when cloning
// a Drive-backed attachment row so the copy gets its own access_token instead of
// colliding with the original's.
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// In-app browsers (WhatsApp/Instagram's WKWebView) can refuse to play <video> served
// from a URL with no recognizable file extension, so drive-file-proxy URLs need one.
const MIME_EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-msvideo": "avi",
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/DNG": "dng",
  "application/pdf": "pdf", "application/x-zip-compressed": "zip",
};
function extensionFor(mimeType: string | null | undefined): string {
  return MIME_EXTENSIONS[mimeType ?? ""] ?? "bin";
}

// Cronograma (PDF) de design e de vídeo nascem separados: enquanto só tem um dos dois, o nome diz qual é; depois de unidos fica só "Cronograma".
type PdfKind = "design" | "video" | "unido";
const PDF_KIND_LABEL: Record<PdfKind, string> = { design: "Cronograma Design", video: "Cronograma Vídeo", unido: "Cronograma" };

function pdfKindOf(title: string, childTypes: Array<string | null | undefined>): PdfKind {
  // Tarefa que já diz no nome se é de design ou de vídeo (ex.: "[Cliente] - Design - Extra") vale pelo nome; as de Cronograma, pelas subtarefas
  const nameDesign = /design/i.test(title);
  const nameVideo = /v[ií]deo/i.test(title);
  if (!/cronograma/i.test(title) && nameDesign !== nameVideo) return nameDesign ? "design" : "video";
  const types = new Set(childTypes.filter(Boolean));
  if (types.has("design") && types.has("video")) return "unido";
  if (types.has("design")) return "design";
  if (types.has("video")) return "video";
  if (/v[ií]deo/i.test(title)) return "video";
  if (/design/i.test(title)) return "design";
  return "unido";
}

/** "Dra. Luanna - Cronograma - Outubro" vira "Dra. Luanna - Cronograma Design - Outubro" enquanto a tarefa é só de design (ou só de vídeo) */
function pdfDisplayTitle(title: string, kind: PdfKind): string {
  return kind === "unido" ? title : title.replace(/(\s-\s)Cronograma(\s-\s)/, `$1${PDF_KIND_LABEL[kind]}$2`);
}

interface Props {
  task: PmTask | null;
  open: boolean;
  onClose: () => void;
  clientsMap: Record<string, string>;
  membersMap: Record<string, { name: string; avatar?: string }>;
  members: { id: string; name: string }[];
  isAdmin: boolean;
  onOpenInCalendario?: (taskId: string) => void;
  /** abre já dentro desta subtarefa (a tarefa em `task` é a mãe dela) */
  initialSubtaskId?: string;
}

export function PmTaskDetailDialog({ task, open, onClose, clientsMap, membersMap, members, isAdmin, onOpenInCalendario, initialSubtaskId }: Props) {
  const [taskStack, setTaskStack] = useState<string[]>(() => (initialSubtaskId ? [initialSubtaskId] : []));
  useEffect(() => {
    if (open && initialSubtaskId) setTaskStack([initialSubtaskId]);
  }, [open, initialSubtaskId, task?.id]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showMergeConfirm, setShowMergeConfirm] = useState(false);
  const [selectedMergeId, setSelectedMergeId] = useState<string | null>(null);
  // useDeletePmTask (not a plain update) — it cascades the soft-delete to children,
  // scoring snapshots, and Magic Number unmarking. A prior version of this dialog used
  // useUpdatePmTask() here, which only sets deleted_at on the one row: children of a
  // deleted parent stayed live (still counted/visible elsewhere), and none of the cleanup
  // this dialog's own confirmation text promises ("pontos... Magic Number...") ran —
  // reported as tasks "not really" being deleted.
  const deleteTask = useDeletePmTask();
  const { label: magicLabel } = useMagicNumberConfig();
  const mergePdfTasks = useMergePdfTasks();
  const queryClientPrefetch = useQueryClient();

  // Full-detail fetch (description/caption/revision_notes) for just this one task, instead
  // of scanning the light, unpaginated `usePmTasks()` list that backs every board/kanban
  // view — that used to run again on every dialog open just to find one row and read its
  // content. `open` gates it off entirely for callers that keep this component mounted
  // with open=false when nothing is selected (e.g. the sidebar's notification dialog,
  // present on every page). The `task` prop covers instant render; this overlays the full
  // row (description etc.) once it lands.
  const rootTaskDetailQ = usePmTaskById(open ? (task?.id ?? null) : null);
  const resolvedRootTask = useMemo(() => {
    if (!task) return null;
    return rootTaskDetailQ.data && rootTaskDetailQ.data.id === task.id ? { ...task, ...rootTaskDetailQ.data } : task;
  }, [task, rootTaskDetailQ.data]);

  const currentTaskId = taskStack.length > 0 ? taskStack[taskStack.length - 1] : resolvedRootTask?.id ?? null;

  // Pré-popular cache de child_tasks a partir de pm_child_tasks_all (versão leve, em memória)
  // Evita o "delay" visual ao abrir o detalhe; o usePmChildTasks faz refetch em background
  // com SELECT * e substitui pelos dados completos (description, etc).
  useEffect(() => {
    if (!open || !currentTaskId) return;
    const allChildren = queryClientPrefetch.getQueryData<PmTask[]>(["pm_child_tasks_all"]);
    if (!allChildren) return;
    const existing = queryClientPrefetch.getQueryData<PmTask[]>(["pm_child_tasks", currentTaskId]);
    if (existing && existing.length > 0) return;
    const filtered = allChildren.filter(c => c.parent_task_id === currentTaskId);
    if (filtered.length > 0) {
      // Seed com dados leves para render imediato; marca como stale para refetch completo.
      queryClientPrefetch.setQueryData(["pm_child_tasks", currentTaskId], filtered);
      queryClientPrefetch.invalidateQueries({ queryKey: ["pm_child_tasks", currentTaskId] });
    }
  }, [open, currentTaskId, queryClientPrefetch]);

  const childTasksQ = usePmChildTasks(currentTaskId);
  const rootChildTasksQ = usePmChildTasks(resolvedRootTask?.id ?? null);
  const commentsQ = usePmComments(currentTaskId);
  const attachmentsQ = usePmAttachments(currentTaskId);
  // Quando essa tarefa está ligada a uma publicação de feed (Carrossel/Post/Foto) no
  // Cronograma, os anexos "Final" passam pelo ajuste automático de 1080x1350 ao subir.
  const taskCalendarEntryQ = useTaskCalendarEntry(task?.id ?? null);

  const currentTask = useMemo(() => {
    if (!resolvedRootTask) return null;
    if (taskStack.length === 0) return resolvedRootTask;
    const lastId = taskStack[taskStack.length - 1];
    const allChildren = rootChildTasksQ.data ?? [];
    const found = allChildren.find(t => t.id === lastId);
    if (found) return found;
    return childTasksQ.data?.find(t => t.id === lastId) ?? null;
  }, [resolvedRootTask, taskStack, rootChildTasksQ.data, childTasksQ.data]);

  const globalTagsQ = usePmTags();

  const allTags = useMemo(() => {
    // Global tags are the source of truth
    return (globalTagsQ.data ?? []).map(t => `${t.name}:${t.color_key}`);
  }, [globalTagsQ.data]);

  const isSubtaskView = taskStack.length > 0;

  // Merge candidates: outras tarefas PDF do mesmo cliente/mês. Scoped server-side to this
  // client (see usePmPdfTasksForClient) instead of scanning the full unpaginated task list.
  // Regras relaxadas: aceita qualquer post_type (inclusive vazio) e tarefas concluídas,
  // para permitir unir PDFs antigos divergentes que já foram entregues.
  const clientPdfTasksQ = usePmPdfTasksForClient(
    currentTask?.client_id ?? null,
    !isSubtaskView && currentTask?.stage_current === "pdf",
  );
  const mergeCandidates = useMemo(() => {
    if (isSubtaskView) return [] as PmTask[];
    if (!currentTask || currentTask.stage_current !== "pdf") return [] as PmTask[];
    if (!currentTask.due_date) return [] as PmTask[];
    const ownDue = new Date(`${currentTask.due_date}T00:00:00`);
    const ownKey = `${ownDue.getFullYear()}-${ownDue.getMonth()}`;
    return (clientPdfTasksQ.data ?? []).filter((t) => {
      if (t.id === currentTask.id) return false;
      if (!t.due_date) return false;
      const d = new Date(`${t.due_date}T00:00:00`);
      return `${d.getFullYear()}-${d.getMonth()}` === ownKey;
    });
  }, [clientPdfTasksQ.data, currentTask, isSubtaskView]);

  // Para a tela de unir: de que tipo é cada tarefa (design, vídeo ou já unida), quantas subtarefas e quantos anexos tem
  const mergeIds = useMemo(() => mergeCandidates.map((c) => c.id), [mergeCandidates]);
  const mergeInfoQ = useQuery({
    queryKey: ["pdf_merge_info", currentTask?.id, mergeIds.join(",")],
    enabled: showMergeConfirm && !!currentTask && mergeIds.length > 0,
    queryFn: async () => {
      const sbAny = supabase as any;
      const ids = [currentTask!.id, ...mergeIds];
      const { data: kids } = await sbAny.from("pm_tasks").select("id, parent_task_id, post_type").in("parent_task_id", ids).is("deleted_at", null);
      const kidRows = (kids ?? []) as { id: string; parent_task_id: string; post_type: string | null }[];
      const owner = new Map<string, string>(ids.map((id) => [id, id]));
      kidRows.forEach((k) => owner.set(k.id, k.parent_task_id));
      const { data: atts } = await sbAny.from("pm_attachments").select("task_id").in("task_id", [...owner.keys()]);
      const info: Record<string, { types: Array<string | null>; subs: number; atts: number }> = {};
      ids.forEach((id) => { info[id] = { types: [], subs: 0, atts: 0 }; });
      kidRows.forEach((k) => { info[k.parent_task_id].types.push(k.post_type); info[k.parent_task_id].subs += 1; });
      ((atts ?? []) as { task_id: string }[]).forEach((a) => { const o = owner.get(a.task_id); if (o) info[o].atts += 1; });
      return info;
    },
  });
  const mergeGroups = useMemo(() => {
    const info = mergeInfoQ.data ?? {};
    const rows = mergeCandidates.map((c) => {
      const i = info[c.id];
      const kind = pdfKindOf(c.title, i?.types ?? []);
      return { task: c, kind, title: pdfDisplayTitle(c.title, kind), subs: i?.subs, atts: i?.atts };
    });
    const order: PdfKind[] = ["design", "video", "unido"];
    return order.map((kind) => ({ kind, rows: rows.filter((r) => r.kind === kind) })).filter((g) => g.rows.length > 0);
  }, [mergeCandidates, mergeInfoQ.data]);
  const currentPdfKind: PdfKind | null = currentTask && mergeInfoQ.data?.[currentTask.id] ? pdfKindOf(currentTask.title, mergeInfoQ.data[currentTask.id].types) : null;

  // Presence: tell teammates which task this user currently has open
  // IMPORTANT: must be declared before any early return to keep hook order stable
  useEffect(() => {
    if (open && currentTask?.id) {
      setViewingTask(currentTask.id);
      return () => setViewingTask(null);
    }
    setViewingTask(null);
  }, [open, currentTask?.id]);

  if (!task || !currentTask || !resolvedRootTask) return null;

  // NOTE: childTasksQ now has refetchOnMount:"always" (see use-pm-data.ts) so a task
  // reopened with stale cached children triggers a background refetch — during that
  // window isLoading is already false (cached data exists) but the cached array can still
  // be wrong (e.g. 0 children from before a lineage change landed). The "Concluir"/advance
  // buttons below gate on isLoading || isFetching together for exactly this reason: gating
  // on isLoading alone let a click during that refetch clone the stale (often empty)
  // childTasks into the next stage — confirmed live on a task that kept advancing into an
  // empty Revisão despite already having real subtasks in the DB.
  const childTasks = childTasksQ.data ?? [];
  const comments = commentsQ.data ?? [];
  const attachments = attachmentsQ.data ?? [];
  const cropFormat = getInstagramFormat(taskCalendarEntryQ.data?.content_type);


  const stackTasks = taskStack.map(id => {
    const found = (rootChildTasksQ.data ?? []).find(t => t.id === id);
    return found ?? { id, title: "..." } as PmTask;
  });

  const handleClose = () => { setTaskStack([]); setSidebarOpen(false); onClose(); };
  const handleSelectSubtask = (sub: PmTask) => { setTaskStack(prev => [...prev, sub.id]); };
  const handleBackToParent = () => { setTaskStack(prev => prev.slice(0, -1)); };
  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) setTaskStack([]);
    else setTaskStack(prev => prev.slice(0, index + 1));
  };




  return (
    <>
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent hideClose className="z-[120] max-w-[90vw] w-[90vw] max-h-[90vh] h-[90vh] max-sm:max-w-full max-sm:w-full max-sm:max-h-full max-sm:h-full max-sm:rounded-none p-0 gap-0 overflow-hidden flex flex-col rounded-2xl border-border/30 shadow-2xl">

        {/* Breadcrumb bar */}
        <div className="flex items-center gap-1.5 border-b border-border/20 px-3 sm:px-5 py-2.5 bg-card shrink-0">
          <Button variant="ghost" size="icon" className={cn("h-7 w-7 shrink-0 rounded-lg hidden sm:inline-flex", sidebarOpen && "bg-primary/10 text-primary")} onClick={() => setSidebarOpen(!sidebarOpen)} title="Sidebar de subtarefas">
            <Layers className="h-4 w-4" />
          </Button>
          {isSubtaskView && (
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={handleBackToParent}><ArrowLeft className="h-3.5 w-3.5" /></Button>
          )}
          <span className="text-xs text-muted-foreground truncate max-sm:hidden">{clientsMap[resolvedRootTask.client_id] ?? "—"}</span>
          <ChevronRight className="h-3 w-3 text-muted-foreground/50 shrink-0 max-sm:hidden" />
          <span className={cn("text-xs truncate", isSubtaskView ? "text-muted-foreground cursor-pointer hover:text-foreground transition" : "font-medium")} onClick={isSubtaskView ? () => handleBreadcrumbClick(-1) : undefined}>{resolvedRootTask.title}</span>
          {stackTasks.map((stackTask, i) => (
            <span key={stackTask.id} className="contents">
              <ChevronRight className="h-3 w-3 text-muted-foreground/50 shrink-0" />
              <span className={cn("text-xs truncate", i < stackTasks.length - 1 ? "text-muted-foreground cursor-pointer hover:text-foreground transition" : "font-medium")} onClick={i < stackTasks.length - 1 ? () => handleBreadcrumbClick(i) : undefined}>{stackTask.title}</span>
            </span>
          ))}
          <div className="flex-1" />
          {mergeCandidates.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 rounded-lg text-xs text-primary hover:bg-primary/10"
              title="Unir este Cronograma com outro Cronograma do mesmo cliente/mês"
              onClick={() => {
                setSelectedMergeId((prev) => (prev && mergeCandidates.some((c) => c.id === prev) ? prev : mergeCandidates[0].id));
                setShowMergeConfirm(true);
              }}
            >
              <Combine className="h-3.5 w-3.5" />
              Unir Cronograma{mergeCandidates.length > 1 ? ` (${mergeCandidates.length})` : ""}
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg text-muted-foreground hover:text-destructive" title="Mover para lixeira" onClick={() => setShowDeleteConfirm(true)}><Trash2 className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg" onClick={handleClose}><X className="h-4 w-4" /></Button>
        </div>

        {/* Main content */}
        <div className="flex flex-1 overflow-hidden min-h-0">
          {/* LEFT: Subtask Sidebar (hidden on mobile) */}
          {sidebarOpen && (
            <div className="hidden sm:flex w-64 shrink-0 flex-col bg-card/30 border-r border-border/30 animate-in slide-in-from-left-5 duration-200">
              <div className="flex-1 overflow-y-auto min-h-0">
                <div className={cn("flex items-center gap-2 px-4 py-3 cursor-pointer transition border-b border-border/20", taskStack.length === 0 ? "bg-primary/10 text-primary" : "hover:bg-card/40")} onClick={() => setTaskStack([])}>
                  <StageCircle stageKey={resolvedRootTask.stage_current} size="sm" />
                  <span className="truncate flex-1 font-semibold text-sm">{resolvedRootTask.title}</span>
                </div>
                <div className="py-0.5">
                  {(rootChildTasksQ.data ?? []).map(sub => {
                    const isActive = taskStack.length > 0 && taskStack[taskStack.length - 1] === sub.id;
                    const isDone = sub.stage_current === "entrega";
                    return (
                      <div key={sub.id} className={cn("flex items-center gap-2 pl-6 pr-4 py-2.5 cursor-pointer transition text-sm", isActive ? "bg-primary/10 text-primary" : "hover:bg-card/40", isDone && !isActive && "opacity-50")} onClick={() => handleSelectSubtask(sub)}>
                        <StageCircle stageKey={sub.stage_current} size="xs" />
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          {(sub.tags ?? []).map(rawTag => {
                            const tc = tagColor(rawTag);
                            const name = tagDisplay(rawTag);
                            return <Badge key={rawTag} className={cn("text-[7px] h-3.5 px-1 gap-0 border-0 shrink-0", tc.bg, tc.text)}>{name}</Badge>;
                          })}
                          <span className={cn("truncate", isDone && "line-through")}>{sub.title}</span>
                        </div>
                      </div>
                    );
                  })}
                  {(rootChildTasksQ.data ?? []).length === 0 && <p className="text-xs text-muted-foreground text-center py-6">Nenhuma subtarefa</p>}
                </div>
              </div>
            </div>
          )}

          {/* CENTER: Task detail */}
          <div className="flex-1 overflow-y-auto min-h-0">
            <TaskContentView task={currentTask} parentTask={resolvedRootTask} childTasks={childTasks} childTasksLoading={childTasksQ.isLoading || childTasksQ.isFetching} attachments={attachments} membersMap={membersMap} members={members} isAdmin={isAdmin} onSelectSubtask={handleSelectSubtask} activeSubtaskId={null} onClose={handleClose} clientsMap={clientsMap} allTags={allTags} parentStageCurrent={isSubtaskView ? resolvedRootTask.stage_current : undefined} globalTags={globalTagsQ.data ?? []} onEditTask={(taskId) => setTaskStack(prev => [...prev, taskId])} onOpenInCalendario={onOpenInCalendario} cropFormat={cropFormat} />
          </div>

          {/* RIGHT: Comments sidebar (hidden on mobile) */}
          <div className="w-80 shrink-0 flex-col bg-card/10 border-l border-border/30 hidden md:flex">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border/30 shrink-0">
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Atividade</span>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 min-h-0">
              <PmCommentsSection taskId={currentTask.id} comments={comments} membersMap={membersMap} members={members} derived={!!currentTask.origin_task_id && currentTask.origin_task_id !== currentTask.id} created={currentTask.created_at ? { at: currentTask.created_at, by: currentTask.created_by ?? null } : undefined} />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
      <AlertDialogContent className="z-[200]">
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir tarefa?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              <p>Tem certeza que deseja excluir esta tarefa?</p>
              <p className="mt-2 text-destructive font-medium">⚠️ Os pontos de performance não serão contabilizados e a etapa será desmarcada no {magicLabel}.</p>
              <DeleteTrashNote className="mt-2" />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => {
            try {
              await deleteTask.mutateAsync(currentTask.id);
              toast.success("Tarefa movida para a lixeira");
              setShowDeleteConfirm(false);
              handleClose();
            } catch (err: any) {
              // Reported bug: this used to fire the success toast and close before the
              // mutation resolved, so a failed delete (any error, any task) still told the
              // user it worked — the task just silently stayed put. Now the dialog stays
              // open and the real error shows, so a retry is possible.
              toast.error(err?.message ?? "Erro ao excluir tarefa");
            }
          }}>Excluir</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={showMergeConfirm} onOpenChange={setShowMergeConfirm}>
      <AlertDialogContent className="z-[200]">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xs font-medium text-muted-foreground">Unir cronogramas</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              {currentTask && (() => {
                const info = mergeInfoQ.data?.[currentTask.id];
                const kind: PdfKind = currentPdfKind ?? "unido";
                const who = currentTask.assignee_id ? membersMap[currentTask.assignee_id]?.name : null;
                return (
                  <div className="flex overflow-hidden rounded-xl border border-border/60">
                    <div className={cn("w-2 shrink-0", kind === "unido" ? PDF_UNIDO_BG : PDF_KIND_GRADIENT[kind].replace("bg-gradient-to-r", "bg-gradient-to-b"))} />
                    <div className="min-w-0 flex-1 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className={cn("shrink-0 inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide text-white", kind === "unido" ? PDF_UNIDO_BG : PDF_KIND_GRADIENT[kind])}>
                          {kind === "unido" ? pdfUnidoAbbr() : pdfKindAbbr(kind)}
                        </span>
                        <span className="truncate text-sm font-semibold text-foreground">{pdfDisplayTitle(currentTask.title, kind)}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                        {currentTask.due_date && <span className="rounded-md bg-muted/50 px-2 py-0.5">entrega {format(parseISO(currentTask.due_date), "dd/MM")}</span>}
                        {who && <span className="rounded-md bg-muted/50 px-2 py-0.5">{who}</span>}
                        {info && <span className="rounded-md bg-muted/50 px-2 py-0.5">{info.subs} subtarefa{info.subs === 1 ? "" : "s"}</span>}
                        {info && <span className="rounded-md bg-muted/50 px-2 py-0.5">{info.atts} anexo{info.atts === 1 ? "" : "s"}</span>}
                      </div>
                    </div>
                  </div>
                );
              })()}
              {mergeCandidates.length > 0 && (
                <div className="space-y-2">
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {mergeGroups.map((g) => (
                      <div key={g.kind} className="space-y-1">
                        <div className="flex items-center gap-2 pt-1">
                          <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-bold tracking-wide text-white", g.kind === "unido" ? PDF_UNIDO_BG : PDF_KIND_GRADIENT[g.kind])}>
                            {g.kind === "unido" ? pdfUnidoAbbr() : pdfKindAbbr(g.kind)}
                          </span>
                          <span className="text-sm font-semibold text-foreground">{PDF_KIND_LABEL[g.kind]}</span>
                          <span className="text-xs text-muted-foreground">· {g.rows.length}</span>
                        </div>
                        {g.rows.map(({ task: c, title, subs, atts }) => {
                          const picked = selectedMergeId === c.id;
                          const who = c.assignee_id ? membersMap[c.assignee_id]?.name : null;
                          return (
                            <label
                              key={c.id}
                              className={cn("block p-2 rounded-lg border cursor-pointer hover:bg-muted/40", picked ? "border-primary/60 bg-primary/5" : "border-border/40")}
                            >
                              <div className="flex items-center gap-2">
                                <input type="radio" name="merge-target" checked={picked} onChange={() => setSelectedMergeId(c.id)} />
                                <span className="text-sm truncate flex-1">{title}</span>
                                {c.status_global === "concluido" && <span className="shrink-0 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] text-emerald-500">Concluída</span>}
                                {c.due_date ? <span className="shrink-0 text-xs text-muted-foreground">{format(parseISO(c.due_date), "dd/MM")}</span> : null}
                                <button
                                  type="button"
                                  title="Abrir esta tarefa para conferir"
                                  aria-label={`Abrir a tarefa ${c.title}`}
                                  className="shrink-0 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-primary hover:bg-primary/10"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    // fecha a confirmação para a tarefa abrir por cima; depois é só clicar em "Unir Cronograma" de novo (a escolha fica guardada)
                                    setSelectedMergeId(c.id);
                                    setShowMergeConfirm(false);
                                    window.dispatchEvent(new CustomEvent("uau:open-task", { detail: { taskId: c.id } }));
                                  }}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" /> Abrir
                                </button>
                              </div>
                              {picked && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5 pl-6 text-[11px] text-muted-foreground">
                                  <span className="rounded-md bg-muted/50 px-1.5 py-0.5">{subs ?? "…"} subtarefa{subs === 1 ? "" : "s"}</span>
                                  <span className="rounded-md bg-muted/50 px-1.5 py-0.5">{atts ?? "…"} anexo{atts === 1 ? "" : "s"}</span>
                                  {who && <span className="rounded-md bg-muted/50 px-1.5 py-0.5">{who}</span>}
                                </div>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={!selectedMergeId || mergePdfTasks.isPending}
            onClick={async (e) => {
              e.preventDefault();
              if (!selectedMergeId || !currentTask) return;
              try {
                await mergePdfTasks.mutateAsync({ taskAId: currentTask.id, taskBId: selectedMergeId });
                toast.success("Tarefas unidas em uma só");
                setShowMergeConfirm(false);
                handleClose();
              } catch (err: any) {
                console.error(err);
                toast.error(err?.message ?? "Erro ao unir tarefas");
              }
            }}
          >
            {mergePdfTasks.isPending ? "Unindo..." : "Unir tarefas"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

// ─── Stage Circle Component ───
function StageCircle({ stageKey, size = "md" }: { stageKey: string; size?: "xs" | "sm" | "md" }) {
  const color = getStageCircleColor(stageKey);
  const isDone = stageKey === "entrega";
  const sizeClass = size === "xs" ? "h-2 w-2" : size === "sm" ? "h-2.5 w-2.5" : "h-4 w-4";
  return (
    <span className={cn("rounded-full shrink-0 flex items-center justify-center", sizeClass, isDone ? `${color.bg}` : `border-2 ${color.border}`)}>
      {isDone && size !== "xs" && <Check className="h-2 w-2 text-white" />}
    </span>
  );
}

// ─── Send to Cronograma ───

// Manual shortcut for the same thing pm_task_pdf_stage_to_calendar already does
// automatically when a task reaches the "pdf" stage — lets the team push a task into a
// chosen month's Cronograma on demand instead of waiting on (or fighting) the automatic
// trigger. Mirrors QuickAddPublicationDialog's "Usar tarefa existente" tab: forcing
// stage_current to "pdf" with a posting_date inside the target cycle is what actually
// creates the calendar_publications row, via that same trigger.
function SendToCronogramaButton({ task, isLeaf, onOpenInCalendario, menu }: { task: PmTask; isLeaf: boolean; onOpenInCalendario?: (taskId: string) => void; menu?: boolean }) {
  // "menu": aparece como item de lista dentro do menu "Mais ações", em vez de botão com contorno
  const btn = menu ? { variant: "ghost" as const, className: "h-auto w-full justify-start gap-2 whitespace-normal py-2 text-left" } : { variant: "outline" as const, className: "gap-1.5" };
  const updateTask = useUpdatePmTask();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const entryQ = useTaskCalendarEntry(isLeaf ? task.id : null);

  // A container task (has active subtasks) never gets its own calendar row — each
  // subtask gets its own instead — so there's nothing useful this button could do here.
  if (!isLeaf) return null;
  if (entryQ.isLoading) return null;

  if (entryQ.data) {
    return (
      <Button size="sm" variant={btn.variant} className={btn.className} onClick={() => onOpenInCalendario?.(task.id)}>
        <Calendar className="h-3.5 w-3.5" /> Ver no Cronograma
      </Button>
    );
  }

  const monthOptions = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() + i, 1);
    const label = format(d, "MMMM 'de' yyyy", { locale: ptBR });
    return { date: format(d, "yyyy-MM-dd"), label: label.charAt(0).toUpperCase() + label.slice(1) };
  });

  const send = async (dateStr: string) => {
    setSending(true);
    try {
      await updateTask.mutateAsync({ id: task.id, stage_current: "pdf", posting_date: dateStr } as any);
      queryClient.invalidateQueries({ queryKey: ["task_calendar_entry", task.id] });
      queryClient.invalidateQueries({ queryKey: ["unscheduled_client_tasks"] });
      queryClient.invalidateQueries({ queryKey: ["publication_calendars"] });
      queryClient.invalidateQueries({ queryKey: ["calendar_publications"] });
      toast.success("Enviado para o Cronograma");
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao enviar para o Cronograma");
    } finally {
      setSending(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant={btn.variant} className={btn.className}>
          <Calendar className="h-3.5 w-3.5" /> Enviar para o Cronograma
        </Button>
      </PopoverTrigger>
      <PopoverContent className="z-[130] w-56 p-1.5" align="start">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Escolha o mês</p>
        {monthOptions.map((opt) => (
          <button
            key={opt.date}
            type="button"
            disabled={sending}
            className="block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/50 disabled:opacity-50"
            onClick={() => send(opt.date)}
          >
            {opt.label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

// Parent-task counterpart to SendToCronogramaButton above. A container task never gets its
// own calendar row (see that trigger's own guard), so this instead sends every subtask that
// hasn't gone yet — each one still creates its own independent calendar_publications row via
// the same pm_task_pdf_stage_to_calendar trigger, pulling that subtask's own attachments,
// exactly like clicking "Enviar para o Cronograma" on each subtask individually would.
function SendParentToCronogramaButton({ task, childTasks, menu }: { task: PmTask; childTasks: PmTask[]; menu?: boolean }) {
  const btn = menu ? { variant: "ghost" as const, className: "h-auto w-full justify-start gap-2 whitespace-normal py-2 text-left" } : { variant: "outline" as const, className: "gap-1.5" };
  const updateTask = useUpdatePmTask();
  const removePublication = useRemoveCalendarPublication();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [unsending, setUnsending] = useState(false);
  const childIds = childTasks.map((c) => c.id);
  const entriesQ = useTaskCalendarEntriesFor(childIds);

  if (entriesQ.isLoading) return null;

  const entries = entriesQ.data ?? new Map<string, { id: string; calendar_id: string }>();
  const pending = childTasks.filter((c) => !entries.has(c.id));
  const sent = childTasks.filter((c) => entries.has(c.id));

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["task_calendar_entries_for"] });
    for (const child of childTasks) queryClient.invalidateQueries({ queryKey: ["task_calendar_entry", child.id] });
    queryClient.invalidateQueries({ queryKey: ["unscheduled_client_tasks"] });
    queryClient.invalidateQueries({ queryKey: ["publication_calendars"] });
    queryClient.invalidateQueries({ queryKey: ["calendar_publications"] });
  };

  if (pending.length === 0) {
    // All sent — offer to undo. Removing just the calendar_publications rows isn't enough:
    // the trigger that creates them (pm_task_pdf_stage_to_calendar) skips re-inserting
    // whenever a task's stage_current was already "pdf" going into the update, so without
    // also reverting each child back to the parent's own current stage, clicking "Enviar"
    // again later would silently do nothing.
    const handleUnmark = async () => {
      setUnsending(true);
      try {
        await Promise.allSettled(
          sent.map((child) => {
            const entry = entries.get(child.id)!;
            return removePublication.mutateAsync({ id: entry.id, calendarId: entry.calendar_id, taskId: child.id });
          }),
        );
        await Promise.allSettled(
          sent.map((child) => updateTask.mutateAsync({ id: child.id, stage_current: task.stage_current } as any)),
        );
        invalidateAll();
        toast.success("Removido do Cronograma");
      } finally {
        setUnsending(false);
      }
    };

    return (
      <Button size="sm" variant={btn.variant} className={cn(btn.className, "text-muted-foreground", menu && "h-auto whitespace-normal py-2 text-left")} disabled={unsending} onClick={handleUnmark}>
        {unsending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Calendar className="h-3.5 w-3.5" />}
        Desmarcar — todas as subtarefas já estão no Cronograma
      </Button>
    );
  }

  const monthOptions = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() + i, 1);
    const label = format(d, "MMMM 'de' yyyy", { locale: ptBR });
    return { date: format(d, "yyyy-MM-dd"), label: label.charAt(0).toUpperCase() + label.slice(1) };
  });

  const send = async (dateStr: string) => {
    setSending(true);
    try {
      const results = await Promise.allSettled(
        pending.map((child) => updateTask.mutateAsync({ id: child.id, stage_current: "pdf", posting_date: dateStr } as any)),
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      const succeeded = results.length - failed;
      queryClient.invalidateQueries({ queryKey: ["task_calendar_entries_for"] });
      for (const child of pending) queryClient.invalidateQueries({ queryKey: ["task_calendar_entry", child.id] });
      queryClient.invalidateQueries({ queryKey: ["unscheduled_client_tasks"] });
      queryClient.invalidateQueries({ queryKey: ["publication_calendars"] });
      queryClient.invalidateQueries({ queryKey: ["calendar_publications"] });
      if (failed === 0) {
        toast.success(succeeded === 1 ? "1 subtarefa enviada para o Cronograma" : `${succeeded} subtarefas enviadas para o Cronograma`);
      } else {
        toast.warning(`${succeeded} enviada(s), ${failed} falharam ao enviar para o Cronograma`);
      }
      setOpen(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant={btn.variant} className={btn.className}>
          <Calendar className="h-3.5 w-3.5" />
          {menu
            ? `Enviar ${pending.length === childTasks.length ? "todas" : `${pending.length} subtarefa(s)`} ao Cronograma`
            : `Enviar ${pending.length === childTasks.length ? "todas as subtarefas" : `${pending.length} subtarefa(s)`} para o Cronograma`}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="z-[130] w-56 p-1.5" align="start">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Escolha o mês</p>
        {monthOptions.map((opt) => (
          <button
            key={opt.date}
            type="button"
            disabled={sending}
            className="block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/50 disabled:opacity-50"
            onClick={() => send(opt.date)}
          >
            {opt.label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

// ─── Task Content View ───

function TaskContentView({ task, parentTask, childTasks, childTasksLoading, attachments, membersMap, members, isAdmin, onSelectSubtask, activeSubtaskId, onClose, clientsMap, allTags, parentStageCurrent, globalTags, onEditTask, onOpenInCalendario, cropFormat }: {
  task: PmTask; parentTask: PmTask; childTasks: PmTask[]; childTasksLoading: boolean; attachments: any[];
  membersMap: Record<string, { name: string; avatar?: string }>; members: { id: string; name: string }[];
  isAdmin: boolean; onSelectSubtask: (sub: PmTask) => void; activeSubtaskId: string | null;
  onClose: () => void; clientsMap: Record<string, string>; allTags: string[];
  parentStageCurrent?: string;
  globalTags: { id: string; name: string; color_key: string; created_by: string; created_at: string }[];
  onEditTask?: (taskId: string) => void;
  onOpenInCalendario?: (taskId: string) => void;
  cropFormat?: InstagramFormat | null;
}) {
  const updateTask = useUpdatePmTask();
  const { label: magicLabel } = useMagicNumberConfig();
  const createTask = useCreatePmTask();
  const syncStage = usePmSyncStageCompletion();
  const queryClient = useQueryClient();
  const [incompleteDialogItems, setIncompleteDialogItems] = useState<{ task: PmTask; missing: string[] }[] | null>(null);
  const incompleteThumbsQ = useTaskAttachmentsMap((incompleteDialogItems ?? []).map((i) => i.task.id));
  const { flowConfig, transitionDates, stageAssignees, extraRules, lateRule } = useDefaultFlowWithDates();

  const allAssigneeIds = [
    ...(task.assignee_id ? [task.assignee_id] : []),
    ...(task.watchers ?? []).filter(w => w !== task.assignee_id),
  ];
  const visibleAssigneeIds = allAssigneeIds.filter(id => membersMap[id]);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  // "Contar em outro mês" no Magic Number: só aparece quando alguém marca (ou a tarefa já tem esse ajuste)
  const [newTagName, setNewTagName] = useState("");
  const createTag = useCreatePmTag();
  const [stageChoiceOpen, setStageChoiceOpen] = useState(false);
  const [stageChoiceOptions, setStageChoiceOptions] = useState<string[]>([]);
  // "Concluir" (handleConcluido -> doAdvance) inserts a whole new pipeline-stage task plus
  // clones every child into it — its own DB work is fire-and-forget, so nothing here ever
  // naturally reflects "in progress" fast enough to stop a second click. Confirmed root
  // cause of repeated duplicate "[Cliente] - PDF - Agosto" containers (and the calendar
  // data loss that followed from cleaning them up): the button had no disabled/pending
  // guard at all, so a real double-click fired doAdvance twice, each creating a full
  // duplicate batch. This flag is the guard — set synchronously on click, so the button's
  // own `disabled` stops a second click before it's dispatched.
  const [isCompleting, setIsCompleting] = useState(false);

  // Date on completion state
  const [completionDateOpen, setCompletionDateOpen] = useState(false);
  const [completionDate, setCompletionDate] = useState("");
  const [pendingCompletedStage, setPendingCompletedStage] = useState("");
  const [pendingDueDate, setPendingDueDate] = useState<string | undefined>();

  // Link existing task state
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkPanes, setLinkPanes] = useState<LinkPane[]>([]);
  const [pendingAdvance, setPendingAdvance] = useState<{ completedStage: string; nextStage: string } | null>(null);

  // Planejamento aprovado → Vídeo + Design: as duas agendas abrem lado a lado e as duas escolhas saem juntas
  const [splitBatch, setSplitBatch] = useState<{
    splits: { stage: string; stageLabel: string; children: PmTask[]; postType: string; dueDate: string }[];
    snapshotDueDate: string;
    nextDueDate: string;
    clientName: string;
    monthLabel: string | null;
    deferredCompletion?: { allIds: string[]; completedStage: string; snapshotDueDate: string };
  } | null>(null);

  // Correction mode for completed snapshots
  const { user: sessionUser } = useSession();
  const canCorrect = usePermission("action_manage_tasks");
  // Vídeo/Design de cliente Freelancer não passa por Revisão: concluir deixa a tarefa concluída na própria etapa, igual à demanda extra
  const skipsReview = !task.is_extra_demand && !task.parent_task_id && !task.periodic_stage_key &&
    (task.stage_current === "design" || task.stage_current === "edicao_videos") && /freelancer/i.test(clientsMap[task.client_id] ?? "");
  const extraLike = !!task.is_extra_demand || skipsReview;
  const isCompletedSnapshot = task.status_global === "concluido" && task.stage_current !== "entrega" && !task.parent_task_id && !extraLike;
  const [correctionMode, setCorrectionMode] = useState(false);
  // Mudar o mês do Magic Number (ou a entrega) de uma etapa JÁ concluída: refaz a pontuação e o check no mês novo, desmarca o mês antigo
  // (se nenhuma outra tarefa da etapa conta nele) e atualiza as telas. Antes só o campo mudava e o checklist ficava como estava.
  const refreshAfterMagicMonthChange = async (oldKey: string | null) => {
    try {
      if (isCompletedSnapshot) {
        await supabase.rpc("pm_resync_correction" as any, { _pm_task_id: task.id, _completed_stage: task.stage_current });
        if (oldKey) await supabase.rpc("pm_unmark_magic_old_month" as any, { _pm_task_id: task.id, _old_month: oldKey });
      }
    } catch (e) {
      console.error("Error resyncing Magic Number month:", e);
      toast.error("O mês mudou, mas não consegui atualizar o checklist. Tente de novo.");
    }
    for (const key of ["magic2", "tasks", "performance_scores", "performance_scores_metas", "performance_scores_annual", "deadline_report_tasks"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  // Late-task justification dialog
  const [lateAppeal, setLateAppeal] = useState<{ open: boolean; action: (() => void | Promise<void>) | null }>({ open: false, action: null });
  const runWithLateCheck = useCallback(async (action: () => void | Promise<void>) => {
    const isLate = isTaskLate(task.due_date) && task.status_global !== "concluido";
    const uid = sessionUser?.id;
    const involved = !!uid && (task.assignee_id === uid || (task.watchers ?? []).includes(uid));
    if (isLate && involved) {
      setLateAppeal({ open: true, action });
    } else {
      await action();
    }
  }, [task.due_date, task.status_global, task.assignee_id, task.watchers, sessionUser?.id]);
  const periodicStagesQ = usePeriodicStages();
  const periodicStages = periodicStagesQ.data ?? [];
  const currentPeriodic = task.periodic_stage_key ? periodicStages.find(p => p.key === task.periodic_stage_key) : null;
  const resolvedTaskPostType = inferPmPostType(task) ?? task.post_type;

  // Revisão/Alteração de demanda extra ou freela (vídeo/arte único, sem subtarefas): não há subtarefa para listar, então some o bloco Vídeo/Design e ficam só os anexos
  const standaloneReview = (task.post_type === "video" || task.post_type === "design") &&
    (task.stage_current === "revisao" || task.stage_current === "alteracoes") &&
    !task.parent_task_id && !childTasksLoading && childTasks.length === 0 &&
    (!!task.is_extra_demand || /freelancer/i.test(clientsMap[task.client_id] ?? ""));
  const isPlanejamentoReview = task.stage_current === "revisao" && !task.parent_task_id && (
    task.post_type === "planejamento" || (
      task.post_type == null &&
      childTasks.length > 0 &&
      childTasks.some(c => c.post_type === "video") &&
      childTasks.some(c => c.post_type === "design") &&
      !childTasks.some(c => c.stage_current === "design" || c.stage_current === "edicao_videos")
    )
  );

  // Possible next stages from flow
  // Planejamento sempre vai completo para Revisão (Planejamento), mesmo se o fluxo salvo estiver legado.
  // Extra demands go straight to entrega after revisão
  const rawNextStages = getNextStages(flowConfig, task.stage_current);
  // What an extra demand does when concluded here is set in Configurações → Agência → Fluxo de etapas (lib/extra-rules).
  const extraOut = task.is_extra_demand ? extraOutcome(extraRules, task.stage_current) : skipsReview ? "complete" : null;
  const extraFlows = extraOut === "flow";
  const nextStages = extraLike && !extraFlows
    ? []
    : task.stage_current === "planejamento"
    ? ["revisao"]
    : rawNextStages;
  const isDone = task.parent_task_id
    ? task.status_global === "concluido"
    : extraLike && !extraFlows
    ? task.status_global === "concluido"
    : task.stage_current === "entrega";

  const syncCompletedStage = async (completedStage: string) => {
    if (task.parent_task_id) return;
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      // DB function now automatically distributes points per subtask assignee
      syncStage.mutate({
        pmTaskId: task.id,
        completedStage,
        userId: user.id,
      });
    } catch (_) { /* ignore */ }
  };

  const notifyTaskCompletion = useCallback((sourceTask: PmTask = task) => {
    const parentId = sourceTask.parent_task_id ?? sourceTask.id;
    const parent = sourceTask.parent_task_id ? parentTask : null;
    broadcastTeamActivity("task_completed", parent?.title ?? sourceTask.title, parentId, parentId, sourceTask.id);
  }, [parentTask, task]);

  const invalidatePmTaskQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
    queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
    queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
    queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
    queryClient.invalidateQueries({ queryKey: ["pm_activity_log"] });
  }, [queryClient]);

  const doAdvance = async (completedStage: string, nextStage: string, newDueDate?: string, linkedTaskId?: string) => {
    const sb = supabase as any;
    const qc = (window as any).__pmQueryClient ?? null; // fallback, won't be used
    // Fetched once and reused everywhere below — getUser() round-trips to the auth
    // server (unlike getSession()), so calling it a second time inside
    // cloneChildrenToNewTask just to re-derive the same id added needless latency to
    // every stage advance.
    const currentUserPromise = supabase.auth.getUser();

    const cloneChildrenToNewTask = async (targetTaskId: string, targetStage: string) => {
      const assigneeKey = resolveAssigneeStageKey(completedStage, targetStage);
      // When going planejamento → revisão, subtasks should keep their original assignees
      // (they'll only get video/design assignees after the revisão split)
      const isPlanejToRevisao = completedStage === "planejamento" && targetStage === "revisao";
      // When a planejamento-type task goes to alterações, keep planejador assignees
      // (alterações are about the plan, not design/video work)
      const isPlanejTypeToAlteracoes = task.post_type === "planejamento" && targetStage === "alteracoes";
      const keepOriginalAssignees = isPlanejToRevisao || isPlanejTypeToAlteracoes;
      const fixedAssignee = keepOriginalAssignees ? undefined : getFixedAssignee(stageAssignees, assigneeKey, task.client_id);
      const fixedWatchers = keepOriginalAssignees ? [] : getFixedWatchers(stageAssignees, assigneeKey, task.client_id);
      const fallbackPostType = inferPmPostType(
        task,
        completedStage === "edicao_videos" ? "video" : completedStage === "design" ? "design" : null
      );

      // Freeze originals via single batch call (avoids multiple mutations)
      const childIds = childTasks.map(c => c.id);
      if (childIds.length > 0) {
        await sb.from("pm_tasks").update({ status_global: "concluido" }).in("id", childIds);
      }

      // Clone children via a single batched insert (one network round-trip instead of N
      // sequential ones) while still preserving creation order: childTasks is already
      // sorted created_at ascending (usePmChildTasks), and downstream consumers re-sort
      // subtasks the same way, so each clone gets an explicit created_at spaced 1ms apart
      // in that same order instead of letting the DB assign a same-statement, order-losing now().
      const { data: { user } } = await currentUserPromise;
      const baseTime = Date.now();
      // Each clone gets a distinct, explicit created_at (spaced 1ms apart, in original
      // order) — this both preserves display order and, since RETURNING on a multi-row
      // INSERT isn't guaranteed to echo VALUES order, doubles as the correlation key back
      // to its source child (safer than trusting positional order for this remap).
      const stampByOldId = new Map(childTasks.map((child, i) => [child.id, new Date(baseTime + i).toISOString()]));
      const { data: newChildRows, error: cloneChildrenError } = await sb.from("pm_tasks").insert(
        childTasks.map((child) => ({
          client_id: child.client_id,
          title: child.title,
          description: child.description ?? null,
          stage_current: targetStage,
          assignee_id: fixedAssignee !== undefined ? (fixedAssignee ?? null) : (child.assignee_id ?? null),
          watchers: fixedAssignee !== undefined ? fixedWatchers : (child.watchers ?? []),
          parent_task_id: targetTaskId,
          post_key: child.post_key ?? child.id,
          tags: child.tags ?? [],
          is_extra_demand: child.is_extra_demand,
          status_global: "backlog",
          post_type: inferPmPostType(child, fallbackPostType) ?? null,
          created_by: user?.id,
          created_at: stampByOldId.get(child.id),
        }))
      ).select("id, created_at");
      if (cloneChildrenError) throw cloneChildrenError;
      const newIdByStamp = new Map((newChildRows ?? []).map((row: any) => [new Date(row.created_at).toISOString(), row.id]));
      const childIdMap: Record<string, string> = {}; // old id → new id
      for (const child of childTasks) {
        const stamp = stampByOldId.get(child.id)!;
        const newId = newIdByStamp.get(stamp) as string | undefined;
        if (newId) childIdMap[child.id] = newId;
      }

      // Copy attachments AND comments in background (fire-and-forget to avoid blocking UI)
      const copyAttachmentsAndComments = async () => {
        // --- Attachments ---
        // A Drive-backed row's access_token is a per-row capability credential that
        // drive-file-proxy looks up together with drive_file_id — copying it verbatim
        // means two rows now share one (drive_file_id, access_token) pair, which makes
        // that lookup ambiguous and the proxy starts 404ing for both copies. The
        // underlying Drive file can be shared fine; each DB row just needs its own token.
        const cloneAttachmentRow = (att: any) => {
          const { id: _id, created_at: _ca, ...rest } = att;
          if (rest.storage_provider === "drive" && rest.drive_file_id) {
            const token = randomToken();
            rest.access_token = token;
            rest.public_url = `https://bzzubzjbsjwuvchuhklr.supabase.co/functions/v1/drive-file-proxy/${rest.drive_file_id}.${extensionFor(rest.file_type)}?t=${token}`;
          }
          return rest;
        };

        // O insert do Supabase não lança erro quando falha (devolve { error }); sem olhar isso o anexo simplesmente não chegava à etapa nova e ninguém sabia.
        let copyFailures = 0;
        const insertAttachment = async (row: any) => {
          const { error } = await sb.from("pm_attachments").insert(row);
          if (error) { copyFailures += 1; console.error("Erro ao copiar anexo para a próxima etapa:", error); }
        };
        const { data: existingAtts } = await sb.from("pm_attachments").select("*").eq("task_id", task.id);
        if (existingAtts?.length) {
          await Promise.all(existingAtts.map((att: any) => insertAttachment({ ...cloneAttachmentRow(att), task_id: targetTaskId })));
        }
        const oldChildIds = Object.keys(childIdMap);
        if (oldChildIds.length > 0) {
          const { data: childAtts } = await sb.from("pm_attachments").select("*").in("task_id", oldChildIds);
          if (childAtts?.length) {
            await Promise.all(childAtts.map((att: any) => {
              const newTaskId = childIdMap[att.task_id];
              if (!newTaskId) return Promise.resolve();
              return insertAttachment({ ...cloneAttachmentRow(att), task_id: newTaskId });
            }));
          }
        }
        if (copyFailures > 0) {
          toast.warning(`${copyFailures} arquivo(s) não foram copiados para ${stageLabel(targetStage)}. Eles continuam na etapa anterior.`);
        }
        queryClient.invalidateQueries({ queryKey: ["pm_attachments"] });
        // --- Comments ---
        const allOldCommentIds = [task.id, ...oldChildIds];
        const { data: existingComments } = await sb.from("pm_comments").select("*").in("task_id", allOldCommentIds);
        if (existingComments?.length) {
          await Promise.all(existingComments.map((c: any) => {
            const { id: _id, created_at: _ca, task_id: oldTid, ...rest } = c;
            const newTid = oldTid === task.id ? targetTaskId : childIdMap[oldTid];
            if (!newTid) return Promise.resolve();
            return sb.from("pm_comments").insert({ ...rest, task_id: newTid });
          }));
        }
      };
      copyAttachmentsAndComments(); // non-blocking
    };

    // Skip scoring for alteracoes and revisao — they don't generate points
    if (completedStage !== "alteracoes" && completedStage !== "revisao") {
      syncCompletedStage(completedStage);
    }

    try {
      if (linkedTaskId) {
        // Snapshot: mark current task as completed at current stage
        const snapshotDueDate = task.due_date ?? format(new Date(), "yyyy-MM-dd");
        await sb.from("pm_tasks").update({
          stage_current: completedStage,
          status_global: "concluido",
          due_date: snapshotDueDate,
        }).eq("id", task.id);

        // Update linked task with correct assignee
        const linkedAssigneeKey = resolveAssigneeStageKey(completedStage, nextStage);
        const fixedAssignee = getFixedAssignee(stageAssignees, linkedAssigneeKey, task.client_id);
        const fixedWatchers = getFixedWatchers(stageAssignees, linkedAssigneeKey, task.client_id);
        const linkedUpdates: any = { status_global: "backlog" };
        if (fixedAssignee !== undefined) {
          linkedUpdates.assignee_id = fixedAssignee;
          linkedUpdates.watchers = fixedWatchers;
        }
        await sb.from("pm_tasks").update(linkedUpdates).eq("id", linkedTaskId);
        await cloneChildrenToNewTask(linkedTaskId, nextStage);
      } else if (nextStage === "entrega") {
        // Final stage: mark parent + all children as delivered in a single batch.
        // Agendamento concluído fica na própria etapa (AGN com o check) para dar para saber qual tarefa é; só as subtarefas viram entregues.
        const parentFinalStage = completedStage === "agendamento" ? "agendamento" : "entrega";
        const allIds = [task.id, ...childTasks.map(c => c.id)];
        const childIds = childTasks.map(c => c.id);

        // Optimistic cache update — instant UI feedback
        await queryClient.cancelQueries({ queryKey: ["pm_tasks"] });
        await queryClient.cancelQueries({ queryKey: ["pm_child_tasks"] });
        await queryClient.cancelQueries({ queryKey: ["pm_child_tasks_all"] });
        const markDone = (old: PmTask[] | undefined) =>
          old?.map(t => allIds.includes(t.id) ? { ...t, stage_current: (t.id === task.id ? parentFinalStage : "entrega") as any, status_global: "concluido" as any } : t);
        queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_tasks"] }, markDone);
        queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks"] }, markDone);
        queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks_all"] }, markDone);
        toast.success(parentFinalStage === "agendamento" ? "Agendamento concluído!" : "Tarefa marcada como Entregue!");

        // Fire DB in background then resync
        Promise.all([
          sb.from("pm_tasks").update({ stage_current: parentFinalStage, status_global: "concluido" }).eq("id", task.id),
          ...(childIds.length ? [sb.from("pm_tasks").update({ stage_current: "entrega", status_global: "concluido" }).in("id", childIds)] : []),
        ])
          .then(() => {
            queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
            queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
            queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
            queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
            queryClient.invalidateQueries({ queryKey: ["pm_activity_log"] });
          });
        return; // skip the generic toast/invalidation below
      } else {
        // Snapshot current task as completed (stays in agenda)
        const snapshotDueDate = task.due_date ?? format(new Date(), "yyyy-MM-dd");

        // Optimistic: mark current task as completed in cache immediately
        await queryClient.cancelQueries({ queryKey: ["pm_tasks"] });
        const markSnapshot = (old: PmTask[] | undefined) =>
          old?.map(t => t.id === task.id ? { ...t, stage_current: completedStage as any, status_global: "concluido" as any, due_date: snapshotDueDate } : t);
        queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_tasks"] }, markSnapshot);
        toast.success(`Avançou para ${stageLabel(nextStage)}`);

        // Fire DB operations — snapshot + create next stage task
        sb.from("pm_tasks").update({
          stage_current: completedStage,
          status_global: "concluido",
          due_date: snapshotDueDate,
        }).eq("id", task.id).then(async () => {
          const newAssigneeKey = resolveAssigneeStageKey(completedStage, nextStage);
          const fixedAssignee = getFixedAssignee(stageAssignees, newAssigneeKey, task.client_id);
          const fixedWatchers_ = getFixedWatchers(stageAssignees, newAssigneeKey, task.client_id);
          const nextDueDate = newDueDate ?? nextDueKey(snapshotDueDate, 1, lateRule);

          const nextStageLabel = stageLabel(nextStage);
          const currentStageLabel = stageLabel(completedStage);
          let newTitle = task.title;
          if (task.title.includes(` - ${currentStageLabel} - `)) {
            newTitle = task.title.replace(` - ${currentStageLabel} - `, ` - ${nextStageLabel} - `);
          } else if (task.title.includes(` - ${currentStageLabel}`)) {
            newTitle = task.title.replace(` - ${currentStageLabel}`, ` - ${nextStageLabel}`);
          }

          const originId = task.origin_task_id ?? task.id;
          // PDF and Agendamento are unified (no post_type); other stages inherit from origin
          // Revisão (Planejamento): when planejamento → revisão, mark with sentinel "planejamento"
          // so the agenda/cards render REV/PLAN instead of REV/DSG or REV/VDO
          // Determine post_type for the next task:
          // - PDF/Agendamento: null (unified)
          // - Planejamento → Revisão: "planejamento" sentinel
          // - Design/Vídeo stages: always use stage-based type (not task.post_type which may be stale)
          // - Other stages: inherit task.post_type
          const resolvedPostType = (nextStage === "pdf" || nextStage === "agendamento")
            ? null
            : (completedStage === "planejamento" && nextStage === "revisao")
              ? "planejamento"
              : completedStage === "edicao_videos"
                ? "video"
                : completedStage === "design"
                  ? "design"
                  : (task.post_type ?? undefined);

          const { data: { user } } = await currentUserPromise;
          const { data: newTask } = await sb.from("pm_tasks").insert({
            client_id: task.client_id,
            title: newTitle,
            description: task.description ?? null,
            stage_current: nextStage,
            due_date: nextDueDate,
            assignee_id: fixedAssignee !== undefined ? (fixedAssignee ?? null) : (task.assignee_id ?? null),
            watchers: fixedAssignee !== undefined ? fixedWatchers_ : (task.watchers ?? []),
            priority: task.priority,
            project_id: task.project_id ?? null,
            tags: task.tags ?? [],
            is_extra_demand: task.is_extra_demand,
            status_global: "backlog",
            post_type: resolvedPostType ?? null,
            origin_task_id: originId,
            created_by: user?.id,
          }).select().single();

          if (newTask) {
            // Awaited: invalidating the child-tasks query below before this insert lands
            // would refetch 0 rows, cache that empty result, and never refetch again —
            // the new task would look permanently empty even though the clone eventually
            // succeeds in the DB (reported bug: subtasks "disappearing" on stage advance).
            // Se a página fechar ou recarregar aqui, a etapa nova fica sem subtarefas e anexos: avisa antes de sair e mostra erro se a cópia falhar
            const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
            window.addEventListener("beforeunload", guard);
            try {
              await cloneChildrenToNewTask(newTask.id, nextStage);
            } catch (err) {
              console.error("Erro ao copiar subtarefas para a próxima etapa:", err);
              toast.error(`${stageLabel(nextStage)} foi criada, mas as subtarefas e os anexos não foram copiados. Avise o time antes de continuar.`);
            } finally {
              window.removeEventListener("beforeunload", guard);
            }
            // Copy parent-level comments to new task (background — comments aren't
            // gated by the same empty-cache trap, ok to keep non-blocking)
            void (async () => {
              const { data: parentComments } = await sb.from("pm_comments").select("*").eq("task_id", task.id);
              if (parentComments?.length) {
                await Promise.all(parentComments.map((c: any) => {
                  const { id: _id, created_at: _ca, ...rest } = c;
                  return sb.from("pm_comments").insert({ ...rest, task_id: newTask.id });
                }));
              }
            })().catch((err: any) => console.error("Error copying parent comments:", err));
          }

          queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
          queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
          queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
          queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
          queryClient.invalidateQueries({ queryKey: ["pm_activity_log"] });
        });
        return;
      }
    } catch (err) {
      console.error("Error advancing stage:", err);
      toast.error("Erro ao avançar etapa. Tente novamente.");
    }
  };

  const inferNextStagePostType = (nextStage: string) => nextStagePostTypeFilter(task, nextStage);

  const linkSearchFor = (nextStage: string, referenceDate: string) => ({
    clientId: task.client_id,
    stage: nextStage,
    postType: inferNextStagePostType(nextStage),
    referenceDate,
    excludeId: task.id,
  });
  const stageNameFor = (st: string) => PM_ACTIVE_STAGES.find((x) => x.key === st)?.label ?? st;

  // Abre a agenda de vínculo (avanço comum): destaca as tarefas da mesma cliente/etapa que dá para vincular
  const openLinkAgenda = (existing: { id: string; due_date: string; title: string }, nextStage: string, referenceDueDate?: string) => {
    const ref = existing.due_date ?? referenceDueDate ?? task.due_date ?? format(new Date(), "yyyy-MM-dd");
    setLinkPanes([{ key: "advance", stageLabel: stageNameFor(nextStage), search: linkSearchFor(nextStage, ref), existingTask: existing, defaultDate: ref }]);
    setLinkDialogOpen(true);
  };

  const findExistingAgendaTaskForStage = async (nextStage: string, referenceDueDate?: string) => {
    if (nextStage === "entrega") return null;

    const sb = supabase as any;
    const referenceDate = referenceDueDate ?? task.due_date ?? format(new Date(), "yyyy-MM-dd");
    const base = new Date(`${referenceDate}T12:00:00`);
    const monthStart = format(new Date(base.getFullYear(), base.getMonth(), 1), "yyyy-MM-dd");
    const monthEnd = format(new Date(base.getFullYear(), base.getMonth() + 1, 0), "yyyy-MM-dd");

    let query = sb
      .from("pm_tasks")
      .select("id, due_date, title")
      .eq("client_id", task.client_id)
      .eq("stage_current", nextStage)
      .neq("status_global", "concluido")
      .neq("status_global", "pausado")
      .eq("is_extra_demand", false)
      .is("deleted_at", null)
      .is("parent_task_id", null)
      .not("due_date", "is", null)
      .gte("due_date", monthStart)
      .lte("due_date", monthEnd)
      .neq("id", task.id)
      .order("due_date", { ascending: true })
      .limit(1);

    // Filter by post_type so this never cross-matches the wrong flavor of Revisão for
    // the same client/month (e.g. a Design task finding a Vídeo Revisão, or either
    // finding the unrelated Revisão (Planejamento) for that pauta). Planejamento → Revisão
    // used to skip this whole existing-task lookup entirely ("always isolated per pauta"),
    // but with no lookup, every "Desconcluir" + "Concluir" cycle on the same Planejamento
    // task created a brand new Revisão row instead of reusing the one still sitting there —
    // duplicates piled up in Cronograma/Agenda every time someone toggled it (reported as
    // the task being "muito bugada"). Matching on post_type: 'planejamento' (the sentinel
    // doAdvance itself stamps on that transition) finds that same isolated Revisão back,
    // without ever matching a Design/Vídeo materials Revisão.
    const inferredNextStagePostType = inferNextStagePostType(nextStage);
    if (inferredNextStagePostType) {
      query = query.eq("post_type", inferredNextStagePostType);
    }

    const { data: existing } = await query;


    return existing && existing.length > 0 ? existing[0] : null;
  };

  const advanceStage = async (completedStage: string, nextStage: string, newDueDate?: string) => {
    // Always check for existing agenda task regardless of date config
    const existing = await findExistingAgendaTaskForStage(nextStage, newDueDate);

    // PDF and Agendamento: auto-merge silently with notification (no dialog)
    if (existing && (nextStage === "pdf" || nextStage === "agendamento")) {
      toast.success(nextStage === "pdf" ? `Vinculado ao PDF do mês` : `Vinculado ao Agendamento do mês`);
      doAdvance(completedStage, nextStage, existing.due_date ?? newDueDate, existing.id);
      return;
    }

    if (existing) {
      setPendingAdvance({ completedStage, nextStage });
      openLinkAgenda(existing, nextStage, newDueDate);
      return;
    }

    doAdvance(completedStage, nextStage, newDueDate);
  };

  // Revert: go back to previous stage (undo concluído advance). Scoped by lineage
  // (origin_task_id), not title — an earlier version matched only by
  // client_id+stage+status+title, which for recurring content with repeated titles
  // (common month over month) could delete an unrelated task from a different cycle.
  const handleRevert = async () => {
    if (!task.stage_current || task.stage_current === "captacao") return;
    // Find the stage that points to the current stage
    const prevStage = Object.entries(flowConfig).find(([_, targets]) =>
      (targets as string[]).includes(task.stage_current)
    )?.[0];
    if (!prevStage) {
      toast.error("Não foi possível reverter");
      return;
    }

    const { data: { user } } = await supabase.auth.getUser();
    const sb = supabase as any;
    const originId = task.origin_task_id ?? task.id;

    // 1) Delete the snapshot pm_task created for the previous stage (concluído copy) —
    //    same lineage-scoped match handleAlteracao's own snapshot lookup uses.
    await sb
      .from("pm_tasks")
      .delete()
      .or(`id.eq.${originId},origin_task_id.eq.${originId}`)
      .eq("stage_current", prevStage)
      .eq("status_global", "concluido")
      .is("parent_task_id", null)
      .not("id", "eq", task.id);

    // 2) Soft-delete performance snapshot tasks for this pm_task + prevStage
    //    This triggers task_soft_delete_uncheck_magic to uncheck magic number & recalc scores
    await sb
      .from("tasks")
      .update({ deleted_at: new Date().toISOString(), deleted_by: user?.id ?? null })
      .like("description", `pm:${task.id}:${prevStage}%`)
      .is("deleted_at", null);

    // 3) Restore assignee from the previous stage
    const fixedAssignee = getFixedAssignee(stageAssignees, prevStage, task.client_id);
    const fixedWatchers = getFixedWatchers(stageAssignees, prevStage, task.client_id);
    const updates: any = { id: task.id, stage_current: prevStage as any };
    if (fixedAssignee !== undefined) {
      updates.assignee_id = fixedAssignee;
      updates.watchers = fixedWatchers;
    }
    updateTask.mutate(updates);

    // Revert child tasks too
    for (const child of childTasks) {
      const childUpdates: any = { id: child.id, stage_current: prevStage as any };
      if (fixedAssignee !== undefined) {
        childUpdates.assignee_id = fixedAssignee;
        childUpdates.watchers = fixedWatchers;
      }
      updateTask.mutate(childUpdates);
    }

    toast.success(`Revertido para ${stageLabel(prevStage)}`);
  };

  // ── Split task helper (creates or links to existing agenda task) ──
  const executeSplitTask = async (
    stage: string, stageLabel_: string, children: PmTask[], postType: string,
    dueDate: string, clientName: string, monthLabel: string | null, linkedTaskId?: string
  ) => {
    const sbx = supabase as any;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Não autenticado");

    const fixedAssignee = getFixedAssignee(stageAssignees, stage, task.client_id);
    const fixedWatchers_ = getFixedWatchers(stageAssignees, stage, task.client_id);

    const insertChildren = async (targetTaskId: string) => {
      // Preserve original creation order so the new stage shows subtasks in
      // the same sequence as Planejamento. Child tasks are queried elsewhere
      // ordered by created_at ascending — so we must:
      //  1) sort the source list by created_at, and
      //  2) insert SEQUENTIALLY (not via Promise.all) so created_at stays monotonic.
      const orderedChildren = [...children].sort((a, b) => {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        return ta - tb;
      });

      const inserted: Array<readonly [string, string]> = [];
      for (const child of orderedChildren) {
        const resolvedPostType = inferPmPostType(child, postType as PmPostType);
        const { data, error } = await sbx.from("pm_tasks").insert({
          client_id: child.client_id,
          title: child.title,
          description: child.description ?? null,
          stage_current: stage,
          assignee_id: fixedAssignee !== undefined ? (fixedAssignee ?? null) : (child.assignee_id ?? null),
          watchers: fixedAssignee !== undefined ? fixedWatchers_ : (child.watchers ?? []),
          parent_task_id: targetTaskId,
          post_key: child.post_key ?? child.id,
          tags: child.tags ?? [],
          is_extra_demand: child.is_extra_demand,
          status_global: "backlog",
          post_type: resolvedPostType ?? null,
          created_by: user.id,
        }).select("id").single();

        if (error || !data) throw error ?? new Error("Falha ao criar subtarefa");
        inserted.push([child.id, data.id] as const);
      }

      return Object.fromEntries(inserted) as Record<string, string>;
    };

    const copyAttachmentsAndCommentsInBackground = (targetTaskId: string, childIdMap: Record<string, string>) => {
      const allOldIds = [task.id, ...Object.keys(childIdMap)];
      void (async () => {
        // --- Attachments ---
        const { data: existingAtts } = await sbx.from("pm_attachments").select("*").in("task_id", allOldIds);
        if (existingAtts?.length) {
          await Promise.all(existingAtts.map((att: any) => {
            const { id: _id, created_at: _ca, task_id: oldTid, ...rest } = att;
            const newTid = oldTid === task.id ? targetTaskId : childIdMap[oldTid];
            if (!newTid) return Promise.resolve();
            // See cloneAttachmentRow above: a copied Drive-backed row needs its own
            // access_token, or it collides with the original and both start 404ing.
            if (rest.storage_provider === "drive" && rest.drive_file_id) {
              const token = randomToken();
              rest.access_token = token;
              rest.public_url = `https://bzzubzjbsjwuvchuhklr.supabase.co/functions/v1/drive-file-proxy/${rest.drive_file_id}.${extensionFor(rest.file_type)}?t=${token}`;
            }
            return sbx.from("pm_attachments").insert({ ...rest, task_id: newTid });
          }));
        }
        // --- Comments ---
        const { data: existingComments } = await sbx.from("pm_comments").select("*").in("task_id", allOldIds);
        if (existingComments?.length) {
          await Promise.all(existingComments.map((c: any) => {
            const { id: _id, created_at: _ca, task_id: oldTid, ...rest } = c;
            const newTid = oldTid === task.id ? targetTaskId : childIdMap[oldTid];
            if (!newTid) return Promise.resolve();
            return sbx.from("pm_comments").insert({ ...rest, task_id: newTid });
          }));
        }
      })()
        .catch((err) => console.error("Error copying split attachments/comments:", err))
        .finally(() => invalidatePmTaskQueries());
    };

    // Atividade: the old task says where its work went, the receiving task says where it came from
    const logTransition = (receivingTaskId: string, received: boolean) => {
      const detail = { from_stage: task.stage_current, to_stage: stage, from_task_id: task.id, from_title: task.title, subtasks: children.length };
      void sbx.from("pm_activity_log").insert([
        { entity_type: "task", entity_id: task.id, action: "stage_sent", metadata: { ...detail, to_task_id: receivingTaskId }, created_by: user.id },
        ...(received ? [{ entity_type: "task", entity_id: receivingTaskId, action: "stage_received", metadata: detail, created_by: user.id }] : []),
      ]).then(() => queryClient.invalidateQueries({ queryKey: ["pm_activity_log"] }), () => {});
    };

    if (linkedTaskId) {
      logTransition(linkedTaskId, true);
      const linkedUpdates: any = { id: linkedTaskId, status_global: "backlog" as any };
      if (fixedAssignee !== undefined) {
        linkedUpdates.assignee_id = fixedAssignee;
        linkedUpdates.watchers = fixedWatchers_;
      }
      updateTask.mutate(linkedUpdates);

      const linkedChildMap = await insertChildren(linkedTaskId);
      copyAttachmentsAndCommentsInBackground(linkedTaskId, linkedChildMap);
      invalidatePmTaskQueries();
      return;
    }

    const title = monthLabel
      ? `${clientName} - ${stageLabel_} - ${monthLabel}`
      : `${clientName} - ${stageLabel_}`;
    const originId = task.origin_task_id ?? task.id;
    const newTask = await createTask.mutateAsync({
      client_id: task.client_id,
      title,
      description: task.description ?? undefined,
      stage_current: stage,
      due_date: dueDate,
      assignee_id: fixedAssignee !== undefined ? (fixedAssignee ?? undefined) : (task.assignee_id ?? undefined),
      watchers: fixedAssignee !== undefined ? fixedWatchers_ : (task.watchers ?? []),
      priority: task.priority,
      project_id: task.project_id ?? undefined,
      tags: task.tags ?? [],
      is_extra_demand: task.is_extra_demand,
      status_global: "backlog",
      post_type: postType,
      origin_task_id: originId,
      activityMeta: { from_stage: task.stage_current, to_stage: stage, from_task_id: task.id, from_title: task.title, subtasks: children.length },
    });
    logTransition(newTask.id, false);

    const newChildMap = await insertChildren(newTask.id);
    copyAttachmentsAndCommentsInBackground(newTask.id, newChildMap);
    invalidatePmTaskQueries();
  };

  const finalizePlanejamentoCompletion = async (deferred: { allIds: string[]; completedStage: string; snapshotDueDate: string }) => {
    const sb = supabase as any;

    // Optimistic cache update — mark as completed NOW (after all splits are done)
    const optimisticUpdater = (old: PmTask[] | undefined) => old?.map((item) => {
      if (item.id === task.id) {
        return { ...item, stage_current: deferred.completedStage as any, status_global: "concluido" as any, due_date: deferred.snapshotDueDate };
      }
      if (deferred.allIds.includes(item.id)) {
        return { ...item, status_global: "concluido" as any };
      }
      return item;
    });
    queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_tasks"] }, optimisticUpdater);
    queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks"] }, optimisticUpdater);
    queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks_all"] }, optimisticUpdater);

    // DB writes — mark parent + children as concluído
    void Promise.all([
      sb.from("pm_tasks").update({ stage_current: deferred.completedStage, status_global: "concluido", due_date: deferred.snapshotDueDate }).eq("id", task.id),
      ...(deferred.allIds.length > 1
        ? [sb.from("pm_tasks").update({ status_global: "concluido" }).in("id", deferred.allIds.filter((id: string) => id !== task.id))]
        : []),
    ]).catch((e: any) => console.error("Error marking planejamento as done:", e));

    // Sync scoring
    syncCompletedStage(deferred.completedStage);
    invalidatePmTaskQueries();
    toast.success("Planejamento concluído!");
  };

  const processSplitQueue = async (
    splits: { stage: string; stageLabel: string; children: PmTask[]; postType: string; dueDate?: string }[],
    snapshotDueDate: string, nextDueDate: string, clientName: string, monthLabel: string | null,
    deferredCompletion?: { allIds: string[]; completedStage: string; snapshotDueDate: string }
  ) => {
    if (splits.length === 0) {
      if (deferredCompletion) {
        await finalizePlanejamentoCompletion(deferredCompletion);
      }
      setLinkDialogOpen(false);
      setLinkPanes([]);
      setSplitBatch(null);
      toast.success("Próximas tarefas prontas.");
      return;
    }

    // Cascata: cada ramo (Design / Vídeo) pode ter a sua data planejada.
    const lookups = await Promise.all(splits.map(async (sp) => {
      const due = sp.dueDate ?? nextDueDate;
      return { sp, due, existing: await findExistingAgendaTaskForStage(sp.stage, due) };
    }));

    // Já existe tarefa da mesma cliente em algum dos ramos: abre as agendas lado a lado para escolher
    if (lookups.some((l) => l.existing)) {
      setSplitBatch({
        splits: lookups.map((l) => ({ stage: l.sp.stage, stageLabel: l.sp.stageLabel, children: l.sp.children, postType: l.sp.postType, dueDate: l.due })),
        snapshotDueDate, nextDueDate, clientName, monthLabel, deferredCompletion,
      });
      setLinkPanes(lookups.map((l) => ({
        key: l.sp.stage,
        stageLabel: l.sp.stageLabel,
        search: linkSearchFor(l.sp.stage, l.existing?.due_date ?? l.due),
        existingTask: l.existing,
        defaultDate: l.due,
      })));
      setLinkDialogOpen(true);
      return;
    }

    for (const l of lookups) {
      try {
        await executeSplitTask(l.sp.stage, l.sp.stageLabel, l.sp.children, l.sp.postType, l.due, clientName, monthLabel);
      } catch (err) {
        console.error("bg split error:", err);
      }
    }
    await processSplitQueue([], snapshotDueDate, nextDueDate, clientName, monthLabel, deferredCompletion);
  };

  // The PDF stage is when the trigger links a task to a calendar_publications row
  // (see pm_task_pdf_stage_to_calendar) — don't let the team mark the PDF step done
  // until that entry actually has date/time/caption set, or it silently completes
  // the task while the Cronograma still shows the cycle as incomplete. Shared by the
  // parent-task "Concluir" flow (handleConcluido) and the subtask quick-complete
  // buttons below, since both can mark a pdf-stage task as concluído.
  //
  // A parent task with children (e.g. "[Cliente] - PDF - Mês") never gets its own
  // calendar_publications row — the trigger skips it and links each child instead
  // (see pm_task_pdf_stage_to_calendar). So concluding the parent has to check every
  // pdf-stage child's calendar entry, not the parent's own (nonexistent) one.
  const blockedByIncompleteCalendar = async (checkTask: PmTask, children: PmTask[] = []) => {
    if (checkTask.stage_current !== "pdf") return false;
    const sb = supabase as any;
    // "Capa" tasks only exist to hand off a cover image to a sibling publication (see
    // useCapaTaskIds/useCoverCandidates) — they never carry their own scheduled post, so
    // requiring date/horário/legenda on them would block conclusion over fields that were
    // never meant to be filled in.
    const isCapaTask = (t: PmTask) => (t.tags ?? []).some((tag) => tag.split(":")[0].trim().toLowerCase() === "capa");
    const pdfChildren = children.filter((c) => c.stage_current === "pdf");
    const candidates = (pdfChildren.length > 0 ? pdfChildren : [checkTask]).filter((c) => !isCapaTask(c));
    if (candidates.length === 0) return false;
    const idsToCheck = candidates.map((c) => c.id);

    const { data: pubs } = await sb
      .from("calendar_publications")
      .select("task_id, caption, publish_date, publish_time")
      .in("task_id", idsToCheck)
      .is("deleted_at", null);
    if (!pubs || pubs.length === 0) return false;

    const incomplete = (pubs as { task_id: string; caption: string | null; publish_date: string | null; publish_time: string | null }[])
      .filter((p) => !p.publish_date || !p.publish_time || !p.caption?.trim())
      .map((p) => {
        const missing: string[] = [];
        if (!p.publish_date) missing.push("Data");
        if (!p.publish_time) missing.push("Horário");
        if (!p.caption?.trim()) missing.push("Legenda");
        const t = candidates.find((c) => c.id === p.task_id);
        return t ? { task: t, missing } : null;
      })
      .filter((x): x is { task: PmTask; missing: string[] } => x !== null);
    if (incomplete.length === 0) return false;

    // Mirrors the Cronograma's own "Ciclo incompleto" dialog (same title/copy/behavior)
    // so the team sees one consistent message regardless of where they tried to conclude.
    setIncompleteDialogItems(incomplete);
    return true;
  };

  const handleConcluido = async () => {
    if (isDone) return;
    const completedStage = task.stage_current;

    if (await blockedByIncompleteCalendar(task, childTasks)) return;

    notifyTaskCompletion();

    // Cascata: if this piece of work has a plan of dates, finishing this step late slides the following ones,
    // and the next stage(s) come out with their planned date instead of the per-stage rule.
    let planned: CascadePlan | null = null;
    try {
      const rootId = task.origin_task_id ?? task.id;
      const taskPlan = await fetchTaskPlan(rootId);
      if (taskPlan) {
        const doneKey = stepKeyFor(completedStage, task.post_type);
        const today = format(new Date(), "yyyy-MM-dd");
        planned = taskPlan.push_on_delay ? pushPlan(taskPlan.steps, taskPlan.plan, doneKey, today, taskPlan.business_days) : taskPlan.plan;
        if (planned !== taskPlan.plan) await saveTaskPlan(rootId, planned);
        queryClient.invalidateQueries({ queryKey: ["pm_task_plan"] });
      }
    } catch (err) {
      console.error("Cascade plan lookup failed (falling back to stage rules):", err);
      planned = null;
    }
    // Which plan step a (completed → next) transition lands on; reviews are told apart by what they review.
    const nextPlanKey = (completed: string, next: string) =>
      next === "revisao"
        ? completed === "planejamento" ? "revisao_plan" : completed === "design" ? "revisao_design" : completed === "edicao_videos" ? "revisao_video" : "revisao"
        : next;

    // ═══ CAPTAÇÃO: just mark as done, no stage advancement ═══
    if (completedStage === "captacao") {
      const sb = supabase as any;
      const allIds = [task.id, ...childTasks.map(c => c.id)];
      await sb.from("pm_tasks")
        .update({ stage_current: "captacao", status_global: "concluido" })
        .in("id", allIds);
      // Sync scoring for captação
      syncCompletedStage(completedStage);
      queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
      queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
      queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
      queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
      toast.success("Captação concluída!");
      return;
    }

    // ═══ PERIODIC / CUSTOM STAGES (e.g. Reunião): standalone — just mark as done, no flow ═══
    if (task.periodic_stage_key) {
      const sb = supabase as any;
      const allIds = [task.id, ...childTasks.map(c => c.id)];
      await sb.from("pm_tasks")
        .update({ status_global: "concluido" })
        .in("id", allIds);
      // Sync scoring for periodic stage — creates mirror rows in `tasks` and recomputes performance
      await syncCompletedStage(task.stage_current);
      queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
      queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
      queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
      queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
      toast.success("Tarefa concluída!");
      return;
    }

    // ═══ EXTRA DEMAND ═══
    if (extraLike) {
      // Special case: planejamento extra demand with video/design children →
      // distribute into Vídeo + Design (same split logic as revisão→split),
      // skipping the revisão step.
      if (completedStage === "planejamento" && extraFlows) {
        const alreadySplit = childTasks.some(
          (c) => c.stage_current === "design" || c.stage_current === "edicao_videos"
        );
        if (!alreadySplit) {
          const { inferPmPostType } = await import("../utils/infer-pm-post-type");
          const videoChildren: PmTask[] = [];
          const designChildren: PmTask[] = [];
          for (const c of childTasks) {
            const inferred = inferPmPostType(c);
            if (inferred === "video") videoChildren.push(c);
            else if (inferred === "design") designChildren.push(c);
          }
          const hasVideo = videoChildren.length > 0;
          const hasDesign = designChildren.length > 0;

          if (hasVideo || hasDesign) {
            const dateConfigEd = transitionDates[task.stage_current];
            let newDueDateEd: string | undefined;
            if (typeof dateConfigEd === "number") {
              newDueDateEd = nextDueKey(task.due_date, dateConfigEd, lateRule);
            }
            const snapshotDueDate = task.due_date ?? format(new Date(), "yyyy-MM-dd");
            const allIds = [task.id, ...childTasks.map(c => c.id)];
            const clientName = clientsMap[task.client_id] || task.title.split(" - ")[0];
            let monthLabel: string | null = null;
            if (task.due_date) {
              const raw = format(parseISO(task.due_date), "MMMM", { locale: ptBR });
              monthLabel = raw.charAt(0).toUpperCase() + raw.slice(1);
            }
            const nextDueDate = newDueDateEd ?? nextDueKey(snapshotDueDate, 1, lateRule);

            const splits: { stage: string; stageLabel: string; children: PmTask[]; postType: string }[] = [];
            if (hasVideo) splits.push({ stage: "edicao_videos", stageLabel: "Vídeo", children: videoChildren, postType: "video" });
            if (hasDesign) splits.push({ stage: "design", stageLabel: "Design", children: designChildren, postType: "design" });

            const deferredCompletion = { allIds, completedStage, snapshotDueDate };
            try {
              await processSplitQueue(splits, snapshotDueDate, nextDueDate, clientName, monthLabel, deferredCompletion);
            } catch (err) {
              console.error("Error processing extra-demand planejamento splits:", err);
              invalidatePmTaskQueries();
              toast.error("Erro ao criar próximas tarefas. Tente novamente.");
            }
            return;
          }
        }
      }

      // Not following the flow: mark as done, and (per the rule set in the flow studio) move it to Entregue
      if (!extraFlows) {
        const sb = supabase as any;
        const allIds = [task.id, ...childTasks.map(c => c.id)];
        const deliver = extraOut === "deliver" && task.stage_current !== "entrega";
        await sb.from("pm_tasks")
          .update({ status_global: "concluido", ...(deliver ? { stage_current: "entrega" } : {}) })
          .in("id", allIds);
        syncCompletedStage(completedStage);
        queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
        queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
        queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
        queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
        toast.success(deliver ? "Demanda extra entregue!" : "Demanda extra concluída!");
        return;
      }
      // "Segue o fluxo normal": falls through to the regular stage flow below
    }

    // Vídeo/Design seguem sempre o fluxo padrão (→ Revisão → PDF), inclusive
    // quando criados manualmente fora do fluxo de Planejamento.

    const dateConfig = transitionDates[task.stage_current];

    // Calculate new due date
    let newDueDate: string | undefined;

    if (typeof dateConfig === "number") {
      newDueDate = nextDueKey(task.due_date, dateConfig, lateRule);
    }

    // Revisão (Planejamento) aprovada → só agora distribui em Vídeo + Design.
    // Revisões de materiais (post_type design/video) seguem o fluxo normal para PDF.
    if (completedStage === "revisao" && isPlanejamentoReview) {
      const alreadySplit = childTasks.some(
        (c) => c.stage_current === "design" || c.stage_current === "edicao_videos"
      );
      if (!alreadySplit) {
        // Use inferPmPostType to catch children without explicit post_type
        const { inferPmPostType } = await import("../utils/infer-pm-post-type");
        const videoChildren: PmTask[] = [];
        const designChildren: PmTask[] = [];
        for (const c of childTasks) {
          const inferred = inferPmPostType(c);
          if (inferred === "video") videoChildren.push(c);
          else if (inferred === "design") designChildren.push(c);
        }
        const hasVideo = videoChildren.length > 0;
        const hasDesign = designChildren.length > 0;

        console.log("[handleConcluido] revisao→split check:", {
          childCount: childTasks.length,
          videoCount: videoChildren.length,
          designCount: designChildren.length,
        });

        if (hasVideo || hasDesign) {
          const snapshotDueDate = task.due_date ?? format(new Date(), "yyyy-MM-dd");
          const allIds = [task.id, ...childTasks.map(c => c.id)];

          const clientName = clientsMap[task.client_id] || task.title.split(" - ")[0];
          let monthLabel: string | null = null;
          if (task.due_date) {
            const raw = format(parseISO(task.due_date), "MMMM", { locale: ptBR });
            monthLabel = raw.charAt(0).toUpperCase() + raw.slice(1);
          }
          const nextDueDate = planned?.design ?? planned?.edicao_videos ?? newDueDate ?? nextDueKey(snapshotDueDate, 1, lateRule);

          const splits: { stage: string; stageLabel: string; children: PmTask[]; postType: string; dueDate?: string }[] = [];
          if (hasVideo) splits.push({ stage: "edicao_videos", stageLabel: "Vídeo", children: videoChildren, postType: "video", dueDate: planned?.edicao_videos });
          if (hasDesign) splits.push({ stage: "design", stageLabel: "Design", children: designChildren, postType: "design", dueDate: planned?.design });

          const deferredCompletion = { allIds, completedStage, snapshotDueDate };

          try {
            await processSplitQueue(splits, snapshotDueDate, nextDueDate, clientName, monthLabel, deferredCompletion);
          } catch (err) {
            console.error("Error processing revisao splits:", err);
            invalidatePmTaskQueries();
            toast.error("Erro ao criar próximas tarefas. Tente novamente.");
          }
          return;
        }
      }
      // Se já houve split (segunda revisão), cai no fluxo normal: revisao → pdf
    }

    // Default flow for other stages
    let resolvedNextStages = nextStages;

    // Cascata: the plan already knows when the next stage is due — use it and skip the "escolher data" prompt.
    const planDue = planned && resolvedNextStages.length === 1 ? planned[nextPlanKey(completedStage, resolvedNextStages[0])] : undefined;
    if (planDue) newDueDate = planDue;

    // Multiple next stages → show stage choice first
    if (resolvedNextStages.length > 1) {
      setPendingCompletedStage(completedStage);
      setPendingDueDate(newDueDate);
      setStageChoiceOptions(resolvedNextStages);
      setStageChoiceOpen(true);
      return;
    }

    // Single next stage → check for existing agenda task
    if (resolvedNextStages.length === 1) {
      const existing = await findExistingAgendaTaskForStage(resolvedNextStages[0], newDueDate ?? task.due_date ?? format(new Date(), "yyyy-MM-dd"));
      if (existing) {
        setPendingAdvance({ completedStage, nextStage: resolvedNextStages[0] });
        openLinkAgenda(existing, resolvedNextStages[0], newDueDate ?? task.due_date ?? undefined);
        return;
      }
    }

    // No existing task found — if dateConfig is "pick", show date picker
    if (dateConfig === "pick" && !planDue) {
      setPendingCompletedStage(completedStage);
      setCompletionDate(format(nextDueBase(task.due_date, lateRule), "yyyy-MM-dd"));
      setCompletionDateOpen(true);
      return;
    }

    // No "pick" — advance directly
    if (resolvedNextStages.length === 0) {
      advanceStage(completedStage, "entrega", newDueDate);
    } else if (resolvedNextStages.length === 1) {
      advanceStage(completedStage, resolvedNextStages[0], newDueDate);
    }
  };

  const handleConfirmCompletionDate = () => {
    const completedStage = pendingCompletedStage;
    const newDueDate = completionDate || undefined;

    // Resolve next stages
    let resolvedNext = nextStages;

    if (resolvedNext.length === 0) {
      advanceStage(completedStage, "entrega", newDueDate);
    } else if (resolvedNext.length === 1) {
      advanceStage(completedStage, resolvedNext[0], newDueDate);
    } else {
      setPendingDueDate(newDueDate);
      setStageChoiceOptions(resolvedNext);
      setStageChoiceOpen(true);
    }
    setCompletionDateOpen(false);
  };

  const handleChooseNextStage = (stageKey: string) => {
    const completedStage = pendingCompletedStage || task.stage_current;
    advanceStage(completedStage, stageKey, pendingDueDate);
    setStageChoiceOpen(false);
    setPendingDueDate(undefined);
  };

  const handleAlteracao = async () => {
    const sb = supabase as any;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const originId = task.origin_task_id ?? task.id;
    // Always relative to today, never to the task's own (possibly stale) due_date — see
    // computeAlteracaoDueDate's doc comment for why this matters specifically here.
    const newAltDueDate = computeAlteracaoDueDate(transitionDates);

    // Detect if children have mixed post_types (both video and design)
    const childPostTypes = new Set(
      childTasks.map((c) => c.post_type).filter(Boolean) as string[],
    );
    const hasMixedChildren = childPostTypes.has("video") && childPostTypes.has("design");

    // One answer for "where does this alteration come from?", resolved by the shared rule (saved origin → planning → subtasks →
    // post type → ... → title/tags only as a last resort), instead of OR-ing title and tag clues that could flip design into video.
    const { origin: resolvedOrigin } = resolveAlterationOrigin(task, childTasks.map((c) => c.post_type));
    const isPautaReview = resolvedOrigin === "planejamento";
    const previousWorkStage = resolvedOrigin ? WORK_STAGE_BY_ORIGIN[resolvedOrigin] : "design";
    const resolvedAlteracaoPostType = hasMixedChildren ? null : (resolvedOrigin ?? "design");
    const alterationOriginToSave = hasMixedChildren ? (isPautaReview ? "planejamento" : null) : resolvedAlteracaoPostType;

    // Who receives it when nobody held the stage before: the person set for this kind of alteration, else the one of the work stage
    const fixedFor = (origin: AlterationOrigin | null, workStage: string) => ({
      assignee: (origin && getFixedAssignee(stageAssignees, ALTERATION_KEY_BY_ORIGIN[origin], task.client_id)) ?? getFixedAssignee(stageAssignees, workStage, task.client_id),
      watchers: (origin && getFixedWatchers(stageAssignees, ALTERATION_KEY_BY_ORIGIN[origin], task.client_id)?.length ? getFixedWatchers(stageAssignees, ALTERATION_KEY_BY_ORIGIN[origin], task.client_id) : null) ?? getFixedWatchers(stageAssignees, workStage, task.client_id),
    });
    const getAssigneeForPostType = (pt: string | null) => fixedFor(pt === "video" ? "video" : "design", pt === "video" ? "edicao_videos" : "design").assignee;
    const getWatchersForPostType = (pt: string | null) => fixedFor(pt === "video" ? "video" : "design", pt === "video" ? "edicao_videos" : "design").watchers;

    const previousStageFixed = fixedFor(resolvedOrigin, previousWorkStage);
    const previousStageAssignee = previousStageFixed.assignee;
    const previousStageWatchers = previousStageFixed.watchers;

    // For mixed children, skip snapshot-based routing — just move to alteração with per-child assignees
    if (hasMixedChildren) {
      // Alteração do Planejamento: os posts de Design/Vídeo ainda não foram para ninguém, então ficam com quem planejou
      // (antes iam para as pessoas de Design e Vídeo, que não têm nada a ver com a alteração do plano).
      const planAssignee = isPautaReview
        ? await findActualPreviousAssignee(originId, "planejamento", "planejamento", previousStageAssignee ?? null)
        : previousStageAssignee;
      const updates: any = {
        id: task.id,
        stage_current: "alteracoes" as any,
        assignee_id: (isPautaReview ? planAssignee : previousStageAssignee) ?? null,
        watchers: previousStageWatchers,
        due_date: newAltDueDate,
        // Planejamento has mixed Design/Vídeo children, but the parent must stay PLAN
        // so returning from Alteração reopens REV/PLAN instead of falling back to REV/DSG.
        post_type: isPautaReview ? "planejamento" : null,
        alteration_origin: alterationOriginToSave,
        alteration_requested_by: user.id,
      };
      updateTask.mutate(updates);

      for (const child of childTasks) {
        const childPt = child.post_type ?? "design";
        if (isPautaReview) {
          updateTask.mutate({
            id: child.id,
            stage_current: "alteracoes" as any,
            assignee_id: planAssignee ?? null,
            watchers: previousStageWatchers,
            due_date: newAltDueDate,
            post_type: childPt,
            alteration_origin: "planejamento",
          } as any);
          continue;
        }
        const childStage = childPt === "video" ? "edicao_videos" : "design";
        const childAssignee = await findActualPreviousAssignee(
          originId,
          childStage,
          childPt,
          getAssigneeForPostType(childPt) ?? previousStageAssignee ?? null,
        );
        updateTask.mutate({
          id: child.id,
          stage_current: "alteracoes" as any,
          assignee_id: childAssignee,
          watchers: getWatchersForPostType(childPt) ?? previousStageWatchers,
          due_date: newAltDueDate,
          post_type: childPt,
          alteration_origin: childPt === "video" ? "video" : "design",
        } as any);
      }

      await sb
        .from("pm_subtasks")
        .update({ status: "nao_iniciado" })
        .eq("task_id", task.id);

      toast.success("Tarefa enviada para Alteração (Design + Vídeo)");
      return;
    }

    let previousSnapshot: any = null;

    // Filter snapshots strictly by post_type to avoid cross-contamination between
    // design and video branches that share the same origin_task_id.
    let snapshotQuery = sb
      .from("pm_tasks")
      .select("id, assignee_id, watchers, stage_current, post_type, tags")
      .or(`id.eq.${originId},origin_task_id.eq.${originId}`)
      .eq("stage_current", previousWorkStage)
      .eq("status_global", "concluido")
      .is("parent_task_id", null)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(5);

    // Add strict post_type filter so we never pick a snapshot from the other branch
    if (resolvedAlteracaoPostType && resolvedAlteracaoPostType !== "planejamento") {
      snapshotQuery = snapshotQuery.eq("post_type", resolvedAlteracaoPostType);
    }

    const { data: snapshots } = await snapshotQuery;

    if (snapshots?.length) {
      previousSnapshot = snapshots[0];
    }

    if (previousSnapshot) {
      const resolvedPreviousAssignee = previousSnapshot.assignee_id ?? previousStageAssignee ?? null;
      const resolvedPreviousWatchers = previousSnapshot.watchers?.length
        ? previousSnapshot.watchers
        : previousStageWatchers;

      const prevUpdates: any = {
        id: previousSnapshot.id,
        stage_current: "alteracoes" as any,
        status_global: "em_andamento" as any,
        assignee_id: resolvedPreviousAssignee,
        watchers: resolvedPreviousWatchers,
        due_date: newAltDueDate,
        post_type: previousSnapshot.post_type ?? resolvedAlteracaoPostType,
        alteration_origin: alterationOriginToSave,
        alteration_requested_by: user.id,
        // O que a pessoa que revisou escreveu em cada subtarefa fica nesta revisão (que vai para "pausado"): leva junto para a tarefa
        // que reabre em Alteração, senão a alteração chegava sem nenhum motivo.
        revision_notes: (task as any).revision_notes ?? null,
      };
      updateTask.mutate(prevUpdates);

      const { data: prevChildren } = await sb
        .from("pm_tasks")
        .select("id")
        .eq("parent_task_id", previousSnapshot.id);
      if (prevChildren?.length) {
        for (const pc of prevChildren) {
          await sb.from("pm_tasks").update({ deleted_at: new Date().toISOString(), deleted_by: user.id }).eq("id", pc.id);
        }
      }

      for (const child of childTasks) {
        updateTask.mutate({
          id: child.id,
          parent_task_id: previousSnapshot.id,
          stage_current: "alteracoes" as any,
          status_global: "backlog" as any,
          assignee_id: resolvedPreviousAssignee,
          watchers: resolvedPreviousWatchers,
          due_date: newAltDueDate,
          post_type: child.post_type ?? previousSnapshot.post_type ?? resolvedAlteracaoPostType,
          alteration_origin: alterationOriginToSave,
        } as any);
      }

      await sb
        .from("pm_subtasks")
        .update({ status: "nao_iniciado" })
        .eq("task_id", previousSnapshot.id);

      await sb
        .from("pm_attachments")
        .update({ task_id: previousSnapshot.id })
        .eq("task_id", task.id);

      updateTask.mutate({
        id: task.id,
        status_global: "pausado" as any,
      });

      toast.success("Tarefa retornou para alteração no responsável anterior");
    } else {
      const resolvedPreviousAssignee = await findActualPreviousAssignee(
        originId,
        previousWorkStage,
        resolvedAlteracaoPostType,
        previousStageAssignee ?? null,
      );
      const resolvedPreviousWatchers = previousStageWatchers;

      const updates: any = {
        id: task.id,
        stage_current: "alteracoes" as any,
        assignee_id: resolvedPreviousAssignee,
        watchers: resolvedPreviousWatchers,
        due_date: newAltDueDate,
        post_type: resolvedAlteracaoPostType,
        alteration_origin: alterationOriginToSave,
        alteration_requested_by: user.id,
      };
      updateTask.mutate(updates);

      for (const child of childTasks) {
        updateTask.mutate({
          id: child.id,
          stage_current: "alteracoes" as any,
          assignee_id: resolvedPreviousAssignee,
          watchers: resolvedPreviousWatchers,
          due_date: newAltDueDate,
          post_type: child.post_type ?? resolvedAlteracaoPostType,
          alteration_origin: alterationOriginToSave,
        } as any);
      }

      await sb
        .from("pm_subtasks")
        .update({ status: "nao_iniciado" })
        .eq("task_id", task.id);

      toast.success("Tarefa enviada para Alteração no responsável anterior");
    }
  };

  const handleReturnFromAlteracao = async () => {
    try {
    const sb = supabase as any;
    const originId = task.origin_task_id ?? task.id;

    // Where this alteration came from is read from what was saved when it entered "alteracoes" (see resolveAlterationOrigin):
    // it is never re-guessed from the title or tags, which used to send a design alteration back as a video one.
    const resolved = resolveAlterationOrigin(task, childTasks.map((c) => c.post_type));
    // A planning with design AND video posts has no single origin, but it is a planning alteration
    const origin: AlterationOrigin | null = resolved.mixed && task.stage_current === "alteracoes" ? "planejamento" : resolved.origin;
    const originalStage = origin ? WORK_STAGE_BY_ORIGIN[origin] : "design";
    const resolvedReturnPostType = origin ?? "design";

    // Find the paused revisão task in the same lineage to reactivate
    let revisaoQuery = sb
      .from("pm_tasks")
      .select("id, assignee_id, watchers, post_type")
      .or(`id.eq.${originId},origin_task_id.eq.${originId}`)
      .eq("stage_current", "revisao")
      .eq("status_global", "pausado")
      .is("parent_task_id", null)
      .order("updated_at", { ascending: false })
      .limit(1);

    revisaoQuery = revisaoQuery.eq("post_type", resolvedReturnPostType);

    const { data: pausedRevisao } = await revisaoQuery;

    if (pausedRevisao && pausedRevisao.length > 0) {
      const revisaoTask = pausedRevisao[0];

      // Mark the current alteração task back as concluído at its original stage
      await updateTask.mutateAsync({
        id: task.id,
        stage_current: originalStage as any,
        status_global: "concluido" as any,
        post_type: task.post_type ?? revisaoTask.post_type ?? resolvedReturnPostType,
      });

      // Mark children as concluído too. Cada passo espera o anterior terminar: antes, tudo saía em paralelo e, se a segunda mudança chegasse
      // antes da primeira, subtarefas ficavam presas em "alteração" e voltavam para Minhas tarefas mesmo com o ajuste já feito.
      await Promise.all(childTasks.map((child) => updateTask.mutateAsync({
        id: child.id,
        stage_current: originalStage as any,
        status_global: "concluido" as any,
        post_type: child.post_type ?? task.post_type ?? revisaoTask.post_type ?? resolvedReturnPostType,
      } as any)));

      // Transfer attachments back to revisão
      await sb
        .from("pm_attachments")
        .update({ task_id: revisaoTask.id })
        .eq("task_id", task.id);

      // Reactivate the revisão task — use revisao_pauta key for planejamento returns
      // Mesmo revisor da 1ª rodada: planejamento → revisao_pauta, design → revisao_design, vídeo → revisao_video (antes caía no "revisao" genérico
      // e a segunda rodada ia para outra pessoa, ex.: a Isadora em vez do Diretor de Arte).
      const revisaoAssigneeKey = resolveAssigneeStageKey(originalStage, "revisao");
      const fixedAssignee = getFixedAssignee(stageAssignees, revisaoAssigneeKey, task.client_id);
      const fixedWatchers = getFixedWatchers(stageAssignees, revisaoAssigneeKey, task.client_id);
      const revisaoUpdates: any = {
        id: revisaoTask.id,
        status_global: "backlog" as any,
        post_type: task.post_type ?? revisaoTask.post_type ?? resolvedReturnPostType,
      };
      if (fixedAssignee !== undefined) {
        revisaoUpdates.assignee_id = fixedAssignee;
        revisaoUpdates.watchers = fixedWatchers;
      }
      await updateTask.mutateAsync(revisaoUpdates);

      // Transfer children from this task to revisão
      await Promise.all(childTasks.map((child) => updateTask.mutateAsync({
        id: child.id,
        parent_task_id: revisaoTask.id,
        stage_current: "revisao" as any,
        status_global: "backlog" as any,
        post_type: child.post_type ?? task.post_type ?? revisaoTask.post_type ?? resolvedReturnPostType,
      } as any)));

      // Ao abrir a alteração, as subtarefas que esta tarefa tinha em Design foram escondidas (veja handleAlteracao) e as da revisão vieram para cá.
      // Agora que elas voltaram para a Revisão, a tarefa concluída de Design fica com uma cópia da versão ajustada (subtarefas e arquivos),
      // senão ela ficava sem nenhum conteúdo. A cópia nasce sem responsável para não disparar aviso de "nova tarefa" para ninguém.
      try {
        const { data: { user: copyUser } } = await supabase.auth.getUser();
        const baseTime = Date.now();
        const stampByChild = new Map(childTasks.map((c, i) => [c.id, new Date(baseTime + i).toISOString()]));
        const { data: copies, error: copyError } = await sb.from("pm_tasks").insert(childTasks.map((child) => ({
          client_id: child.client_id,
          title: child.title,
          description: child.description ?? null,
          stage_current: originalStage,
          status_global: "concluido",
          assignee_id: null,
          watchers: [],
          parent_task_id: task.id,
          post_key: child.post_key ?? child.id,
          tags: child.tags ?? [],
          is_extra_demand: child.is_extra_demand,
          post_type: child.post_type ?? task.post_type ?? revisaoTask.post_type ?? resolvedReturnPostType,
          due_date: child.due_date ?? null,
          created_by: copyUser?.id,
          created_at: stampByChild.get(child.id),
        }))).select("id, created_at");
        if (copyError) throw copyError;
        const copyIdByStamp = new Map<string, string>((copies ?? []).map((row: any): [string, string] => [new Date(row.created_at).toISOString(), row.id]));
        const copyIdByChild: Record<string, string> = {};
        for (const child of childTasks) {
          const copyId = copyIdByStamp.get(stampByChild.get(child.id)!);
          if (copyId) copyIdByChild[child.id] = copyId;
        }
        const { data: childAtts } = await sb.from("pm_attachments").select("*").in("task_id", Object.keys(copyIdByChild));
        await Promise.all((childAtts ?? []).map((att: any) => {
          const { id: _id, created_at: _ca, ...rest } = att;
          // Cada linha do Drive precisa do próprio token (veja cloneAttachmentRow em doAdvance)
          if (rest.storage_provider === "drive" && rest.drive_file_id) {
            const token = randomToken();
            rest.access_token = token;
            rest.public_url = `https://bzzubzjbsjwuvchuhklr.supabase.co/functions/v1/drive-file-proxy/${rest.drive_file_id}.${extensionFor(rest.file_type)}?t=${token}`;
          }
          return sb.from("pm_attachments").insert({ ...rest, task_id: copyIdByChild[att.task_id] });
        }));
      } catch (err) {
        console.error("Erro ao guardar a versão ajustada no Design:", err);
        toast.warning("Ajuste concluído, mas não consegui guardar a cópia da versão ajustada no Design.");
      }

      toast.success("Ajuste concluído. Retornou para Revisão");
    } else {
      // Fallback: no paused revisão found, just change stage on current task
      const fallbackAssigneeKey = resolveAssigneeStageKey(originalStage, "revisao");
      const fixedAssignee = getFixedAssignee(stageAssignees, fallbackAssigneeKey, task.client_id);
      const fixedWatchers = getFixedWatchers(stageAssignees, fallbackAssigneeKey, task.client_id);

      const updates: any = {
        id: task.id,
        stage_current: "revisao" as any,
        post_type: task.post_type ?? resolvedReturnPostType,
      };
      if (fixedAssignee !== undefined) {
        updates.assignee_id = fixedAssignee;
        updates.watchers = fixedWatchers;
      }
      await updateTask.mutateAsync(updates);

      await Promise.all(childTasks.map((child) => {
        const childUpdates: any = {
          id: child.id,
          stage_current: "revisao" as any,
        };
        if (fixedAssignee !== undefined) {
          childUpdates.assignee_id = fixedAssignee;
          childUpdates.watchers = fixedWatchers;
        }
        return updateTask.mutateAsync(childUpdates);
      }));

      toast.success("Ajuste concluído. Retornou para Revisão");
    }
    } catch (e) {
      console.error("Erro ao concluir o ajuste:", e);
      toast.error("Não foi possível concluir o ajuste. Tente de novo.");
    }
  };
  const saveTitle = () => {
    if (titleDraft.trim() && titleDraft.trim() !== task.title) updateTask.mutate({ id: task.id, title: titleDraft.trim() });
    setEditingTitle(false);
  };
  

  const handleSetCover = (url: string) => { updateTask.mutate({ id: task.id, cover_url: url } as any); toast.success("Capa definida!"); };
  const handleRemoveCover = () => { updateTask.mutate({ id: task.id, cover_url: null } as any); toast.success("Capa removida!"); };

  // Propagate assignee change to subtasks dialog state
  const [pendingPropagateAssignee, setPendingPropagateAssignee] = useState<{
    newAssigneeId: string | null;
    differingSubtaskIds: string[];
  } | null>(null);

  const propagateAssigneeToSubtasks = async (newAssigneeId: string | null, subtaskIds: string[]) => {
    if (subtaskIds.length === 0) return;
    const sb = supabase as any;
    await sb.from("pm_tasks").update({ assignee_id: newAssigneeId, updated_at: new Date().toISOString() }).in("id", subtaskIds);
    // This bulk update bypasses useUpdatePmTask (one `.mutate` per id would fire N separate
    // dialogs' worth of side effects for what's really one action), so it never went through
    // that hook's activity-log insert — a real reassignment left literally zero trace in
    // pm_activity_log, making it impossible to audit later who changed what. Logging it
    // explicitly here closes that gap without changing the bulk-update shape.
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await sb.from("pm_activity_log").insert(
        subtaskIds.map((subtaskId) => ({
          entity_type: "task",
          entity_id: subtaskId,
          action: "updated",
          metadata: { task_id: subtaskId, assignee_id: newAssigneeId, propagated_from: task.id },
          created_by: user.id,
        })),
      );
    }
    queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
    queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
  };

  const maybeAskPropagation = (newAssigneeId: string | null) => {
    if (task.parent_task_id) return; // Only for parent tasks
    const subs = (childTasks ?? []).filter(c => !(c as any).deleted_at);
    if (subs.length === 0) return;
    // Find subtasks whose assignee differs from the NEW parent assignee
    const differing = subs.filter(s => (s.assignee_id ?? null) !== newAssigneeId);
    if (differing.length === 0) return;
    setPendingPropagateAssignee({ newAssigneeId, differingSubtaskIds: differing.map(s => s.id) });
  };

  const toggleAssignee = (memberId: string) => {
    const currentWatchers = task.watchers ?? [];
    const hasHiddenPrimaryAssignee = !!task.assignee_id && !membersMap[task.assignee_id];
    let newAssigneeId: string | null | undefined;
    if (hasHiddenPrimaryAssignee) {
      newAssigneeId = memberId;
      updateTask.mutate({ id: task.id, assignee_id: memberId, watchers: currentWatchers.filter(w => w !== memberId) } as any);
    } else if (task.assignee_id === memberId) {
      const remaining = currentWatchers.filter(w => w !== memberId);
      newAssigneeId = remaining[0] ?? null;
      updateTask.mutate({ id: task.id, assignee_id: newAssigneeId, watchers: remaining.slice(1) } as any);
    } else if (currentWatchers.includes(memberId)) {
      updateTask.mutate({ id: task.id, watchers: currentWatchers.filter(w => w !== memberId) } as any);
      return; // watcher toggle, no main assignee change
    } else if (!task.assignee_id) {
      newAssigneeId = memberId;
      updateTask.mutate({ id: task.id, assignee_id: memberId } as any);
    } else {
      updateTask.mutate({ id: task.id, watchers: [...currentWatchers, memberId] } as any);
      return; // watcher add, no main assignee change
    }
    if (newAssigneeId !== undefined) {
      maybeAskPropagation(newAssigneeId);
    }
  };

  const recalcTagPoints = async (taskId: string) => {
    try {
      await supabase.rpc("pm_recalc_tag_points", { _pm_task_id: taskId } as any);
    } catch (e) {
      console.error("Error recalculating tag points:", e);
    }
  };

  const handleTagCorrectionResync = async (oldTags: string[], newTags: string[]) => {
    if (!correctionMode || !isCompletedSnapshot) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    // Log the correction
    await (supabase as any).from("pm_activity_log").insert({
      entity_type: "task",
      entity_id: task.id,
      action: "correction_tags",
      metadata: { old_tags: oldTags, new_tags: newTags, changed_by: user.id },
      created_by: user.id,
    });
    // Resync scoring for the current stage
    try {
      await supabase.rpc("pm_resync_correction" as any, {
        _pm_task_id: task.id,
        _completed_stage: task.stage_current,
      });
      toast.success("Pontuação recalculada após correção de etiquetas");
    } catch (e) {
      console.error("Error resyncing after tag correction:", e);
    }
  };

  const removeTag = (tag: string) => {
    const oldTags = task.tags ?? [];
    const newTags = oldTags.filter(t => t !== tag);
    updateTask.mutate({ id: task.id, tags: newTags } as any, {
      onSuccess: async () => {
        await recalcTagPoints(task.id);
        await handleTagCorrectionResync(oldTags, newTags);
      },
      onError: (err: any) => toast.error(err?.message ?? "Erro ao remover etiqueta"),
    });
  };
  const toggleGlobalTag = (tag: string) => {
    const existing = task.tags ?? [];
    if (existing.includes(tag)) {
      removeTag(tag);
    } else {
      const newTags = [...existing, tag];
      updateTask.mutate({ id: task.id, tags: newTags } as any, {
        onSuccess: async () => {
          await recalcTagPoints(task.id);
          await handleTagCorrectionResync(existing, newTags);
        },
        onError: (err: any) => toast.error(err?.message ?? "Erro ao adicionar etiqueta"),
      });
    }
  };
  // Creating a new global tag was previously only reachable via Configurações → Pontuação
  // (admin-only), even though pm_tags itself already allows any authenticated insert —
  // so non-admins had no way to tag a task with anything that wasn't already on the list.
  const createAndApplyTag = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const paletteKeys = TAG_COLORS.map(c => c.key);
    const colorKey = paletteKeys[Math.floor(Math.random() * paletteKeys.length)];
    createTag.mutate({ name: trimmed, color_key: colorKey }, {
      onSuccess: (created) => {
        setNewTagName("");
        toggleGlobalTag(`${created.name}:${created.color_key}`);
      },
      onError: (err: any) => toast.error(err?.message ?? "Erro ao criar etiqueta"),
    });
  };

  return (
    <div className="space-y-0">
      {task.cover_url && (
        <div className="relative w-full h-40 overflow-hidden bg-muted">
          <img src={toStorageRenderUrl(task.cover_url)} alt="Capa" className="w-full h-full object-cover" />
          {!isCompletedSnapshot && <Button size="sm" variant="secondary" className="absolute top-2 right-2 h-6 text-[10px] opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity" onClick={handleRemoveCover}>Remover capa</Button>}
        </div>
      )}

      <div className="px-4 sm:px-6 py-4 sm:py-5 pb-[calc(env(safe-area-inset-bottom,0px)+6rem)] sm:pb-5 space-y-5 sm:space-y-6">
        {/* Completed snapshot badge */}
        {isCompletedSnapshot && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex-1">
              <Lock className="h-4 w-4 text-emerald-400" />
              <span className="text-sm font-medium text-emerald-400">Etapa concluída — {stageLabel(task.stage_current)}</span>
            </div>
            {canCorrect && (
              <Button size="sm" variant={correctionMode ? "default" : "outline"} className="gap-1.5 h-8 text-xs" onClick={() => setCorrectionMode(!correctionMode)}>
                <Pencil className="h-3.5 w-3.5" />
                {correctionMode ? "Sair do modo correção" : "Corrigir responsável / pontuação"}
              </Button>
            )}
          </div>
        )}

        {/* Title */}
        {isCompletedSnapshot ? (
          <h1 className="text-xl sm:text-2xl font-bold text-muted-foreground">{task.title}</h1>
        ) : (
          <EditableTitleWithSpellCheck
            value={task.title}
            onSave={(newTitle) => updateTask.mutate({ id: task.id, title: newTitle })}
            className="text-xl sm:text-2xl font-bold text-foreground cursor-text"
          />
        )}

        {/* Properties grid */}
        <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2", isCompletedSnapshot && !correctionMode && "pointer-events-none opacity-60")}>
          {/* Assignee */}
          <PropertyRow icon={<UserCircle className="h-3.5 w-3.5" />} label="Responsável">
            <PmAssigneeSelector
              selectedIds={allAssigneeIds}
              membersMap={membersMap}
              members={members}
              onToggle={toggleAssignee}
            >
              <button type="button" className="flex min-w-24 items-center gap-1.5 cursor-pointer hover:opacity-80 transition min-h-[28px] flex-wrap">
                {visibleAssigneeIds.length > 0 ? visibleAssigneeIds.map(id => {
                  const m = membersMap[id];
                  return (
                    <span key={id} className="flex items-center gap-1.5 bg-primary/10 rounded-full pl-0.5 pr-2.5 py-0.5">
                      <Avatar className="h-5 w-5 border border-background">
                        <AvatarImage src={m.avatar} />
                        <AvatarFallback className="text-[7px] bg-primary/20 text-primary">{initials(m.name)}</AvatarFallback>
                      </Avatar>
                      <span className="text-xs font-medium">{m.name.split(" ")[0]}</span>
                    </span>
                  );
                }) : (
                  <span className="text-xs text-muted-foreground">Selecionar...</span>
                )}
              </button>
            </PmAssigneeSelector>
          </PropertyRow>

          {/* Client */}
          <PropertyRow icon={<UserCircle className="h-3.5 w-3.5" />} label="Cliente">
            <Popover>
              <PopoverTrigger asChild>
                <button className="text-xs min-h-[28px] hover:opacity-80 transition">
                  {task.periodic_stage_key
                    ? (task.title.replace(/\s*\b\d{1,2}:\d{2}\b\s*$/, "").trim() || clientsMap[task.client_id] || "—")
                    : (clientsMap[task.client_id] ?? "—")}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-56 p-1 max-h-64 overflow-y-auto z-[150]" align="start">
                {Object.entries(clientsMap).map(([cid, cname]) => (
                  <button key={cid} className={cn("flex items-center gap-2 w-full px-3 py-2 rounded text-sm hover:bg-accent transition text-left", task.client_id === cid && "bg-accent")} onClick={() => {
                    const oldClientName = clientsMap[task.client_id];
                    const newTitle = oldClientName && task.title.startsWith(`[${oldClientName}]`)
                      ? `[${cname}]${task.title.slice(oldClientName.length + 2)}`
                      : task.title;
                    updateTask.mutate({ id: task.id, client_id: cid, title: newTitle });
                  }}>
                    {cname}
                    {task.client_id === cid && <Check className="h-3 w-3 ml-auto text-primary" />}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          </PropertyRow>

          {/* Início e Entrega empilhados, ligados por um trilho (ponto → bandeira) */}
          <div className="flex gap-3">
            <div className="flex flex-col items-center pb-[13px] pt-[15px]" aria-hidden="true">
              <span className="h-[9px] w-[9px] rounded-full bg-primary" />
              <span className="w-0.5 flex-1 bg-primary/30" />
              <Flag className="mt-0.5 h-3.5 w-3.5 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <PropertyRow icon={<CalendarRange className="h-3.5 w-3.5" />} label="Início">
                <div className="flex items-center gap-2">
                  <DatePickerInline
                    value={task.start_date ?? ""}
                    onChange={(v) => {
                      if (v && task.due_date && v > task.due_date) { toast.error("O início não pode ser depois da entrega"); return; }
                      updateTask.mutate({ id: task.id, start_date: v || null });
                    }}
                  />
                  {task.start_date && (
                    <button
                      type="button"
                      title="Limpar início"
                      aria-label="Limpar início"
                      onClick={() => updateTask.mutate({ id: task.id, start_date: null })}
                      className="-ml-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive transition hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              </PropertyRow>

              <PropertyRow icon={<Calendar className="h-3.5 w-3.5" />} label="Entrega">
                <div className="flex flex-wrap items-center gap-2">
                  <DatePickerInline
                    value={task.due_date ?? ""}
                    onChange={(v) => {
                      if (v && task.start_date && v < task.start_date) { toast.error("A entrega não pode ser antes do início"); return; }
                      const oldKey = effectiveMonthKey(task);
                      updateTask.mutate({ id: task.id, due_date: v || null }, {
                        // sem mês escolhido à mão, a entrega define o mês do Magic Number
                        onSuccess: () => { if (!task.reference_month) void refreshAfterMagicMonthChange(oldKey); },
                      });
                    }}
                  />
                  {task.start_date && task.due_date && task.start_date < task.due_date && (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                      {differenceInCalendarDays(parseISO(task.due_date), parseISO(task.start_date)) + 1} dias
                    </span>
                  )}
                </div>
              </PropertyRow>
            </div>
          </div>

          {/* Compacto: só o selo do mês do Magic Number; ao clicar abre o resto (exceção e mês do conteúdo) */}
          {/* Demanda extra não tem mês de conteúdo nem de Magic Number, a não ser que seja de planejamento */}
          {(!task.is_extra_demand || task.post_type === "planejamento" || task.stage_current === "planejamento") && (
          <PropertyRow icon={<Flag className="h-3.5 w-3.5" />} label={magicLabel}>
            {(() => {
              const key = effectiveMonthKey(task);
              const full = monthLabel(key);
              const shown = key && key.slice(0, 4) === String(new Date().getFullYear()) ? full.split(" de ")[0] : full;
              const contentKey = task.content_month;
              const contentShown = contentKey ? (contentKey.slice(0, 4) === String(new Date().getFullYear()) ? monthLabel(contentKey).split(" de ")[0] : monthLabel(contentKey)) : "";
              return (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title={`Pontos em ${full || "—"}${contentShown ? ` · conteúdo de ${contentShown}` : ""}. Clique para mudar`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground hover:opacity-90"
                    >
                      {shown || "sem prazo"}
                      <ChevronDown className="h-3 w-3 opacity-80" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="z-[150] w-72 space-y-4 p-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Trophy className="h-3.5 w-3.5" /> Pontos e {magicLabel} contam em</div>
                      <ContentMonthPicker
                        kind="count"
                        referenceMonth={task.reference_month}
                        dueDate={task.due_date}
                        className="w-full"
                        onChange={(v) => {
                          const oldKey = effectiveMonthKey(task);
                          updateTask.mutate({ id: task.id, reference_month: v } as any, {
                            onSuccess: () => {
                              toast.success(v ? `${magicLabel} e pontuação em ${monthLabel(v)}` : `${magicLabel} no mês da entrega`);
                              void refreshAfterMagicMonthChange(oldKey);
                            },
                          });
                        }}
                      />
                      <p className="text-[11px] text-muted-foreground/70">
                        {task.due_date ? `Automático = mês da entrega (${task.due_date.slice(8, 10)}/${task.due_date.slice(5, 7)}).` : "Automático = mês da entrega."}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><ImageIcon className="h-3.5 w-3.5" /> O conteúdo é de</div>
                      <ContentMonthPicker
                        kind="content"
                        referenceMonth={task.content_month}
                        dueDate={task.due_date}
                        className="w-full"
                        onChange={(v) => updateTask.mutate({ id: task.id, content_month: v } as any, {
                          onSuccess: () => toast.success(v ? `Conteúdo de ${monthLabel(v)}` : "Mês do conteúdo automático"),
                        })}
                      />
                      <p className="text-[11px] text-muted-foreground/70">Só para organizar. Não muda os pontos.</p>
                    </div>
                  </PopoverContent>
                </Popover>
              );
            })()}
          </PropertyRow>
          )}

          <PropertyRow icon={<Clock className="h-3.5 w-3.5" />} label="Horário">
            <div className="flex items-center gap-2 min-h-[28px]">
              <input
                type="time"
                value={(task.due_time ?? "").slice(0, 5)}
                onChange={(e) => {
                  const v = e.target.value;
                  // só grava um horário completo (HH:MM) ou a limpeza do campo
                  if (v === "" || /^\d{2}:\d{2}$/.test(v)) updateTask.mutate({ id: task.id, due_time: v ? `${v}:00` : null } as any);
                }}
                className="h-7 rounded-md border border-input bg-background px-2 text-sm"
                aria-label="Horário de entrega"
              />
              {task.due_time && (
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => updateTask.mutate({ id: task.id, due_time: null } as any)}>
                  Remover
                </button>
              )}
            </div>
          </PropertyRow>

          <PropertyRow icon={<Flag className="h-3.5 w-3.5" />} label="Demanda Extra">
            <label className="flex items-center gap-2 cursor-pointer min-h-[28px]">
              <input
                type="checkbox"
                checked={task.is_extra_demand ?? false}
                onChange={(e) => updateTask.mutate({ id: task.id, is_extra_demand: e.target.checked } as any)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
            </label>
          </PropertyRow>

          {/* Stage selector */}
          <PropertyRow icon={<Layers className="h-3.5 w-3.5" />} label="Etapa">
            <Popover>
              <PopoverTrigger asChild>
                <button className="flex items-center gap-2 min-h-[28px] hover:opacity-80 transition">
                  {currentPeriodic ? (
                    (() => {
                      const c = currentPeriodic.color_key;
                      const swatch = c && !isHexColor(c) ? TAG_COLORS.find(t => t.key === c) : null;
                      return (
                        <span
                          className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold", swatch ? `${swatch.bg} ${swatch.text}` : "bg-primary/10 text-primary")}
                          style={c && isHexColor(c) ? { backgroundColor: `${c}26`, color: c } : undefined}
                        >
                          {currentPeriodic.label}
                        </span>
                      );
                    })()
                  ) : (
                    <>
                      <StageCircleInline stageKey={task.stage_current} />
                      <span className="text-xs font-medium">{stageLabel(task.stage_current)}</span>
                    </>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-56 p-1 z-[150] max-h-72 overflow-y-auto" align="start">
                {PM_ACTIVE_STAGES.map(s => {
                  const color = getStageCircleColor(s.key);
                  const isDoneS = s.key === "entrega";
                  const isSelected = !task.periodic_stage_key && task.stage_current === s.key;
                  return (
                    <button
                      key={s.key}
                      className={cn("flex items-center gap-3 w-full px-3 py-2 rounded text-sm hover:bg-accent transition", isSelected && "bg-accent")}
                      onClick={() => {
                        // Vídeo/Design movido à mão para Revisão ou Alteração segue sendo daquele tipo (senão a tela vira a de Planejamento, com Vídeo e Design)
                        const movedPostType = !task.post_type && (s.key === "revisao" || s.key === "alteracoes")
                          ? (task.stage_current === "edicao_videos" ? "video" : task.stage_current === "design" ? "design" : null)
                          : null;
                        updateTask.mutate({ id: task.id, stage_current: s.key as any, periodic_stage_key: null as any, ...(movedPostType ? { post_type: movedPostType as any } : {}) });
                        // Propagate stage change to children
                        for (const child of childTasks) {
                          updateTask.mutate({ id: child.id, stage_current: s.key as any });
                        }
                      }}
                    >
                      <span className={cn("h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0", color.border, isDoneS && `${color.bg}`)}>
                        {isDoneS && <Check className="h-3 w-3 text-white" />}
                      </span>
                      <span className="font-medium">{s.label}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                    </button>
                  );
                })}
                {periodicStages.length > 0 && (
                  <>
                    <div className="my-1 border-t border-border" />
                    <div className="px-3 py-1 text-[10px] uppercase tracking-wide text-muted-foreground">Periódicas</div>
                    {periodicStages.map(p => {
                      const isSelected = task.periodic_stage_key === p.key;
                      const c = p.color_key;
                      const swatch = c && !isHexColor(c) ? TAG_COLORS.find(t => t.key === c) : null;
                      return (
                        <button
                          key={p.key}
                          className={cn("flex items-center gap-3 w-full px-3 py-2 rounded text-sm hover:bg-accent transition", isSelected && "bg-accent")}
                          onClick={() => {
                            notifyTaskCompletion();
                            updateTask.mutate({ id: task.id, periodic_stage_key: p.key as any, stage_current: "entrega" as any, status_global: "concluido" as any });
                          }}
                        >
                          <span
                            className={cn("h-5 w-5 rounded-full flex items-center justify-center shrink-0", swatch ? swatch.bg : "bg-primary/20")}
                            style={c && isHexColor(c) ? { backgroundColor: `${c}40` } : undefined}
                          />
                          <span className="font-medium">{p.label}</span>
                          {isSelected && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                        </button>
                      );
                    })}
                  </>
                )}
              </PopoverContent>
            </Popover>
          </PropertyRow>

          {/* Planning type selector removed — now uses dual sections */}

          <PropertyRow icon={<Tag className="h-3.5 w-3.5" />} label="Etiquetas">
            <Popover>
              <PopoverTrigger asChild>
                <button className="flex flex-wrap items-center gap-1 cursor-pointer min-h-[28px]">
                  {(task.tags ?? []).length > 0 ? (task.tags ?? []).map((rawTag) => {
                    const tc = tagColor(rawTag);
                    const name = tagDisplay(rawTag);
                    return (<Badge key={rawTag} className={cn("text-[10px] h-5 px-1.5 gap-1 border-0", tc.bg, tc.text)}>{name}</Badge>);
                  }) : (<span className="text-xs text-muted-foreground">Adicionar...</span>)}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-0 z-[150]" align="start">
                <div className="p-3 border-b border-border/30">
                  <Input
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="Pesquisar etiquetas..."
                    className="h-8 text-xs"
                  />
                </div>
                {globalTags.length > 0 && (
                  <div className="p-2 space-y-0.5">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold px-2 py-1">Etiquetas disponíveis</p>
                    {globalTags
                      .filter(gt => !newTagName.trim() || gt.name.toLowerCase().includes(newTagName.trim().toLowerCase()))
                      .map(gt => {
                      const rawTag = `${gt.name}:${gt.color_key}`;
                      const tc = tagColor(rawTag);
                      const isActive = (task.tags ?? []).includes(rawTag);
                      return (
                        <div key={gt.id} className={cn("flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent/50 transition group", isActive && "bg-accent/30")}>
                          <button className="flex items-center gap-2 flex-1 text-left" onClick={() => toggleGlobalTag(rawTag)}>
                            <span className={cn("h-3 w-3 rounded shrink-0", tc.dot)} />
                            <span className="text-xs flex-1">{gt.name}</span>
                            {isActive && <Check className="h-3 w-3 text-primary shrink-0" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {globalTags.length === 0 && (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Nenhuma etiqueta criada ainda.
                  </div>
                )}
                {newTagName.trim() && !globalTags.some(gt => gt.name.toLowerCase() === newTagName.trim().toLowerCase()) && (
                  <div className="p-2 border-t border-border/30">
                    <button
                      className="flex w-full items-center gap-2 px-2 py-1.5 rounded text-left hover:bg-accent/50 transition disabled:opacity-50"
                      disabled={createTag.isPending}
                      onClick={() => createAndApplyTag(newTagName)}
                    >
                      <Plus className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="text-xs flex-1">Criar etiqueta "{newTagName.trim()}"</span>
                    </button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </PropertyRow>
        </div>

        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0">
        {/* ── Concluído / Alteração action buttons ── */}
        {task.parent_task_id ? (
          /* ── Subtask-specific buttons: toggle done, send to Alteração ── */
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {isDone ? (
              <>
                <Badge className="bg-emerald-500/20 text-emerald-400 border-0 gap-1">
                  <Check className="h-3 w-3" /> Concluído
                </Badge>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => {
                  updateTask.mutate({ id: task.id, status_global: "backlog" });
                  toast.success("Subtarefa desmarcada");
                }}>
                  <RotateCcw className="h-3.5 w-3.5" /> Desmarcar concluído
                </Button>
                <Button size="sm" variant="outline" className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => {
                  const { origin: altOrigin } = resolveAlterationOrigin(task);
                  const pt = altOrigin ?? task.post_type;
                  const altStage = altOrigin ? WORK_STAGE_BY_ORIGIN[altOrigin] : "planejamento";
                  const altKey = altOrigin ? ALTERATION_KEY_BY_ORIGIN[altOrigin] : null;
                  const altAssignee = (altKey && getFixedAssignee(stageAssignees, altKey, task.client_id)) ?? getFixedAssignee(stageAssignees, altStage, task.client_id);
                  const altWatchers = (altKey && getFixedWatchers(stageAssignees, altKey, task.client_id)?.length ? getFixedWatchers(stageAssignees, altKey, task.client_id) : null) ?? getFixedWatchers(stageAssignees, altStage, task.client_id);
                  updateTask.mutate({
                    id: task.id,
                    stage_current: "alteracoes",
                    status_global: "backlog",
                    post_type: pt ?? task.post_type,
                    alteration_origin: altOrigin,
                    due_date: computeAlteracaoDueDate(transitionDates),
                    ...(altAssignee ? { assignee_id: altAssignee } : {}),
                    ...(altWatchers?.length ? { watchers: altWatchers } : {}),
                  } as any);
                  toast.success(`Enviado para ${pt === "video" ? "ALT/VDO" : pt === "design" ? "ALT/DSG" : pt === "planejamento" ? "ALT/PLAN" : "Alteração"}`);
                }}>
                  <RotateCcw className="h-3.5 w-3.5" /> Enviar para Alteração
                </Button>
              </>
            ) : task.stage_current === "alteracoes" ? (
              <>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold">
                  <RotateCcw className="h-3.5 w-3.5" /> {resolvedTaskPostType === "video" ? "ALT/VDO" : resolvedTaskPostType === "design" ? "ALT/DSG" : resolvedTaskPostType === "planejamento" ? "ALT/PLAN" : "Em Alteração"}
                </div>
                <Button size="sm" className="gap-1.5 bg-success text-success-foreground hover:bg-success/80" onClick={() => runWithLateCheck(async () => {
                  if (await blockedByIncompleteCalendar(task)) return;
                  notifyTaskCompletion();
                  updateTask.mutate({ id: task.id, status_global: "concluido" });
                  const { data: { user: u } } = await supabase.auth.getUser();
                   if (u) syncStage.mutate({ pmTaskId: task.id, completedStage: task.stage_current, userId: u.id });
                  toast.success("Subtarefa concluída ✓");
                })}>
                  <CheckCircle2 className="h-4 w-4" /> Concluído
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" className="gap-1.5 bg-success text-success-foreground hover:bg-success/80" onClick={() => runWithLateCheck(async () => {
                  if (await blockedByIncompleteCalendar(task)) return;
                  notifyTaskCompletion();
                  updateTask.mutate({ id: task.id, status_global: "concluido" });
                  const { data: { user: u } } = await supabase.auth.getUser();
                  if (u) syncStage.mutate({ pmTaskId: task.id, completedStage: task.stage_current, userId: u.id });
                  toast.success("Subtarefa concluída ✓");
                })}>
                  <CheckCircle2 className="h-4 w-4" /> Concluído
                </Button>
                <Button size="sm" variant="outline" className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => {
                  const { origin: altOrigin } = resolveAlterationOrigin(task);
                  const pt = altOrigin ?? task.post_type;
                  const altStage = altOrigin ? WORK_STAGE_BY_ORIGIN[altOrigin] : "planejamento";
                  const altKey = altOrigin ? ALTERATION_KEY_BY_ORIGIN[altOrigin] : null;
                  const altAssignee = (altKey && getFixedAssignee(stageAssignees, altKey, task.client_id)) ?? getFixedAssignee(stageAssignees, altStage, task.client_id);
                  const altWatchers = (altKey && getFixedWatchers(stageAssignees, altKey, task.client_id)?.length ? getFixedWatchers(stageAssignees, altKey, task.client_id) : null) ?? getFixedWatchers(stageAssignees, altStage, task.client_id);
                  updateTask.mutate({
                    id: task.id,
                    stage_current: "alteracoes",
                    status_global: "backlog",
                    post_type: pt ?? task.post_type,
                    alteration_origin: altOrigin,
                    due_date: computeAlteracaoDueDate(transitionDates),
                    ...(altAssignee ? { assignee_id: altAssignee } : {}),
                    ...(altWatchers?.length ? { watchers: altWatchers } : {}),
                  } as any);
                  toast.success(`Enviado para ${pt === "video" ? "ALT/VDO" : pt === "design" ? "ALT/DSG" : pt === "planejamento" ? "ALT/PLAN" : "Alteração"}`);
                }}>
                  <RotateCcw className="h-3.5 w-3.5" /> Enviar para Alteração
                </Button>
              </>
            )}
          </div>
        ) : (
          /* ── Parent task buttons: full workflow ── */
          <>
        {task.stage_current === "alteracoes" && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold">
              <RotateCcw className="h-3.5 w-3.5" /> {resolvedTaskPostType === "video" ? "ALT/VDO" : resolvedTaskPostType === "design" ? "ALT/DSG" : resolvedTaskPostType === "planejamento" ? "ALT/PLAN" : "Em Alteração"}
            </div>
            <Button size="sm" className="gap-1.5 bg-success text-success-foreground hover:bg-success/80" disabled={childTasksLoading} title={childTasksLoading ? "Carregando subtarefas..." : undefined} onClick={handleReturnFromAlteracao}>
              <CheckCircle2 className="h-4 w-4" /> Ajuste Concluído
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-muted-foreground border-border/40 hover:bg-muted/60" disabled={childTasksLoading} title={childTasksLoading ? "Carregando subtarefas..." : undefined} onClick={handleRevert}>
              <RotateCcw className="h-3.5 w-3.5" /> Reverter
            </Button>
          </div>
        )}

        {task.stage_current !== "alteracoes" && (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {!(isDone || isCompletedSnapshot) ? (
            <>
              <Button
                className="h-10 gap-2 bg-success px-5 text-success-foreground hover:bg-success/80"
                disabled={isCompleting || childTasksLoading}
                title={childTasksLoading ? "Carregando subtarefas..." : undefined}
                onClick={() => {
                  if (isCompleting || childTasksLoading) return;
                  setIsCompleting(true);
                  runWithLateCheck(handleConcluido).finally(() => setIsCompleting(false));
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                {childTasksLoading ? "Carregando..." : task.stage_current === "revisao" ? "Aprovar e seguir fluxo" : "Concluir"}
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>

              {/* Stage choice popover (for multiple next stages) */}
              <Popover open={stageChoiceOpen} onOpenChange={setStageChoiceOpen}>
                <PopoverTrigger asChild>
                  <span />
                </PopoverTrigger>
                <PopoverContent className="w-52 p-1 z-[130]" align="start">
                  <p className="text-xs text-muted-foreground px-3 py-2 font-medium">Avançar para qual etapa?</p>
                  {stageChoiceOptions.map(sk => {
                    const sc = getStageCircleColor(sk);
                    return (
                      <button key={sk} className="flex items-center gap-2 w-full px-3 py-2 rounded text-sm hover:bg-accent transition" onClick={() => handleChooseNextStage(sk)}>
                        <span className={cn("h-4 w-4 rounded-full border-2 shrink-0", sc.border, sk === "entrega" && sc.bg)}>
                          {sk === "entrega" && <Check className="h-2.5 w-2.5 text-white" />}
                        </span>
                        <span className="font-medium">{stageLabel(sk)}</span>
                      </button>
                    );
                  })}
                </PopoverContent>
              </Popover>

              {/* Completion date dialog */}
              <Dialog open={completionDateOpen} onOpenChange={setCompletionDateOpen}>
                <DialogContent className="max-w-xs z-[130]">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold">Data de entrega da próxima etapa</h3>
                    <p className="text-xs text-muted-foreground">
                      Defina a data de entrega para a próxima etapa.
                    </p>
                    <DatePicker value={completionDate} onChange={(v) => setCompletionDate(v)} className="w-full h-9" />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setCompletionDateOpen(false)}>Cancelar</Button>
                      <Button size="sm" onClick={handleConfirmCompletionDate} className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white">
                        <Check className="h-3.5 w-3.5" /> Confirmar
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>

              
            </>
          ) : (
            <Button
              size="sm"
              className="group/done gap-1.5 min-w-[130px] bg-success text-success-foreground hover:bg-destructive/90 transition-colors duration-200"
              disabled={childTasksLoading}
              title={childTasksLoading ? "Carregando subtarefas..." : undefined}
              onClick={async () => {
                if (childTasksLoading) return;
                const sbx = supabase as any;
                const allIds = [task.id, ...childTasks.map(c => c.id)];

                // Cancel in-flight queries to prevent stale overwrites
                await queryClient.cancelQueries({ queryKey: ["pm_tasks"] });
                await queryClient.cancelQueries({ queryKey: ["pm_child_tasks"] });
                await queryClient.cancelQueries({ queryKey: ["pm_child_tasks_all"] });

                const invalidateAll = () => {
                  queryClient.invalidateQueries({ queryKey: ["pm_tasks"] });
                  queryClient.invalidateQueries({ queryKey: ["pm_task"] }); // also refresh the single-task query the dialog itself reads (usePmTaskById)
                  queryClient.invalidateQueries({ queryKey: ["pm_child_tasks"] });
                  queryClient.invalidateQueries({ queryKey: ["pm_child_tasks_all"] });
                };
                // A failed write here used to fail silently: the optimistic cache update
                // already showed "desconcluída", and with nothing calling invalidateAll()
                // on error, the UI just kept showing the wrong state until some unrelated
                // action refetched pm_tasks and the real (still concluído) row reasserted
                // itself — reported as clicking "Desmarcar" repeatedly and it never sticking.
                const onFailure = (err: any) => {
                  console.error("Error desconcluindo tarefa:", err);
                  toast.error(err?.message ?? "Erro ao desconcluir tarefa. Tente novamente");
                  invalidateAll();
                };

                // Demanda extra concluída na própria etapa (Captação, Design...) também só volta a "pendente": a etapa continua a mesma.
                // Sem isso ela caía no ramo abaixo, pensado para quem foi para Entregue, e era jogada para Agendamento.
                if (isCompletedSnapshot || (extraLike && task.stage_current !== "entrega")) {
                  // Optimistic: instantly mark as backlog in cache
                  const markBacklog = (old: PmTask[] | undefined) =>
                    old?.map(t => allIds.includes(t.id) ? { ...t, status_global: "backlog" as any, ...(task.stage_current === "agendamento" ? { stage_current: "agendamento" as any } : {}) } : t);
                  queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_tasks"] }, markBacklog);
                  queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks"] }, markBacklog);
                  queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks_all"] }, markBacklog);
                  // usePmTaskById (what this dialog itself reads for `task`) is keyed by a
                  // single id, not the list — the setQueriesData calls above never touch
                  // it, so without this the button looked unresponsive until the later
                  // invalidateAll() round-trip landed (reported as "demora desmarcar").
                  queryClient.setQueryData<PmTask | null>(["pm_task", task.id], (old) => old ? { ...old, status_global: "backlog" as any } : old);
                  toast.success("Tarefa desconcluída");
                  // DB in background
                  const { error } = await sbx.from("pm_tasks").update({ status_global: "backlog" }).in("id", allIds);
                  // Agendamento concluído fica na etapa e as subtarefas viram "entregues": ao desmarcar, elas voltam para Agendamento junto.
                  const childErr = !error && task.stage_current === "agendamento" && childTasks.length
                    ? (await sbx.from("pm_tasks").update({ stage_current: "agendamento" }).in("id", childTasks.map(c => c.id))).error
                    : null;
                  if (error || childErr) onFailure(error ?? childErr); else invalidateAll();
                } else {
                  // Reverse-lookup the stage that actually points to "entrega" in this
                  // flow (flowConfig is a flat { stage: nextStage | nextStage[] } map —
                  // not { stage: { enabled, order } } as the old code here assumed, so its
                  // .filter(([, v]) => v.enabled) always matched nothing and this silently
                  // fell back to "agendamento" for every flow, right or wrong).
                  const prevStageFromFlow = Object.entries(flowConfig).find(([, next]) =>
                    Array.isArray(next) ? next.includes("entrega") : next === "entrega"
                  )?.[0];
                  const fallbackStages = PM_ACTIVE_STAGES.map(s => s.key);
                  const entregaIdx = fallbackStages.indexOf("entrega");
                  const prevStage = prevStageFromFlow ?? (entregaIdx > 0 ? fallbackStages[entregaIdx - 1] : "agendamento");
                  // Optimistic: instantly revert in cache
                  const revert = (old: PmTask[] | undefined) =>
                    old?.map(t => allIds.includes(t.id) ? { ...t, stage_current: prevStage as any, status_global: "backlog" as any } : t);
                  queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_tasks"] }, revert);
                  queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks"] }, revert);
                  queryClient.setQueriesData<PmTask[]>({ queryKey: ["pm_child_tasks_all"] }, revert);
                  queryClient.setQueryData<PmTask | null>(["pm_task", task.id], (old) => old ? { ...old, stage_current: prevStage as any, status_global: "backlog" as any } : old);
                  toast.success("Tarefa desconcluída");
                  // DB in background
                  const { error } = await sbx.from("pm_tasks").update({ stage_current: prevStage, status_global: "backlog" }).in("id", allIds);
                  if (error) onFailure(error); else invalidateAll();
                }
              }}
            >
              <span className="contents group-hover/done:hidden">
                <CheckCircle2 className="h-4 w-4" />
                Concluído
              </span>
              <span className="hidden group-hover/done:contents">
                <RotateCcw className="h-4 w-4" />
                Desmarcar
              </span>
            </Button>
          )}

          {/* Enviar para Alteração — only from Revisão */}
          {task.stage_current === "revisao" && (
            <Button size="sm" variant="outline" className="gap-1.5 text-red-500 border-red-500/30 hover:bg-red-500/10" disabled={childTasksLoading} title={childTasksLoading ? "Carregando subtarefas..." : undefined} onClick={handleAlteracao}>
              <RotateCcw className="h-3.5 w-3.5" /> Enviar para Alteração
            </Button>
          )}

        </div>
        )}
          </>
        )}

          </div>

          {/* Mais ações: o Cronograma sai da frente e fica num menu ao lado do botão principal */}
          <Popover>
            <PopoverTrigger asChild>
              <Button size="icon" variant="outline" className="mt-2 h-10 w-10 shrink-0" aria-label="Mais ações" title="Mais ações">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="z-[130] w-80 max-w-[calc(100vw-2rem)] p-1.5" align="start">
              <p className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Cronograma</p>
              {childTasks.length === 0 ? (
                <SendToCronogramaButton task={task} isLeaf menu onOpenInCalendario={onOpenInCalendario} />
              ) : (
                <SendParentToCronogramaButton task={task} childTasks={childTasks} menu />
              )}
            </PopoverContent>
          </Popover>
        </div>

        {/* Link or Date dialog for existing agenda tasks — rendered outside conditional to survive task status changes */}
        <LinkOrDateDialog
          open={linkDialogOpen}
          onClose={() => { setLinkDialogOpen(false); setLinkPanes([]); setPendingAdvance(null); setSplitBatch(null); }}
          panes={linkPanes}
          clientName={clientsMap[task.client_id]}
          clientsMap={clientsMap}
          membersMap={membersMap}
          onConfirm={async (picks) => {
            if (splitBatch) {
              const b = splitBatch;
              // Cria/vincula cada ramo em sequência (mantém a ordem de criação) sem travar a tela
              void (async () => {
                for (const sp of b.splits) {
                  const pick = picks[sp.stage];
                  if (!pick) continue;
                  try {
                    await executeSplitTask(sp.stage, sp.stageLabel, sp.children, sp.postType, pick.date, b.clientName, b.monthLabel, pick.kind === "link" ? pick.taskId : undefined);
                  } catch (err) {
                    console.error("bg split error:", err);
                  }
                }
              })();
              await processSplitQueue([], b.snapshotDueDate, b.nextDueDate, b.clientName, b.monthLabel, b.deferredCompletion);
            } else if (pendingAdvance) {
              const pick = picks.advance;
              if (!pick) return;
              doAdvance(pendingAdvance.completedStage, pendingAdvance.nextStage, pick.date, pick.kind === "link" ? pick.taskId : undefined);
              setLinkDialogOpen(false); setLinkPanes([]); setPendingAdvance(null);
            }
          }}
        />
        {/* Description / Caption editor */}
        <div className={cn("border-t border-border/20 pt-4", isCompletedSnapshot && !correctionMode && "pointer-events-none opacity-60")}>
          <div className="flex items-center gap-2 mb-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-bold">Descrição</h3>
          </div>
          <SmartCaptionEditor
            value={task.description ?? ""}
            onChange={(val) => updateTask.mutate({ id: task.id, description: val })}
            placeholder="Adicione uma descrição..."
            minHeight="100px"
          />
        </div>

        {/* Legenda: em cada post de uma tarefa (e na tarefa avulsa de design ou vídeo, que vira um post) */}
        {(task.parent_task_id || (!childTasksLoading && childTasks.length === 0 && (task.post_type === "video" || task.post_type === "design"))) && (
          <PostCaptionField key={task.id} taskId={task.id} readOnly={isCompletedSnapshot && !correctionMode} />
        )}


        {/* Subtasks — use planning layout for parent tasks at planejamento, pdf, agendamento, entrega,
            revisao, or alteracoes (including single post_type like REV/DSG, REV/VDO, ALT/DSG, ALT/VDO).
            Periodic tasks (custom_*) are simple standalone tasks → always use the regular subtask list. */}
        <div className="border-t border-border/20 pt-4">
          {(() => {
            // ALT/DSG, ALT/VDO, REV/DSG, REV/VDO — single post_type, filter subtasks
            const isSinglePostType = (task.post_type === "video" || task.post_type === "design") &&
              (task.stage_current === "alteracoes" || task.stage_current === "revisao");
            const filteredChildren = isSinglePostType
              ? childTasks.filter(c => c.post_type === task.post_type || !c.post_type)
              : childTasks;
            const usePlanningLayout = !task.parent_task_id && !task.periodic_stage_key && (
              ["planejamento", "pdf", "agendamento", "entrega", "revisao", "alteracoes"].includes(task.stage_current) ||
              isPlanejamentoReview
            );
            if (standaloneReview) return null;
            if (usePlanningLayout) {
              const sectionTitle = isSinglePostType
                ? (task.stage_current === "revisao"
                  ? (task.post_type === "video" ? "Revisão (Vídeo)" : "Revisão (Design)")
                  : (task.post_type === "video" ? "Alterações (Vídeo)" : "Alterações (Design)"))
                : isPlanejamentoReview ? "Revisão (Planejamento)" : stageLabel(task.stage_current);
              return (
                <MonthPlanGate
                  clientId={task.client_id}
                  clientName={clientsMap[task.client_id]}
                  // só o planejamento do mês passa pela trava (extras e outras etapas não)
                  month={task.stage_current === "planejamento" && !task.is_extra_demand ? planMonthOfTask(task) : null}
                >
                  {(locked) => (
                    <PmPlanningSubtasks
                      parentTask={task}
                      childTasks={filteredChildren}
                      membersMap={membersMap}
                      members={members}
                      onSelectSubtask={onSelectSubtask}
                      activeSubtaskId={activeSubtaskId}
                      sectionTitle={sectionTitle}
                      onlyType={isSinglePostType ? (task.post_type as "video" | "design") : null}
                      reviewMode={
                        (task.stage_current === "revisao") ? "revisao" :
                        (task.stage_current === "alteracoes") ? "alteracao" :
                        null
                      }
                      readOnly={isCompletedSnapshot && !correctionMode}
                      addLocked={locked}
                    />
                  )}
                </MonthPlanGate>
              );
            }
            return (
              <PmSubtaskList parentTask={task} childTasks={filteredChildren} membersMap={membersMap} members={members} onSelectSubtask={onSelectSubtask} activeSubtaskId={activeSubtaskId} readOnly={isCompletedSnapshot && !correctionMode} correctionMode={correctionMode && isCompletedSnapshot} />
            );
          })()}
        </div>

        {/* Attachments — hidden for planning parent tasks */}
        {!(!task.periodic_stage_key && (task.stage_current === "planejamento" || task.stage_current === "revisao") && !task.parent_task_id && !childTasks.some(c => c.stage_current === "design" || c.stage_current === "edicao_videos")
          // Revisão/Alteração de um tipo só e sem subtarefas (ex.: freela): o vídeo/arte é da própria tarefa, então os anexos têm de aparecer
          && !((task.post_type === "video" || task.post_type === "design") && childTasks.length === 0)) && (
          <div className={cn("border-t border-border/20 pt-4", isCompletedSnapshot && !correctionMode && "pointer-events-none opacity-60")}>
            <PmAttachmentsSection taskId={task.id} taskTitle={task.title} attachments={attachments} membersMap={membersMap} onSetCover={handleSetCover} currentCoverUrl={task.cover_url} cropFormat={cropFormat} />
          </div>
        )}


        {/* Mobile-only comments section (since sidebar is hidden) */}
        <div className="border-t border-border/20 pt-4 md:hidden">
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-bold">Atividade</h3>
          </div>
          <MobileCommentsInline taskId={task.id} membersMap={membersMap} members={members} derived={!!task.origin_task_id && task.origin_task_id !== task.id} created={task.created_at ? { at: task.created_at, by: task.created_by ?? null } : undefined} />
        </div>
      </div>

      {/* Propagate parent assignee change to subtasks */}
      <AlertDialog open={!!pendingPropagateAssignee} onOpenChange={(open) => !open && setPendingPropagateAssignee(null)}>
        <AlertDialogContent className="z-[200]">
          <AlertDialogHeader>
            <AlertDialogTitle>Aplicar responsável às subtarefas?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingPropagateAssignee && (
                <>
                  Existem <strong>{pendingPropagateAssignee.differingSubtaskIds.length}</strong> subtarefa(s) com um responsável diferente.
                  Deseja aplicar o novo responsável da tarefa principal a todas elas?
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingPropagateAssignee(null)}>Manter diferentes</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!pendingPropagateAssignee) return;
                await propagateAssigneeToSubtasks(pendingPropagateAssignee.newAssigneeId, pendingPropagateAssignee.differingSubtaskIds);
                setPendingPropagateAssignee(null);
                toast.success("Responsável aplicado às subtarefas");
              }}
            >
              Sim, aplicar a todas
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LateAppealDialog
        open={lateAppeal.open}
        taskId={task.id}
        taskTitle={task.title ?? undefined}
        dueDate={task.due_date ?? undefined}
        userId={sessionUser?.id ?? ""}
        onClose={() => setLateAppeal({ open: false, action: null })}
        onConfirm={async () => { const a = lateAppeal.action; if (a) await a(); }}
      />

      <Dialog open={!!incompleteDialogItems} onOpenChange={(v) => { if (!v) setIncompleteDialogItems(null); }}>
        <DialogContent className="z-[200]" overlayClassName="z-[200]">
          <DialogHeader>
            <DialogTitle>Ciclo incompleto</DialogTitle>
            <DialogDescription>
              {(incompleteDialogItems?.length ?? 0) === 1 ? "1 publicação" : `${incompleteDialogItems?.length ?? 0} publicações`} ainda {(incompleteDialogItems?.length ?? 0) === 1 ? "precisa" : "precisam"} de data, horário e/ou legenda antes de concluir. Clique numa publicação para abrir e completar.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {incompleteDialogItems?.map(({ task: t, missing }) => {
              const thumb = incompleteThumbsQ.data?.get(t.id)?.find((m) => m.type?.startsWith("image/"))?.url ?? null;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setIncompleteDialogItems(null);
                    if (onOpenInCalendario) onOpenInCalendario(t.id);
                    else if (t.id !== task.id) onSelectSubtask(t);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg border border-border/50 px-3 py-2 text-left text-sm hover:bg-accent/50"
                >
                  {thumb ? (
                    <img src={thumb} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <ImageIcon className="h-4 w-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{t.title || "Sem título"}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{missing.join(", ")}</span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Inline Stage Circle ───
function StageCircleInline({ stageKey }: { stageKey: string }) {
  const color = getStageCircleColor(stageKey);
  const isDone = stageKey === "entrega";
  return (
    <span className={cn("h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0", color.border, isDone && `${color.bg}`)}>
      {isDone && <Check className="h-2.5 w-2.5 text-white" />}
    </span>
  );
}

// ─── Helpers ───

function PropertyRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-2 min-h-[40px] rounded-lg hover:bg-muted/30 transition px-2 -mx-2">
      <div className="flex items-center gap-2 w-28 shrink-0 text-muted-foreground/70">{icon}<span className="text-xs font-medium">{label}</span></div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

/* Small wrapper so the mobile inline comments fetch their own data */
function MobileCommentsInline({ taskId, membersMap, members, derived, created }: {
  taskId: string;
  membersMap: Record<string, { name: string; avatar?: string }>;
  members: { id: string; name: string }[];
  derived?: boolean;
  created?: { at: string; by: string | null };
}) {
  const commentsQ = usePmComments(taskId);
  return <PmCommentsSection taskId={taskId} comments={commentsQ.data ?? []} membersMap={membersMap} members={members} derived={derived} created={created} />;
}
