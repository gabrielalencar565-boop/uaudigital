import { useRef, useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { DollarSign, ImagePlus } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { makeDiaDFor, type DiaDOverride } from "@/features/data/dia-d";
import { SquadCard } from "@/features/clientes/components/ClienteConfiguracoes";
import { ContractMonthsSelector } from "@/features/admin/components/ContractMonthsSelector";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateClient, useMagicNumberConfig, type ClientRow } from "@/features/data/queries";

export const SERVICE_OPTIONS = [
  "Social Media",
  "Design",
  "Vídeo",
  "Tráfego Pago",
  "Fotografia",
  "Copywriting",
  "Site / Landing Page",
  "Consultoria",
];

export const clientSchema = z.object({
  name: z.string().min(1, "Nome é obrigatório").max(100),
  logo_url: z.string().optional().or(z.literal("")),
  notes: z.string().max(500).optional().or(z.literal("")),
  monthly_value: z.coerce.number().min(0).default(0),
  contract_start: z.string().optional().or(z.literal("")),
  contract_months: z.coerce.number().int().min(1).max(240).default(12),
  due_day: z.coerce.number().int().min(1).max(31).default(10),
  services: z.array(z.string()).default([]),
  participates_magic: z.boolean().default(true),
  appears_in_financial: z.boolean().default(true),
  participates_ranking: z.boolean().default(true),
  has_goals: z.boolean().default(false),
  paused_from: z.string().optional().or(z.literal("")),
  resumed_from: z.string().optional().or(z.literal("")),
  ended_at: z.string().optional().or(z.literal("")),
  end_reason: z.string().max(500).optional().or(z.literal("")),
  plan_name: z.string().max(80).optional().or(z.literal("")),
});

export type ClientFormValues = z.infer<typeof clientSchema>;

export const emptyDefaults: ClientFormValues = {
  name: "",
  logo_url: "",
  notes: "",
  monthly_value: 0,
  contract_start: new Date().toISOString().slice(0, 10),
  contract_months: 12,
  due_day: 10,
  services: [],
  participates_magic: true,
  appears_in_financial: true,
  participates_ranking: true,
  has_goals: false,
  paused_from: "",
  resumed_from: "",
  ended_at: "",
  end_reason: "",
  plan_name: "",
};


export async function syncContractMonths(agendaClientId: string, startISO: string | null | undefined, months: number) {
  if (!agendaClientId || !startISO || !months || months <= 0) return;
  const { data: magic2ClientId, error: linkErr } = await supabase
    .rpc("magic2_ensure_client_link", { _agenda_client_id: agendaClientId });
  if (linkErr) throw linkErr;
  if (!magic2ClientId) return;
  // magic2_cycles.due_date is RLS-constrained to make_date(year, month, current_dia_d(year, month)) — the month's Dia D (default or exception), must match exactly.
  const { data: agencyId } = await (supabase as any).rpc("current_agency_id");
  const settingsQuery: any = supabase.from("app_settings").select("magic_number_day");
  const { data: settings } = await (agencyId ? settingsQuery.eq("agency_id", agencyId) : settingsQuery.eq("id", 1)).maybeSingle();
  const magicDay = (settings as any)?.magic_number_day ?? 27;
  // meses com Dia D diferente do padrão (exceções por ciclo)
  const { data: overrideRows } = await (supabase as any).from("dia_d_overrides").select("year, month, day, reason");
  const dayFor = makeDiaDFor(magicDay, (overrideRows ?? []) as DiaDOverride[]);
  const [y, m] = startISO.split("-").map(Number);
  const rows: any[] = [];
  for (let i = 0; i < months; i++) {
    const date = new Date(y, (m - 1) + i, 1);
    const yy = date.getFullYear();
    const mm = date.getMonth() + 1;
    rows.push({
      client_id: magic2ClientId,
      year: yy,
      month: mm,
      due_date: `${yy}-${String(mm).padStart(2, "0")}-${String(dayFor(yy, mm)).padStart(2, "0")}`,
      is_active: true,
    });
  }
  const { error: upErr } = await supabase
    .from("magic2_cycles")
    .upsert(rows, { onConflict: "client_id,year,month" });
  if (upErr) throw upErr;
}

// Converte 'YYYY-MM' (input type=month) ou 'YYYY-MM-DD' para 'YYYY-MM-01' (date column).
export const monthInputToDate = (s?: string | null): string | null => {
  if (!s) return null;
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.slice(0, 7) + "-01";
  return null;
};

