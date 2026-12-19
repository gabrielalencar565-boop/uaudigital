import { automaticMonthDate, pickToReferenceMonth } from "../lib/content-month";
import { MagicMonthPill } from "./MagicMonthPill";
import { useContentMonthOffset, useMagicNumberConfig } from "@/features/data/queries";
import { useEffect, useState, useMemo } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DatePicker } from "@/components/ui/date-picker";
import { PM_ACTIVE_STAGES } from "../pm-constants";
import { useCreatePmTask } from "../hooks/use-pm-data";
import { usePeriodicStages, isPeriodicStageKey } from "../hooks/use-periodic-stages";
import { useDefaultFlowWithDates, getFixedAssignee, getFixedWatchers } from "./PmStageFlowConfig";
import { CascadeOption, useCascadeChoice } from "./CascadeOption";
import { createTaskPlan } from "../hooks/use-cascades";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

const MONTH_LABELS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

interface Props {
  open: boolean;
  onClose: () => void;
  clients: { id: string; name: string }[];
  members: { id: string; name: string; avatar?: string }[];
  defaultDate?: string;
  /** já abre com cliente, etapa e mês do conteúdo ("01" a "12") escolhidos */
  preset?: { clientId: string; stage: string; monthRef: string };
}

export function AgendaQuickCreateDialog({ open, onClose, clients, members, defaultDate, preset }: Props) {
  const createTask = useCreatePmTask();
  const { stageAssignees } = useDefaultFlowWithDates();
  const { data: periodicStages = [] } = usePeriodicStages();
  const [clientId, setClientId] = useState("");
  const [stage, setStage] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState(defaultDate ?? format(new Date(), "yyyy-MM-dd"));
  const [isExtra, setIsExtra] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  // "Cliente freelancer": a client that isn't registered — the task goes under the Freelancer placeholder client
  // and the typed name is what shows in the task title.
  const [isFreelancer, setIsFreelancer] = useState(false);
  const [freelancerName, setFreelancerName] = useState("");
  // Periodic-only fields
  const [periodicClientName, setPeriodicClientName] = useState("");
  const [periodicTime, setPeriodicTime] = useState("");

  const isPeriodic = isPeriodicStageKey(stage);
  // Demanda extra não tem mês de conteúdo nem de Magic Number, a não ser que seja de planejamento
  const extraNoMonth = isExtra && stage !== "planejamento";
  const cascadeChoice = useCascadeChoice(stage, !isExtra && !isPeriodic);

  // Reference month defaults from the due date (month only, no year)
  const contentOffset = useContentMonthOffset();
  const defaultMonthRef = String(automaticMonthDate(dueDate || null, contentOffset).getMonth() + 1).padStart(2, "0");
  const [monthRef, setMonthRef] = useState(defaultMonthRef);
  // Magic Number conta no mês do prazo; só quem marca "outro mês" escolhe um diferente
  const { label: magicLabel } = useMagicNumberConfig();
  const [countElsewhere, setCountElsewhere] = useState(false);
  const [countRef, setCountRef] = useState(() => String(automaticMonthDate(dueDate || null, 0).getMonth() + 1).padStart(2, "0"));

  useEffect(() => {
    if (!open) return;
    const dd = defaultDate ?? format(new Date(), "yyyy-MM-dd");
    setDueDate(dd);
    setMonthRef(String(automaticMonthDate(dd, contentOffset).getMonth() + 1).padStart(2, "0"));
    setCountElsewhere(false);
    setCountRef(String(automaticMonthDate(dd, 0).getMonth() + 1).padStart(2, "0"));
    setIsExtra(false);
    setCustomTitle("");
    setIsFreelancer(false);
    setFreelancerName("");
    setClientId(preset?.clientId ?? "");
    setStage(preset?.stage ?? "");
    if (preset) setMonthRef(preset.monthRef);
    setSelectedMemberIds([]);
    setPeriodicClientName("");
    setPeriodicTime("");
  }, [open, defaultDate]);

  // Auto-assign when stage + client change
  useEffect(() => {
    if (!stage || !clientId) return;
    if (isPeriodicStageKey(stage)) return;
    const fixedAssignee = getFixedAssignee(stageAssignees, stage, clientId);
    const fixedWatchers = getFixedWatchers(stageAssignees, stage, clientId);
    const autoIds: string[] = [];
    if (fixedAssignee) autoIds.push(fixedAssignee);
    fixedWatchers.forEach(w => { if (w && !autoIds.includes(w)) autoIds.push(w); });
    if (autoIds.length > 0) setSelectedMemberIds(autoIds);
    else setSelectedMemberIds([]);
  }, [stage, clientId, stageAssignees]);

  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const sortedMembers = useMemo(() =>
    [...members].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [members]
  );

  const sentinel = useMemo(() => clients.find((c) => /freelancer/i.test(c.name)) ?? null, [clients]);
  const registeredClients = useMemo(() => clients.filter((c) => c.id !== sentinel?.id), [clients, sentinel]);
  const freelancerActive = isFreelancer && !!sentinel && !isPeriodic;

  const toggleFreelancer = (on: boolean) => {
    setIsFreelancer(on);
    setClientId(on && sentinel ? sentinel.id : "");
    if (!on) setFreelancerName("");
  };

  const handleCreate = async () => {
    if (!stage) { toast.error("Selecione uma etapa"); return; }
    if (freelancerActive && !freelancerName.trim()) { toast.error("Informe o nome do cliente freelancer"); return; }
    if (!isPeriodic && !clientId) { toast.error("Selecione um cliente"); return; }

    const periodicLabel = periodicStages.find(p => p.key === stage)?.label ?? stage;
    const stageLabel = isPeriodic
      ? periodicLabel
      : (PM_ACTIVE_STAGES.find(s => s.key === stage)?.label ?? stage);
    const mainAssignee = selectedMemberIds[0] ?? undefined;

    // Resolve client + name
    let resolvedClientId = clientId;
    let displayClientName = freelancerActive ? freelancerName.trim() : (clients.find(c => c.id === clientId)?.name ?? "");

    if (isPeriodic) {
      // If user picked a registered client, use it; else fallback to Freelancer sentinel
      if (!resolvedClientId) {
        const sentinel = clients.find(c => /freelancer/i.test(c.name));
        if (!sentinel) { toast.error("Cliente 'Freelancer' não encontrado"); return; }
        resolvedClientId = sentinel.id;
      }
      // Free-text name (when client not registered) wins for display
      if (periodicClientName.trim()) {
        displayClientName = periodicClientName.trim();
      } else if (!clients.find(c => c.id === resolvedClientId && !/freelancer/i.test(c.name))) {
        // No name typed and using sentinel — generic
        displayClientName = "";
      }
    }

    // Build title
    let title: string;
    if (isPeriodic) {
      // Periodic task: title = "<nome digitado | cliente> - HH:MM"
      // The stage label (e.g. "Reu") is shown via the periodic_stage_key pill on the card.
      const namePart = displayClientName || stageLabel;
      const timePart = periodicTime ? ` - ${periodicTime}` : "";
      title = `${namePart}${timePart}`;
    } else if (isExtra) {
      title = customTitle.trim() || `[${displayClientName}] - ${stageLabel} - Extra`;
    } else {
      const m = parseInt(monthRef, 10);
      const monthLabel = MONTH_LABELS[m - 1] ?? "";
      title = `[${displayClientName}] - ${stageLabel} - ${monthLabel}`;
    }

    // Periodic tasks live outside the standard flow — periodic_stage_key is the
    // source of truth. We still need a valid enum value for stage_current, so we
    // use "planejamento" as a neutral placeholder (never "entrega" — that would
    // make the task appear as completed in lists/kanban).
    const stageForDb = isPeriodic ? "planejamento" : stage;
    const watchers = selectedMemberIds.slice(1);
    createTask.mutate({
      client_id: resolvedClientId,
      title,
      stage_current: stageForDb as any,
      periodic_stage_key: isPeriodic ? stage : null,
      posting_time: isPeriodic && periodicTime ? periodicTime : undefined,
      due_date: dueDate,
      assignee_id: mainAssignee,
      watchers: watchers.length > 0 ? watchers : undefined,
      is_extra_demand: isPeriodic ? true : isExtra,
      status_global: "backlog",
      // "Mês do conteúdo" é só nome e organização; o Magic Number conta no mês do prazo, salvo se marcarem "outro mês"
      content_month: isPeriodic || extraNoMonth ? null : pickToReferenceMonth(monthRef, automaticMonthDate(dueDate, contentOffset)),
      reference_month: isPeriodic || extraNoMonth || !countElsewhere ? null : pickToReferenceMonth(countRef, automaticMonthDate(dueDate, 0)),
    } as any, {
      onSuccess: (created: any) => {
        // Cascata: save the planned dates of every step of this piece of work next to its first task.
        if (cascadeChoice.active && cascadeChoice.cascade && created?.id) {
          createTaskPlan(created.id, cascadeChoice.cascade, dueDate).catch((e) =>
            toast.error(`Tarefa criada, mas o plano de datas não foi salvo: ${e?.message ?? "erro"}`),
          );
        }
        toast.success("Tarefa criada!");
        onClose();
      },
      onError: (err: any) => toast.error(err?.message ?? "Erro ao criar"),
    });
  };

  // Generate month options (no year)
  const monthOptions = MONTH_LABELS.map((label, i) => ({
    val: String(i + 1).padStart(2, "0"),
    label,
  }));

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="flex max-h-[88vh] max-w-md flex-col gap-0 overflow-hidden rounded-2xl p-0">
        <DialogTitle className="px-6 pb-3 pt-6 text-lg font-bold">Nova tarefa rápida</DialogTitle>
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-6 pb-4">
          {!isPeriodic && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {sentinel && (
                <div className="flex items-center gap-2">
                  <Checkbox id="is_freelancer" checked={isFreelancer} onCheckedChange={(v) => toggleFreelancer(!!v)} />
                  <Label htmlFor="is_freelancer" className="cursor-pointer text-sm">Cliente Freelancer</Label>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Checkbox id="is_extra" checked={isExtra} onCheckedChange={(v) => setIsExtra(!!v)} />
                <Label htmlFor="is_extra" className="cursor-pointer text-sm">Demanda extra</Label>
              </div>
            </div>
          )}

          {isExtra && !isPeriodic && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">Título personalizado</Label>
              <Input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Ex: [Cliente] - Demanda especial"
                className="rounded-xl"
              />
            </div>
          )}

          {freelancerActive ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">Nome do cliente freelancer *</Label>
              <Input
                autoFocus
                value={freelancerName}
                onChange={(e) => setFreelancerName(e.target.value)}
                placeholder="Ex.: João da Silva"
                maxLength={60}
                className="rounded-xl"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">
                Cliente {isPeriodic ? "(opcional)" : "*"}
              </Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder={isPeriodic ? "Selecionar cliente cadastrado (opcional)" : "Selecionar cliente"} />
                </SelectTrigger>
                <SelectContent>
                  {registeredClients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">Etapa *</Label>
            <Select value={stage} onValueChange={setStage}>
              <SelectTrigger className="rounded-xl"><SelectValue placeholder="Selecionar etapa" /></SelectTrigger>
              <SelectContent>
                {PM_ACTIVE_STAGES.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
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
          </div>

          {isPeriodic && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">
                  Nome do cliente (livre)
                </Label>
                <Input
                  value={periodicClientName}
                  onChange={(e) => setPeriodicClientName(e.target.value)}
                  placeholder="Ex: João da Silva (cliente não cadastrado)"
                  className="rounded-xl"
                />
                <p className="text-[10px] text-muted-foreground">
                  Use quando o cliente não está cadastrado. Aparecerá no título da tarefa.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Horário</Label>
                <Input
                  type="time"
                  value={periodicTime}
                  onChange={(e) => setPeriodicTime(e.target.value)}
                  className="rounded-xl"
                />
              </div>
            </>
          )}

          {!extraNoMonth && !isPeriodic && (
            <div className="space-y-2">
              <MagicMonthPill label={magicLabel} month={MONTH_LABELS[(parseInt(countElsewhere ? countRef : String(automaticMonthDate(dueDate || null, 0).getMonth() + 1), 10) || 1) - 1]} custom={countElsewhere} />
              {countElsewhere ? (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-muted-foreground">Conta no {magicLabel} em</Label>
                  <Select value={countRef} onValueChange={setCountRef}>
                    <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {monthOptions.map(o => (
                        <SelectItem key={o.val} value={o.val}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <button type="button" onClick={() => setCountElsewhere(false)} className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                    Voltar ao mês do prazo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => { setCountRef(String(automaticMonthDate(dueDate || null, 0).getMonth() + 1).padStart(2, "0")); setCountElsewhere(true); }}
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  Contar em outro mês
                </button>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Mês do conteúdo</Label>
                <Select value={monthRef} onValueChange={setMonthRef}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {monthOptions.map(o => (
                      <SelectItem key={o.val} value={o.val}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-xs font-semibold text-muted-foreground">Membros da tarefa</Label>
            <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
              {sortedMembers.map((m) => {
                const selected = selectedMemberIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMember(m.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition",
                      selected
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-accent"
                    )}
                  >
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={m.avatar ?? undefined} />
                      <AvatarFallback className="text-[10px]">
                        {initials(m.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs">{m.name}</span>
                  </button>
                );
              })}
            </div>
            {selectedMemberIds.length === 0 && (
              <p className="text-xs text-muted-foreground">Selecione ao menos um membro</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">Data</Label>
            <DatePicker value={dueDate} onChange={(v) => setDueDate(v ?? format(new Date(), "yyyy-MM-dd"))} />
          </div>

          <CascadeOption choice={cascadeChoice} startDate={dueDate} />

          <div className="sticky bottom-0 -mx-6 mt-1 flex justify-end gap-2 border-t border-border/40 bg-popover px-6 py-3">
            <Button variant="ghost" onClick={onClose} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleCreate} disabled={createTask.isPending} className="rounded-xl">
              {createTask.isPending ? "Criando..." : "Criar tarefa"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
