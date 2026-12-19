import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useMediaInsights, useMetricSnapshots } from "@/features/resultados/hooks/use-resultados";
import { useSaveMonthPlan } from "../hooks/use-month-plan";
import { MonthPlanHelper } from "./MonthPlanHelper";
import { METRICS, OBJECTIVES, SUPPORT_BY_OBJECTIVE, baselineOf, metricLabel, planTitle, suggestTargets, type Level, type MetricKey, type MonthPlan, type ObjectiveType } from "../lib/month-plan";

const int = (n: number) => n.toLocaleString("pt-BR");
const withDots = (digits: string) => (digits ? int(Number(digits)) : "");
const DELIVERY_HINTS = ["Reels sobre o tema", "Carrosséis de antes e depois", "Prova social de cliente"];

const pill = (active: boolean) =>
  cn("rounded-full border px-3 py-1.5 text-xs transition", active ? "border-violet-500/50 bg-violet-500/15 text-violet-400" : "border-border/60 text-muted-foreground hover:text-foreground");

export function MonthPlanDialog({ clientId, clientName, month, plan, onClose }: {
  clientId: string; clientName?: string; month: string; plan: MonthPlan | null; onClose: () => void;
}) {
  const save = useSaveMonthPlan();
  const snapshots = useMetricSnapshots(clientId);
  const media = useMediaInsights(clientId);
  const current = baselineOf(snapshots.data ?? [], media.data ?? [], month);
  // o corte de um plano já salvo não muda, senão a meta mudaria de sentido no meio do mês
  const cut = plan?.targets?.corte ?? current.numbers.corte;
  const hasNumbers = METRICS.some((m) => current.numbers[m.key] !== undefined);

  const [type, setType] = useState<ObjectiveType>(plan?.objective_type ?? "servico");
  const preset = OBJECTIVES.find((o) => o.key === type)!;
  const [objective, setObjective] = useState(plan?.objective ?? "");
  const [deliveries, setDeliveries] = useState(() =>
    plan?.deliveries?.length ? plan.deliveries.map((d) => ({ quantity: String(d.quantity), label: d.label })) : DELIVERY_HINTS.map(() => ({ quantity: "", label: "" })),
  );
  const [level, setLevel] = useState<Level>("realistic");
  // Só guarda o que a pessoa digitou; o resto acompanha a sugestão. Um plano já salvo mantém as metas dele.
  const [typed, setTyped] = useState<Partial<Record<MetricKey, string>>>(() =>
    Object.fromEntries(Object.entries(plan?.targets ?? {}).map(([k, v]) => [k, String(v)])),
  );
  const suggested = suggestTargets(current.numbers, level);
  // uma principal e duas de apoio: mais que isso e ninguém sabe qual importa
  const savedSupport = plan?.targets?.posts_fortes ? METRICS.map((m) => m.key).filter((k) => k !== "posts_fortes" && plan.targets[k]) : [];
  const [chosen, setChosen] = useState<(MetricKey | null)[]>([savedSupport[0] ?? null, savedSupport[1] ?? null]);
  const support = chosen.map((key, i) => key ?? SUPPORT_BY_OBJECTIVE[type][i]);
  const rows: MetricKey[] = ["posts_fortes", ...support];
  const [kpiClient, setKpiClient] = useState(plan?.kpi_client ?? "");

  const setRow = (index: number, field: "quantity" | "label", value: string) =>
    setDeliveries((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));

  // ideia escolhida ocupa a primeira linha vazia, ou entra numa nova
  const addDelivery = (label: string, quantity: number) =>
    setDeliveries((rows) => {
      const row = { quantity: String(quantity), label };
      const empty = rows.findIndex((r) => !r.label.trim() && !r.quantity);
      return empty >= 0 ? rows.map((r, i) => (i === empty ? row : r)) : [...rows, row];
    });

  const chooseLevel = (next: Level) => {
    setLevel(next);
    setTyped({});
  };

  const submit = () => {
    const items = deliveries.map((d) => ({ quantity: Math.floor(Number(d.quantity)), label: d.label.trim() })).filter((d) => d.label && d.quantity > 0);
    if (!objective.trim()) return toast.error("Escreva o objetivo do mês.");
    if (items.length === 0) return toast.error("Informe pelo menos uma entrega, com a quantidade.");
    const targets = Object.fromEntries(
      rows.map((key) => [key, typed[key] !== undefined ? Number(typed[key]) : suggested[key]]).filter(([, v]) => Number(v) > 0),
    );
    if (targets.posts_fortes) targets.corte = cut!;
    save.mutate(
      {
        client_id: clientId,
        month,
        objective_type: type,
        objective: objective.trim(),
        deliveries: items,
        targets,
        baseline: current.numbers,
        kpi_main: metricLabel("posts_fortes", cut),
        kpi_support: support.map((key) => metricLabel(key, cut)).join(" e "),
        kpi_client: kpiClient.trim() || null,
      },
      {
        onSuccess: () => { toast.success("Plano do mês salvo."); onClose(); },
        onError: () => toast.error("Não deu para salvar o plano. Tente de novo."),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="z-[140] max-h-[88vh] max-w-xl gap-5 overflow-y-auto" overlayClassName="z-[140]">
        <div>
          <DialogTitle className="text-lg font-bold">{planTitle(month)}</DialogTitle>
          <DialogDescription>{clientName ?? "Defina antes de criar os conteúdos do mês."}</DialogDescription>
        </div>

        <MonthPlanHelper
          clientId={clientId}
          month={month}
          media={media.data ?? []}
          snapshots={snapshots.data ?? []}
          added={deliveries.map((d) => d.label)}
          startOpen={!plan?.objective}
          onAdd={addDelivery}
          onObjective={setObjective}
        />

        <div className="space-y-2">
          <Label htmlFor="plan-objective">Objetivo do mês</Label>
          <div className="flex flex-wrap gap-2">
            {OBJECTIVES.map((o) => (
              <button key={o.key} type="button" className={pill(type === o.key)} aria-pressed={type === o.key} onClick={() => setType(o.key)}>
                {o.label}
              </button>
            ))}
          </div>
          <Input id="plan-objective" value={objective} onChange={(e) => setObjective(e.target.value)} placeholder={`Ex.: ${preset.example}`} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Entregas do mês <span className="font-normal text-muted-foreground">(depende só da equipe)</span></p>
          {deliveries.map((row, i) => (
            <div key={i} className="flex gap-2">
              <Input type="number" min={1} inputMode="numeric" aria-label="Quantidade" className="w-20" placeholder="Qtd." value={row.quantity} onChange={(e) => setRow(i, "quantity", e.target.value)} />
              <Input aria-label="Entrega" placeholder={DELIVERY_HINTS[i] ?? "Outra entrega"} value={row.label} onChange={(e) => setRow(i, "label", e.target.value)} />
              <Button variant="ghost" size="icon" className="shrink-0" aria-label="Tirar entrega" onClick={() => setDeliveries((rows) => rows.filter((_, x) => x !== i))}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setDeliveries((rows) => [...rows, { quantity: "", label: "" }])}>
            <Plus className="h-3.5 w-3.5" /> Adicionar entrega
          </Button>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Metas de resultado</p>
            {hasNumbers && (
              <div className="flex gap-1.5">
                <button type="button" className={pill(level === "realistic")} onClick={() => chooseLevel("realistic")}>Realista</button>
                <button type="button" className={pill(level === "challenge")} onClick={() => chooseLevel("challenge")}>Desafio</button>
              </div>
            )}
          </div>
          {snapshots.isLoading || media.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando os números...</p>
          ) : !hasNumbers ? (
            <p className="text-sm text-muted-foreground">Este cliente ainda não tem métricas no Fluxo. Dá para salvar o plano sem metas de resultado.</p>
          ) : (
            <>
              <div className="space-y-2">
                {rows.map((key, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem_6.5rem] items-end gap-x-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className={cn("text-[11px] font-medium", i === 0 ? "text-violet-400" : "text-muted-foreground")}>{i === 0 ? "Meta principal" : `Apoio ${i}`}</p>
                      {i === 0 ? (
                        <p className="text-sm">{metricLabel(key, cut)}</p>
                      ) : (
                        <select aria-label={`Meta de apoio ${i}`} value={key} onChange={(e) => setChosen((c) => c.map((v, x) => (x === i - 1 ? (e.target.value as MetricKey) : v)))}
                          className="h-8 w-full rounded-lg border border-border/50 bg-background px-2 text-sm">
                          {METRICS.filter((m) => m.key !== "posts_fortes" && (m.key === key || !support.includes(m.key))).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                        </select>
                      )}
                    </div>
                    <p className="pb-1.5 text-right text-sm tabular-nums text-muted-foreground">{current.numbers[key] === undefined ? "—" : int(current.numbers[key]!)}</p>
                    <Input inputMode="numeric" aria-label={`Meta de ${metricLabel(key, cut)}`} className="h-8 text-right tabular-nums"
                      value={withDots(typed[key] ?? String(suggested[key] ?? ""))} onChange={(e) => setTyped((t) => ({ ...t, [key]: e.target.value.replace(/\D/g, "") }))} />
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Realista sobe cerca de 20% sobre a referência; Desafio, até 50%. A referência são {current.beforeMonth ? "os 30 dias antes do mês" : "os últimos 30 dias"}{current.days > 0 && current.days < 25 ? ` (há dados de só ${current.days})` : ""}. Toque em "Atualizar dados" nos Resultados se estiverem antigos.
              </p>
            </>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="plan-client">Número que o cliente informa <span className="font-normal text-muted-foreground">(o Instagram não mostra)</span></Label>
          <Input id="plan-client" value={kpiClient} onChange={(e) => setKpiClient(e.target.value)} placeholder="Ex.: perguntas no direct ou agendamentos sobre facetas" />
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} disabled={save.isPending} className="gap-1.5">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar plano
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
