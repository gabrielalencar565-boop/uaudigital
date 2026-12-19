import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Plus, Pencil, Trash2, Users, Filter, XCircle } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAllClients, useDeleteClient, useTeamMembers, useMagicNumberConfig, type ClientRow } from "@/features/data/queries";
import { useSquads } from "@/features/projetos/hooks/use-squads";
import {
  ClientFormDialog, monthInputToDate, clientSchema, emptyDefaults, syncContractMonths, useRegisterClient, type ClientFormValues,
} from "@/features/admin/components/ClientForm";

function useClientSquads() {
  return useQuery({
    queryKey: ["client_squads"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_squads" as any)
        .select("*");
      if (error) throw error;
      return (data ?? []) as unknown as { id: string; client_id: string; squad_id: string }[];
    },
  });
}

function useFinancialClientValues() {
  return useQuery({
    queryKey: ["financial_clients", "values"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_clients")
        .select("id, name, monthly_value, contract_start, contract_months, due_day");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; monthly_value: number; contract_start: string; contract_months: number; due_day: number | null }[];
    },
  });
}

function useAllActiveContractMonths() {
  return useQuery({
    queryKey: ["client_contract_months", "all"],
    queryFn: async () => {
      const { data: links, error: linkErr } = await supabase
        .from("magic2_client_links")
        .select("agenda_client_id, magic2_client_id");
      if (linkErr) throw linkErr;
      const ids = (links ?? []).map((l: any) => l.magic2_client_id);
      const result = new Map<string, Array<{ year: number; month: number }>>();
      if (ids.length === 0) return result;
      const { data: cycles, error: cyclesErr } = await supabase
        .from("magic2_cycles")
        .select("client_id, year, month, is_active")
        .in("client_id", ids)
        .eq("is_active", true);
      if (cyclesErr) throw cyclesErr;
      const m2agenda = new Map<string, string>(
        (links ?? []).map((l: any) => [l.magic2_client_id, l.agenda_client_id])
      );
      for (const c of (cycles ?? []) as any[]) {
        const aid = m2agenda.get(c.client_id);
        if (!aid) continue;
        const arr = result.get(aid) ?? [];
        arr.push({ year: c.year, month: c.month });
        result.set(aid, arr);
      }
      return result;
    },
  });
}

async function deactivateContractMonths(agendaClientId: string) {
  const { data: link, error: linkErr } = await supabase
    .from("magic2_client_links")
    .select("magic2_client_id")
    .eq("agenda_client_id", agendaClientId)
    .maybeSingle();
  if (linkErr) throw linkErr;
  if (!link?.magic2_client_id) return;
  const { error: upErr } = await supabase
    .from("magic2_cycles")
    .update({ is_active: false })
    .eq("client_id", link.magic2_client_id);
  if (upErr) throw upErr;
}


function normalizeClientName(s: string): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/^(dra?\.?|sr\.?|sra\.?)\s+/i, "")
    .replace(/\s+/g, " ");
}