/** O cadastro completo: cria o cliente, acerta o Financeiro e marca os meses do contrato. */
export function useRegisterClient() {
  const qc = useQueryClient();
  const createClient = useCreateClient();
  const { dayFor } = useMagicNumberConfig();

  const register = async (values: ClientFormValues): Promise<string> => {
    const now = new Date();
    const dueDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(dayFor(now.getFullYear(), now.getMonth() + 1)).padStart(2, "0")}`;
    const newId: string = await createClient.mutateAsync({
      name: values.name,
      magic_due_date: dueDate,
      notes: values.notes || undefined,
      plan_name: values.plan_name?.trim() || null,
      monthly_value: values.monthly_value || 0,
      contract_start: values.contract_start || new Date().toISOString().slice(0, 10),
      services: values.services ?? [],
      participates_magic: values.participates_magic,
      participates_ranking: values.participates_ranking,
      has_goals: values.has_goals,
    });
    if (newId) {
      const hideFromFinancial = !values.appears_in_financial;
      await supabase
        .from("clients")
        .update({
          logo_url: values.logo_url || null,
          paused_from: monthInputToDate(values.paused_from),
          resumed_from: monthInputToDate(values.resumed_from),
          ended_at: values.ended_at || null,
          end_reason: values.end_reason?.trim() || null,
          appears_in_financial: values.appears_in_financial,
        } as any)
        .eq("id", newId);
      if (hideFromFinancial) {
        // Cliente marcado para não aparecer no Financeiro
        await supabase.from("financial_revenues").delete().eq("client_id", newId);
        await supabase.from("financial_clients").delete().eq("id", newId);
      } else if (values.contract_months != null || values.due_day != null) {
        await supabase
          .from("financial_clients")
          .update({
            contract_months: values.contract_months ?? 12,
            due_day: values.due_day ?? 10,
          } as any)
          .eq("id", newId);
      }

      // Auto-marca os N meses contratados em magic2_cycles
      if (values.participates_magic) {
        try {
          await syncContractMonths(
            newId,
            values.contract_start || new Date().toISOString().slice(0, 10),
            values.contract_months ?? 0,
          );
        } catch (syncErr) {
          console.warn("syncContractMonths (create) failed:", syncErr);
        }
      }
    }
    qc.invalidateQueries({ queryKey: ["financial_clients"] });
    qc.invalidateQueries({ queryKey: ["fin-clients"] });
    qc.invalidateQueries({ queryKey: ["client_contract_months"] });
    qc.invalidateQueries({ queryKey: ["magic2"] });
    return newId;
  };

  return { register, isPending: createClient.isPending };
}

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  form: ReturnType<typeof useForm<ClientFormValues>>;
  onSubmit: (values: ClientFormValues) => void | Promise<void>;
  contractMonthsFor?: ClientRow | null;
  submitting?: boolean;
  submitLabel: string;
  description?: string;
  showPlan?: boolean;
};

export function ClientFormDialog({
  open,
  onOpenChange,
  title,
  form,
  onSubmit,
  contractMonthsFor,
  submitting,
  submitLabel,
  description,
  showPlan,
}: DialogProps) {
  const services = form.watch("services") ?? [];
  const endedAt = form.watch("ended_at") ?? "";
  const isEnded = !!endedAt;
  const logoUrl = form.watch("logo_url");
  const clientName = form.watch("name");
  const { label: magicLabel } = useMagicNumberConfig();
  const { user } = useSession();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoFile = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Envie uma imagem");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Máximo 5MB");
      return;
    }
    setUploadingLogo(true);
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `client-logos/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("app-assets").upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
      if (up.error) throw up.error;
      const pub = supabase.storage.from("app-assets").getPublicUrl(path);
      form.setValue("logo_url", pub.data.publicUrl, { shouldDirty: true });
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao enviar foto");
    } finally {
      setUploadingLogo(false);
    }
  };

  // Parse YYYY-MM-DD into parts
  const [ey, em, ed] = (() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endedAt);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    const m2 = /^(\d{4})-(\d{2})$/.exec(endedAt);
    if (m2) return [Number(m2[1]), Number(m2[2]), 1];
    return [0, 0, 0];
  })();

  const daysInMonth = (y: number, mo: number) => new Date(y, mo, 0).getDate();
  const now = new Date();
  const currentY = now.getFullYear();
  const years = Array.from({ length: 11 }, (_, i) => currentY - 5 + i);
  const months = [
    { v: 1, n: "Jan" }, { v: 2, n: "Fev" }, { v: 3, n: "Mar" },
    { v: 4, n: "Abr" }, { v: 5, n: "Mai" }, { v: 6, n: "Jun" },
    { v: 7, n: "Jul" }, { v: 8, n: "Ago" }, { v: 9, n: "Set" },
    { v: 10, n: "Out" }, { v: 11, n: "Nov" }, { v: 12, n: "Dez" },
  ];
  const maxDay = ey && em ? daysInMonth(ey, em) : 31;

  const setEndedPart = (part: "y" | "m" | "d", val: number) => {
    const ny = part === "y" ? val : (ey || currentY);
    const nm = part === "m" ? val : (em || now.getMonth() + 1);
    let nd = part === "d" ? val : (ed || 1);
    const dim = daysInMonth(ny, nm);
    if (nd > dim) nd = dim;
    const s = `${ny}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
    form.setValue("ended_at", s, { shouldDirty: true });
  };

  const reactivate = () => {
    form.setValue("ended_at", "", { shouldDirty: true });
    form.setValue("end_reason", "", { shouldDirty: true });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)}>
          {isEnded ? (
            <>
              <section className="space-y-3">
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Contrato encerrado. Edite a data e o motivo, ou reative para voltar a editar todos os campos.
                </div>
                <div className="space-y-1.5">
                  <Label>Nome</Label>
                  <Input value={form.watch("name")} readOnly className="opacity-70" />
                </div>
                <div className="space-y-1.5">
                  <Label>Data de encerramento</Label>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={ed || ""}
                      onChange={(e) => setEndedPart("d", Number(e.target.value))}
                      className="h-10 rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Dia</option>
                      {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>{String(d).padStart(2, "0")}</option>
                      ))}
                    </select>
                    <select
                      value={em || ""}
                      onChange={(e) => setEndedPart("m", Number(e.target.value))}
                      className="h-10 rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Mês</option>
                      {months.map((m) => (
                        <option key={m.v} value={m.v}>{m.n}</option>
                      ))}
                    </select>
                    <select
                      value={ey || ""}
                      onChange={(e) => setEndedPart("y", Number(e.target.value))}
                      className="h-10 rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Ano</option>
                      {years.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Motivo do encerramento</Label>
                  <Textarea
                    rows={4}
                    placeholder="Descreva o motivo do encerramento do contrato..."
                    {...form.register("end_reason")}
                  />
                </div>
                <Button type="button" variant="ghost" onClick={reactivate} className="text-xs">
                  Reativar contrato
                </Button>
              </section>
            </>
          ) : (
            <>
              {/* Identificação */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Identificação</h3>
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-purple-500 via-pink-500 to-orange-400 text-lg font-bold text-white">
                    {logoUrl ? (
                      <img src={logoUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      clientName?.trim().charAt(0).toUpperCase() || "?"
                    )}
                  </div>
                  <div className="space-y-1">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleLogoFile(file);
                        e.target.value = "";
                      }}
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingLogo}
                        onClick={() => logoInputRef.current?.click()}
                      >
                        <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                        {uploadingLogo ? "Enviando..." : logoUrl ? "Alterar foto" : "Adicionar foto"}
                      </Button>
                      {logoUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-xs text-muted-foreground"
                          onClick={() => form.setValue("logo_url", "", { shouldDirty: true })}
                        >
                          Remover
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">Foto ou logo do cliente (máx. 5MB).</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-name">Nome do Cliente *</Label>
                  <Input placeholder="Ex.: Empresa XYZ" id="client-name" {...form.register("name")} />
                  {form.formState.errors.name && (
                    <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                  )}
                </div>
              </section>

              <Separator />

              {/* Contrato */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5" /> Contrato
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {showPlan && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="client-plan_name">Plano</Label>
                      <Input placeholder="Opcional" id="client-plan_name" {...form.register("plan_name")} />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="client-monthly_value">Valor mensal (R$)</Label>
                    <Input type="number" step="0.01" min="0" id="client-monthly_value" {...form.register("monthly_value")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="client-contract_start">Início do contrato</Label>
                    <Input type="date" id="client-contract_start" {...form.register("contract_start")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="client-contract_months">Duração (meses)</Label>
                    <Input type="number" step="1" min="1" max="240" id="client-contract_months" {...form.register("contract_months")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="client-due_day">Dia de pagamento</Label>
                    <Input type="number" step="1" min="1" max="31" id="client-due_day" {...form.register("due_day")} />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <label className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 cursor-pointer hover:bg-accent/50 transition-colors">
                    <Checkbox
                      checked={!form.watch("participates_magic")}
                      onCheckedChange={(checked) => form.setValue("participates_magic", !checked)}
                    />
                    <span className="text-sm">Não aparecer no {magicLabel}</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 cursor-pointer hover:bg-accent/50 transition-colors">
                    <Checkbox
                      checked={!form.watch("appears_in_financial")}
                      onCheckedChange={(checked) => form.setValue("appears_in_financial", !checked)}
                    />
                    <span className="text-sm">Não aparecer no Financeiro (cliente interno)</span>
                  </label>
                </div>
              </section>

              <Separator />

              {/* Operação */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Operação</h3>

                {contractMonthsFor && <SquadCard clientId={contractMonthsFor.id} />}

                <div className="space-y-2">
                  <Label>Serviços Contratados</Label>
                  <div className="flex flex-wrap gap-2">
                    {SERVICE_OPTIONS.map((svc) => {
                      const active = services.includes(svc);
                      return (
                        <button
                          key={svc}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? services.filter((s: string) => s !== svc)
                              : [...services, svc];
                            form.setValue("services", next, { shouldDirty: true });
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-transparent border-border hover:bg-accent"
                          }`}
                        >
                          {svc}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <Separator />

              {/* Observações */}
              <section className="space-y-2">
                <Label htmlFor="client-notes">Observações</Label>
                <Textarea
                  id="client-notes"
                  placeholder="Informações adicionais sobre o cliente..."
                  {...form.register("notes")}
                  rows={2}
                />
              </section>

              {/* Meses de contrato (apenas no editar) */}
              {contractMonthsFor && (
                <>
                  <Separator />
                  <ContractMonthsSelector
                    clientId={contractMonthsFor.id}
                    clientName={contractMonthsFor.name}
                  />
                </>
              )}
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="brand" disabled={submitting}>
              {submitting ? "Salvando..." : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

