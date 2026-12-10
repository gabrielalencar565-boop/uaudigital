import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Trash2, UserRoundCog } from "lucide-react";
import { endOfMonth, format, parseISO } from "date-fns";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useSession } from "@/hooks/use-session";
import { useRole } from "@/hooks/use-role";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTeamMembers } from "@/features/data/queries";
import { useStageFlows } from "./PmStageFlowConfig";
import { PM_ACTIVE_STAGES } from "../pm-constants";
import { useCreateSubstitution, useDeleteSubstitution, useSubstitutions, type Substitution } from "../hooks/use-substitutions";

const REVIEW_LABELS: Record<string, string> = {
  revisao_pauta: "Revisão do Planejamento",
  revisao_design: "Revisão do Design",
  revisao_video: "Revisão do Vídeo",
};
// alterações seguem a pessoa do cargo; entrega/revisão genérica/alteracoes não têm responsável por cliente
const SKIP = new Set(["entrega", "revisao", "alteracoes", "alteracao_pauta", "alteracao_design", "alteracao_video"]);
const labelOf = (key: string) => REVIEW_LABELS[key] ?? PM_ACTIVE_STAGES.find((s) => s.key === key)?.label ?? null;

const initials = (name: string) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const br = (d: string) => format(parseISO(d), "dd/MM");

type Person = { user_id: string; display_name: string; avatar_url: string | null };

function PersonAvatar({ p, className }: { p: Person | undefined; className?: string }) {
  return (
    <Avatar className={cn("h-7 w-7", className)}>
      <AvatarImage src={p?.avatar_url ?? undefined} className="object-cover" />
      <AvatarFallback className="text-[10px]">{initials(p?.display_name ?? "?")}</AvatarFallback>
    </Avatar>
  );
}

/**
 * Substituição temporária (férias, ausência) dos responsáveis deste cliente. Enquanto vale, toda tarefa que iria para a
 * titular vai para a substituta (o banco faz a troca); o que já estava com a titular não muda.
 */