export function AdminClientesPanel({
  initialClientId,
  onClientDialogChange,
}: {
  // Id de cliente vindo da URL (/configuracoes/clientes/:clienteId) — abre o
  // diálogo de edição automaticamente assim que a lista carregar.
  initialClientId?: string;
  onClientDialogChange?: (clientId: string | null) => void;
} = {}) {
  const clientsQ = useAllClients();
  const registerClient = useRegisterClient();
  const { dayFor, label: magicLabel } = useMagicNumberConfig();

  const deleteClient = useDeleteClient();
  const squadsQ = useSquads();
  const clientSquadsQ = useClientSquads();
  const teamMembersQ = useTeamMembers();
  const finValuesQ = useFinancialClientValues();
  const activeMonthsQ = useAllActiveContractMonths();
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [editClient, setEditClient] = useState<ClientRow | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<ClientRow | null>(null);
  const [endContract, setEndContract] = useState<ClientRow | null>(null);
  const [endDate, setEndDate] = useState<string>("");
  const [endReason, setEndReason] = useState<string>("");
  const [endSubmitting, setEndSubmitting] = useState(false);
  const [endScheduledChoice, setEndScheduledChoice] = useState<"keep" | "cancel">("keep");

  // Posts already scheduled for Instagram: ending the contract must not make them vanish or leave without a decision
  const endScheduledQ = useQuery({
    enabled: !!endContract,
    queryKey: ["end_contract_scheduled_posts", endContract?.id],
    queryFn: async (): Promise<{ id: string; publish_date: string }[]> => {
      const db = supabase as any;
      const { data: calendars, error: calErr } = await db.from("publication_calendars").select("id").eq("client_id", endContract!.id);
      if (calErr) throw calErr;
      const calendarIds = (calendars ?? []).map((c: { id: string }) => c.id);
      if (calendarIds.length === 0) return [];
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const { data, error } = await db
        .from("calendar_publications")
        .select("id, publish_date")
        .in("calendar_id", calendarIds)
        .eq("instagram_scheduled", true)
        .neq("instagram_status", "published")
        .is("deleted_at", null)
        .gte("publish_date", today)
        .order("publish_date", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
  const endScheduled = endScheduledQ.data ?? [];
  const fmtDay = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const [showInactive, setShowInactive] = useState(false);


  const squads = squadsQ.data ?? [];
  const teamMembers = teamMembersQ.data ?? [];
  const clientSquads = clientSquadsQ.data ?? [];

  const finValueMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of finValuesQ.data ?? []) {
      m.set(f.id, Number(f.monthly_value ?? 0));
      m.set("name:" + normalizeClientName(f.name), Number(f.monthly_value ?? 0));
    }
    return m;
  }, [finValuesQ.data]);

  const finContractMap = useMemo(() => {
    const m = new Map<string, { start: string; months: number; due_day: number | null }>();
    for (const f of finValuesQ.data ?? []) {
      const entry = { start: f.contract_start, months: Number(f.contract_months ?? 0), due_day: f.due_day ?? null };
      m.set(f.id, entry);
      m.set("name:" + normalizeClientName(f.name), entry);
    }
    return m;
  }, [finValuesQ.data]);

  const getFinValue = (client: { id: string; name: string }): number =>
    finValueMap.get(client.id) ?? finValueMap.get("name:" + normalizeClientName(client.name)) ?? 0;

  const getFinContract = (client: { id: string; name: string }) =>
    finContractMap.get(client.id) ?? finContractMap.get("name:" + normalizeClientName(client.name));

  const monthsRemaining = (client: { id: string; name: string }): number | null => {
    const fc = getFinContract(client);
    if (!fc || !fc.start || !fc.months) return null;
    const start = new Date(fc.start + "T00:00:00");
    if (Number.isNaN(start.getTime())) return null;
    const now = new Date();
    const elapsed =
      (now.getFullYear() - start.getFullYear()) * 12 +
      (now.getMonth() - start.getMonth());
    return fc.months - elapsed;
  };


  const clientSquadMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const cs of clientSquads) {
      const arr = map.get(cs.client_id) ?? [];
      arr.push(cs.squad_id);
      map.set(cs.client_id, arr);
    }
    return map;
  }, [clientSquads]);

  const squadMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of squads) map.set(s.id, s);
    return map;
  }, [squads]);

  const memberMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const m of teamMembers) map.set(m.user_id, m);
    return map;
  }, [teamMembers]);

  const clients = useMemo(() => {
    const all = clientsQ.data ?? [];
    if (showInactive) return all;
    return all.filter((c) => c.is_active);
  }, [clientsQ.data, showInactive]);


  const createForm = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: emptyDefaults,
  });

  const editForm = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: emptyDefaults,
  });

  const handleCreate = async (values: ClientFormValues) => {
    try {
      await registerClient.register(values);
      toast.success("Cliente criado e sincronizado com o Financeiro!");
      setCreateOpen(false);
      createForm.reset(emptyDefaults);
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao criar cliente");
    }
  };

  const handleEdit = async (values: ClientFormValues) => {
    if (!editClient) return;
    try {
      const pausedDate = monthInputToDate(values.paused_from);
      const resumedDate = monthInputToDate(values.resumed_from);
      // ended_at agora aceita data completa YYYY-MM-DD
      const endedDate = values.ended_at && /^\d{4}-\d{2}-\d{2}$/.test(values.ended_at)
        ? values.ended_at
        : monthInputToDate(values.ended_at);
      const hideFromFinancial = !values.appears_in_financial;

      // is_active derivado da timeline (status no mês atual).
      const today = new Date();
      const todayY = today.getFullYear();
      const todayM = today.getMonth() + 1;
      const todayD = today.getDate();
      const todayKey = todayY * 10000 + todayM * 100 + todayD;
      const isPausedNow = (() => {
        if (!pausedDate) return false;
        const [py, pm] = pausedDate.split("-").map(Number);
        if (py * 12 + (pm - 1) > todayY * 12 + (todayM - 1)) return false;
        if (!resumedDate) return true;
        const [ry, rm] = resumedDate.split("-").map(Number);
        return ry * 12 + (rm - 1) > todayY * 12 + (todayM - 1);
      })();
      const isEndedNow = (() => {
        if (!endedDate) return false;
        const [ey, em, ed] = endedDate.split("-").map(Number);
        return ey * 10000 + em * 100 + (ed ?? 1) <= todayKey;
      })();
      const computedActive = !isPausedNow && !isEndedNow;

      const { error } = await supabase
        .from("clients")
        .update({
          name: values.name,
          logo_url: values.logo_url || null,
          notes: values.notes || null,
          monthly_value: values.monthly_value || 0,
          contract_start: values.contract_start || null,
          services: values.services ?? [],
          participates_magic: values.participates_magic,
          participates_ranking: values.participates_ranking,
          has_goals: values.has_goals,
          appears_in_financial: values.appears_in_financial,
          paused_from: pausedDate,
          resumed_from: resumedDate,
          ended_at: endedDate,
          end_reason: values.end_reason?.trim() || null,
          is_active: computedActive,
        } as any)
        .eq("id", editClient.id);
      if (error) throw error;

      if (hideFromFinancial) {
        // Marcado para não aparecer no Financeiro
        await supabase.from("financial_revenues").delete().eq("client_id", editClient.id);
        await supabase.from("financial_clients").delete().eq("id", editClient.id);
      } else {
        // Garante que o cliente financeiro exista (recria se foi removido anteriormente)
        await supabase
          .from("financial_clients")
          .upsert({
            id: editClient.id,
            name: values.name,
            monthly_value: values.monthly_value || 0,
            contract_start: values.contract_start || new Date().toISOString().slice(0, 10),
            contract_months: values.contract_months ?? 12,
            due_day: values.due_day ?? 10,
            ended_at: endedDate,
            is_active: computedActive,
          } as any, { onConflict: "id" });
      }



      // Auto-marca os N meses contratados em magic2_cycles a partir de contract_start
      if (values.participates_magic) {
        try {
          await syncContractMonths(
            editClient.id,
            values.contract_start || editClient.contract_start || new Date().toISOString().slice(0, 10),
            values.contract_months ?? 0,
          );
        } catch (syncErr) {
          console.warn("syncContractMonths (edit) failed:", syncErr);
        }
      } else {
        try {
          await deactivateContractMonths(editClient.id);
        } catch (syncErr) {
          console.warn("deactivateContractMonths (edit) failed:", syncErr);
        }
      }





      clientsQ.refetch();
      qc.invalidateQueries({ queryKey: ["client_squads"] });
      qc.invalidateQueries({ queryKey: ["pm_stage_flows"] });
      qc.invalidateQueries({ queryKey: ["financial_clients"] });
      qc.invalidateQueries({ queryKey: ["client_contract_months"] });
      qc.invalidateQueries({ queryKey: ["magic2"] });
      toast.success("Cliente atualizado e sincronizado!");

      setEditClient(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao atualizar cliente");
    }
  };




  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deleteClient.mutateAsync({ clientId: deleteConfirm.id });
      toast.success("Cliente removido permanentemente");
      setDeleteConfirm(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao remover cliente");
    }
  };

  const openCreate = () => {
    createForm.reset(emptyDefaults);
    setCreateOpen(true);
  };

  const openEdit = (client: ClientRow) => {
    const fc = getFinContract(client);
    setEditClient(client);
    editForm.reset({
      name: client.name,
      logo_url: client.logo_url ?? "",
      notes: client.notes ?? "",
      monthly_value: getFinValue(client) || Number(client.monthly_value ?? 0),
      contract_start: fc?.start ?? client.contract_start ?? new Date().toISOString().slice(0, 10),
      contract_months: fc?.months ?? 12,
      due_day: fc?.due_day ?? 10,
      services: client.services ?? [],
      participates_magic: client.participates_magic ?? true,
      appears_in_financial: client.appears_in_financial ?? true,
      participates_ranking: client.participates_ranking ?? true,
      has_goals: client.has_goals ?? false,
      paused_from: client.paused_from ? client.paused_from.slice(0, 7) : "",
      resumed_from: client.resumed_from ? client.resumed_from.slice(0, 7) : "",
      ended_at: client.ended_at ? client.ended_at.slice(0, 10) : "",
      end_reason: (client as any).end_reason ?? "",
    });
    onClientDialogChange?.(client.id);
  };

  // Link direto/F5 em /configuracoes/clientes/:clienteId — assim que a lista carrega,
  // abre o diálogo de edição sozinho, sem precisar clicar em nada.
  useEffect(() => {
    if (!initialClientId || editClient?.id === initialClientId) return;
    const found = (clientsQ.data ?? []).find((c) => c.id === initialClientId);
    if (found) openEdit(found);
  }, [initialClientId, clientsQ.data]);

  return (
    <div className="space-y-6">
      <Card
        className="opacity-0"
        style={{ animation: "fadeUp 0.6s ease-out forwards", animationDelay: "0s" }}
      >
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Clientes Cadastrados
            </CardTitle>
            <CardDescription>{clients.length} cliente(s) exibido(s)</CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch id="show-inactive" checked={showInactive} onCheckedChange={setShowInactive} />
              <Label htmlFor="show-inactive" className="text-sm text-muted-foreground cursor-pointer">
                <Filter className="inline h-3 w-3 mr-1" />
                Mostrar pausados
              </Label>
            </div>
            <Button variant="brand" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Novo Cliente
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {clientsQ.isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-sm text-muted-foreground">Carregando clientes...</p>
            </div>
          ) : clients.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 text-sm text-muted-foreground">
                {showInactive ? "Nenhum cliente cadastrado." : "Nenhum cliente ativo."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Mensal</TableHead>
                    <TableHead>Squads</TableHead>
                    <TableHead>Contrato</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clients.map((client) => {
                    const squadIds = clientSquadMap.get(client.id) ?? [];
                    const finValue = getFinValue(client);
                    const remaining = monthsRemaining(client);
                    return (
                      <TableRow key={client.id} className={!client.is_active ? "opacity-60" : ""}>
                        <TableCell>
                          {client.ended_at ? (
                            <Badge variant="destructive" className="text-[10px]">
                              Encerrado {new Date(client.ended_at + "T00:00:00").toLocaleDateString("pt-BR", { month: "2-digit", year: "2-digit" })}
                            </Badge>
                          ) : (
                            <Badge variant="success">Ativo</Badge>
                          )}
                        </TableCell>


                        <TableCell className="font-medium">{client.name}</TableCell>
                        <TableCell className="text-sm tabular-nums">
                          {finValue.toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          })}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {squadIds.length === 0 ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : (
                              squadIds.map((sid) => {
                                const squad = squadMap.get(sid);
                                if (!squad) return null;
                                return (
                                  <Badge key={sid} variant="outline" className="text-xs">
                                    {squad.name}
                                  </Badge>
                                );
                              })
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {remaining === null ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : remaining < 0 ? (
                            <Badge variant="destructive" className="text-xs">
                              Encerrado há {Math.abs(remaining)} {Math.abs(remaining) === 1 ? "mês" : "meses"}
                            </Badge>
                          ) : remaining === 0 ? (
                            <Badge variant="destructive" className="text-xs">Encerra este mês</Badge>
                          ) : remaining <= 3 ? (
                            <Badge variant="warning" className="text-xs">
                              {remaining} {remaining === 1 ? "mês" : "meses"} restantes
                            </Badge>
                          ) : (
                            <Badge variant="success" className="text-xs">
                              {remaining} meses restantes
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(client)} title="Editar">
                              <Pencil className="h-4 w-4" />
                            </Button>


                            {!client.ended_at && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEndContract(client);
                                  const now = new Date();
                                  setEndDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
                                  setEndReason("");
                                }}
                                title="Encerrar contrato"
                              >
                                <XCircle className="h-4 w-4 text-destructive" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteConfirm(client)}
                              title="Excluir permanentemente"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>

                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog criar/editar — compartilha mesma estrutura */}
      <ClientFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Novo Cliente"
        form={createForm}
        onSubmit={handleCreate}
        submitting={registerClient.isPending}
        submitLabel="Criar e sincronizar"
      />

      <ClientFormDialog
        open={!!editClient}
        onOpenChange={(open) => {
          if (!open) {
            setEditClient(null);
            onClientDialogChange?.(null);
          }
        }}
        title="Editar Cliente"
        form={editForm}
        onSubmit={handleEdit}
        contractMonthsFor={editClient}
        submitLabel="Salvar"
      />

      <Dialog open={!!endContract} onOpenChange={(open) => { if (!open) { setEndContract(null); setEndReason(""); setEndScheduledChoice("keep"); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Encerrar contrato</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Encerrar o contrato de <strong>{endContract?.name}</strong>. Meses anteriores ao encerramento permanecem intactos no Financeiro, Metas e {magicLabel}.
            </p>
            <div className="space-y-1.5">
              <Label>Data de encerramento</Label>
              <Input type="month" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            {endScheduled.length > 0 && (
              <div className="space-y-3">
                <div className="space-y-0.5">
                  <Label>Posts agendados no Instagram</Label>
                  <p className="text-sm text-muted-foreground">
                    <strong className="font-semibold text-foreground">{endScheduled.length} {endScheduled.length === 1 ? "post" : "posts"}</strong>
                    {" "}de {fmtDay(endScheduled[0].publish_date)} até {fmtDay(endScheduled[endScheduled.length - 1].publish_date)}. O que fazer com {endScheduled.length === 1 ? "ele" : "eles"}?
                  </p>
                </div>
                <div role="radiogroup" className="grid gap-2">
                  {([
                    ["keep", "Deixar sair normalmente", "Publicados nas datas marcadas e visíveis em Clientes → Encerrados."],
                    ["cancel", "Cancelar os agendamentos", "Continuam salvos, mas não saem. Dá para reagendar depois."],
                  ] as const).map(([value, title, hint]) => {
                    const selected = endScheduledChoice === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setEndScheduledChoice(value)}
                        className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${selected ? "border-primary/60 bg-primary/5" : "border-border/50 hover:bg-accent/30"}`}
                      >
                        <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? "border-primary" : "border-muted-foreground/40"}`}>
                          {selected && <span className="h-2 w-2 rounded-full bg-primary" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium leading-tight">{title}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Motivo do encerramento</Label>
              <Textarea
                rows={4}
                placeholder="Descreva o motivo do encerramento do contrato..."
                value={endReason}
                onChange={(e) => setEndReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => { setEndContract(null); setEndReason(""); setEndScheduledChoice("keep"); }}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={endSubmitting || !endDate || !endReason.trim()}
              onClick={async () => {
                if (!endContract) return;
                setEndSubmitting(true);
                try {
                  const endedDate = /^\d{4}-\d{2}$/.test(endDate) ? `${endDate}-01` : endDate;
                  const { error } = await supabase
                    .from("clients")
                    .update({
                      ended_at: endedDate,
                      end_reason: endReason.trim(),
                      is_active: false,
                    } as any)
                    .eq("id", endContract.id);
                  if (error) throw error;
                  if (endScheduledChoice === "cancel" && endScheduled.length > 0) {
                    const { error: unschedErr } = await (supabase as any)
                      .from("calendar_publications")
                      .update({ instagram_scheduled: false })
                      .in("id", endScheduled.map((p) => p.id));
                    if (unschedErr) throw unschedErr;
                    qc.invalidateQueries({ queryKey: ["calendar_publications"] });
                    qc.invalidateQueries({ queryKey: ["pm_tasks"] });
                  }
                  await supabase
                    .from("financial_clients")
                    .update({ ended_at: endedDate, end_reason: endReason.trim(), is_active: false } as any)
                    .eq("id", endContract.id);
                  // Remove receitas futuras (após o mês de encerramento) do Financeiro
                  const [ey, em] = endedDate.split("-").map(Number);
                  await supabase
                    .from("financial_revenues")
                    .delete()
                    .eq("client_id", endContract.id)
                    .or(`year.gt.${ey},and(year.eq.${ey},month.gt.${em})`);
                  qc.invalidateQueries({ queryKey: ["clients_admin_all"] });
                  qc.invalidateQueries({ queryKey: ["clients"] });
                  qc.invalidateQueries({ queryKey: ["financial_clients"] });
                  qc.invalidateQueries({ queryKey: ["fin-clients"] });
                  qc.invalidateQueries({ queryKey: ["financial_revenues"] });
                  toast.success(`Contrato encerrado em ${new Date(endedDate + "T00:00:00").toLocaleDateString("pt-BR", { month: "2-digit", year: "numeric" })}`);
                  setEndContract(null);
                  setEndReason("");
                  setEndScheduledChoice("keep");
                } catch (e: any) {
                  toast.error(e?.message ?? "Erro ao encerrar contrato");
                } finally {
                  setEndSubmitting(false);
                }
              }}
            >
              {endSubmitting ? "Encerrando..." : "Encerrar contrato"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => !open && setDeleteConfirm(null)}>

        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>⚠️ Excluir permanentemente</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja <strong>excluir permanentemente</strong> o cliente "{deleteConfirm?.name}"?
              <br /><br />
              <strong>Isso removerá todas as tarefas, ciclos e histórico associados.</strong>
              <br /><br />
              💡 Se o cliente apenas encerrou o contrato, prefira <strong>pausar</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteClient.isPending ? "Removendo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Dialog reutilizável (criar e editar)
// ─────────────────────────────────────────────────────────────────