export function ClientSubstitutions({ clientId, clientName }: { clientId: string; clientName: string }) {
  const { user } = useSession();
  const { isAdmin } = useRole(user?.id);
  const teamQ = useTeamMembers();
  const flowsQ = useStageFlows();
  const subsQ = useSubstitutions();
  const create = useCreateSubstitution();
  const remove = useDeleteSubstitution();

  const today = format(new Date(), "yyyy-MM-dd");
  const people = useMemo(() => new Map((teamQ.data ?? []).map((m) => [m.user_id, m as Person])), [teamQ.data]);

  // quem é responsável por quais etapas neste cliente
  const owners = useMemo(() => {
    const flow = (flowsQ.data ?? []).find((f) => f.is_default) ?? (flowsQ.data ?? [])[0];
    const assignees = (flow?.stage_assignees ?? {}) as Record<string, Record<string, unknown>>;
    const byUser = new Map<string, string[]>();
    for (const [stage, perClient] of Object.entries(assignees)) {
      if (SKIP.has(stage)) continue;
      const label = labelOf(stage);
      const raw = perClient?.[clientId];
      const uid = Array.isArray(raw) ? raw[0] : raw;
      if (!label || typeof uid !== "string" || !uid) continue;
      byUser.set(uid, [...(byUser.get(uid) ?? []), label]);
    }
    return [...byUser.entries()]
      .filter(([uid]) => people.has(uid))
      .map(([uid, stages]) => ({ person: people.get(uid)!, stages }))
      .sort((a, b) => a.person.display_name.localeCompare(b.person.display_name, "pt-BR"));
  }, [flowsQ.data, clientId, people]);

  // substituições deste cliente que ainda valem (em curso ou agendadas)
  const subsByUser = useMemo(() => {
    const m = new Map<string, Substitution[]>();
    for (const s of subsQ.data ?? []) {
      if (s.client_id !== clientId || s.end_date < today) continue;
      m.set(s.absent_user_id, [...(m.get(s.absent_user_id) ?? []), s]);
    }
    return m;
  }, [subsQ.data, clientId, today]);

  const [editing, setEditing] = useState<Person | null>(null);
  const [picking, setPicking] = useState(false);
  const [substitute, setSubstitute] = useState("");
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(format(endOfMonth(new Date()), "yyyy-MM-dd"));

  const openFor = (p: Person) => {
    setPicking(false);
    setEditing(p);
    setSubstitute("");
    setFrom(today);
    setUntil(format(endOfMonth(new Date()), "yyyy-MM-dd"));
  };

  const invalid = !substitute ? "Escolha quem vai cobrir." : until < from ? "A data final vem antes da inicial." : null;

  const submit = () => {
    if (!editing || invalid) return;
    create.mutate(
      { client_id: clientId, absent_user_id: editing.user_id, substitute_user_id: substitute, start_date: from, end_date: until },
      {
        onSuccess: () => {
          toast.success(`${people.get(substitute)?.display_name ?? "A substituta"} cobre ${editing.display_name} de ${br(from)} a ${br(until)}.`);
          setEditing(null);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar a substituição."),
      },
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <UserRoundCog className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Substituição temporária · {clientName}</p>
      </div>
      <p className="text-xs text-muted-foreground">
        Férias ou ausência: no período, as tarefas que iriam para a pessoa vão para quem cobre. O que já estava com ela não muda; depois do fim, as novas voltam para ela sozinhas.
      </p>
      {owners.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/50 px-3 py-6 text-center text-xs text-muted-foreground">
          Este cliente ainda não tem responsáveis por etapa.
        </p>
      ) : (
        <>
          {/* barrinha: fotos empilhadas da equipe; ao abrir, cada foto escolhe quem vai ser substituída */}
          <button
            type="button"
            onClick={() => setPicking((v) => !v)}
            aria-expanded={picking}
            className={cn(
              "flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs text-muted-foreground transition hover:bg-accent/30",
              picking ? "border-primary/50" : "border-border/60",
            )}
          >
            <span className="flex -space-x-2">
              {owners.slice(0, 5).map(({ person }) => (
                <PersonAvatar key={person.user_id} p={person} className="h-6 w-6 ring-2 ring-card" />
              ))}
            </span>
            {owners.length} {owners.length === 1 ? "pessoa" : "pessoas"}
            {isAdmin && <span className="text-foreground">· Substituir alguém</span>}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", picking && "rotate-180")} />
          </button>

          {picking && (
            <div className="flex flex-wrap gap-1.5">
              {owners.map(({ person, stages }) => (
                <button
                  key={person.user_id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => openFor(person)}
                  title={isAdmin ? `Substituir ${person.display_name} (${stages.join(" · ")})` : stages.join(" · ")}
                  className="flex items-center gap-1.5 rounded-full bg-muted/60 py-0.5 pl-0.5 pr-2.5 text-xs transition enabled:hover:bg-primary/15 disabled:cursor-default"
                >
                  <PersonAvatar p={person} className="h-6 w-6" />
                  <span className="font-medium">{person.display_name.split(" ")[0]}</span>
                  <span className="max-w-[140px] truncate text-[10px] text-muted-foreground">{stages.join(" · ")}</span>
                </button>
              ))}
            </div>
          )}

          {owners.flatMap(({ person }) => (subsByUser.get(person.user_id) ?? []).map((s) => {
            const sub = people.get(s.substitute_user_id);
            const active = s.start_date <= today;
            return (
              <div key={s.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs", active ? "bg-amber-500/10" : "bg-muted/50")}>
                <PersonAvatar p={person} className="h-5 w-5 opacity-60" />
                <span className="text-muted-foreground line-through">{person.display_name.split(" ")[0]}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                <PersonAvatar p={sub} className="h-5 w-5" />
                <span className="min-w-0 flex-1 truncate font-medium">{sub?.display_name ?? "Pessoa removida"}</span>
                <span className={cn("shrink-0", active ? "text-amber-500" : "text-muted-foreground")}>
                  {active ? `até ${br(s.end_date)}` : `${br(s.start_date)} a ${br(s.end_date)}`}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    className="shrink-0 rounded p-0.5 text-muted-foreground transition hover:text-destructive"
                    title="Encerrar substituição"
                    aria-label="Encerrar substituição"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(s.id, { onSuccess: () => toast.success("Substituição encerrada.") })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          }))}
        </>
      )}
      {!isAdmin && <p className="text-xs text-muted-foreground">Só administradores criam substituições.</p>}

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o && !create.isPending) setEditing(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Quem cobre {editing?.display_name.split(" ")[0]}?</DialogTitle>
            <DialogDescription>
              No período, as tarefas deste cliente que iriam para {editing?.display_name.split(" ")[0]} vão para a pessoa escolhida, junto com os avisos e lembretes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Substituta</p>
              <Select value={substitute} onValueChange={setSubstitute}>
                <SelectTrigger><SelectValue placeholder="Escolher pessoa" /></SelectTrigger>
                <SelectContent>
                  {(teamQ.data ?? []).filter((m) => m.user_id !== editing?.user_id).map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>{m.display_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">De</p>
                <DatePicker value={from} onChange={setFrom} />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Até</p>
                <DatePicker value={until} onChange={setUntil} />
              </div>
            </div>
            {invalid && substitute && <p className="text-xs text-destructive">{invalid}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={create.isPending}>Cancelar</Button>
            <Button onClick={submit} disabled={!!invalid || create.isPending}>{create.isPending ? "Salvando…" : "Salvar substituição"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
