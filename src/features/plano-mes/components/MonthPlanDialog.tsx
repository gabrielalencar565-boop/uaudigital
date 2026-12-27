import { useState, type ReactNode } from "react";
import { ChevronDown, Loader2, Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useMediaInsights, useMetricSnapshots } from "@/features/resultados/hooks/use-resultados";
import { useSaveMonthPlan } from "../hooks/use-month-plan";
import { MonthPlanHelper } from "./MonthPlanHelper";
import { OBJECTIVE_ICONS } from "./objective-icons";
import { METRICS, OBJECTIVES, SUPPORT_BY_OBJECTIVE, baselineOf, metricLabel, planTitle, suggestTargets, type Level, type MetricKey, type MonthPlan, type ObjectiveType } from "../lib/month-plan";

const int = (n: number) => n.toLocaleString("pt-BR");
const withDots = (digits: string) => (digits ? int(Number(digits)) : "");
const DELIVERY_HINTS = ["Reels sobre o tema", "Carrosséis de antes e depois", "Prova social de cliente"];

const ACTIVE = "border-violet-500/60 bg-violet-500/15 text-violet-600 dark:text-violet-300";

/** Um passo do plano: número, título e, se precisar, um controle à direita. */
function Step({ n, title, hint, action, children }: { n: number; title: ReactNode; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border/60 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">{n}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{title}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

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
  // a principal é fixa; as de apoio começam com as duas sugeridas e a pessoa acrescenta ou tira
  const [picked, setPicked] = useState<MetricKey[] | null>(() =>
    plan?.targets?.posts_fortes ? METRICS.map((m) => m.key).filter((k) => k !== "posts_fortes" && plan.targets[k]) : null,
  );
  const support: MetricKey[] = picked ?? SUPPORT_BY_OBJECTIVE[type];
  const rows: MetricKey[] = ["posts_fortes", ...support];
  const unused = METRICS.map((m) => m.key).filter((k) => !rows.includes(k));
  const [kpiClient, setKpiClient] = useState(plan?.kpi_client ?? "");

  const setRow = (index: number, field: "quantity" | "label", value: string) =>
    setDeliveries((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  const step = (index: number, delta: number) =>
    setRow(index, "quantity", String(Math.max(0, Math.floor(Number(deliveries[index].quantity) || 0) + delta) || ""));

  // linha criada pela pessoa já vem com o cursor nela
  const [focusRow, setFocusRow] = useState<number | null>(null);
  const addRow = () => {
    setFocusRow(deliveries.length);
    setDeliveries((rows) => [...rows, { quantity: "", label: "" }]);
  };
  const total = deliveries.reduce((sum, d) => sum + (d.label.trim() ? Math.max(0, Math.floor(Number(d.quantity)) || 0) : 0), 0);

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
        kpi_support: support.map((key) => metricLabel(key, cut)).join(", ").replace(/, ([^,]*)$/, " e $1") || null,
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
      <DialogContent className="z-[140] flex max-h-[92vh] w-[calc(100%-1rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0" overlayClassName="z-[140]">
        <div className="border-b border-border/60 px-4 py-4 pr-12 sm:px-6">
          <DialogTitle className="text-xl font-bold">{planTitle(month)}</DialogTitle>
          <DialogDescription>{clientName ?? "Defina antes de criar os conteúdos do mês."}</DialogDescription>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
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

          <Step n={1} title={<Label htmlFor="plan-objective" className="font-semibold">Objetivo do mês</Label>} hint="Para onde todos os conteúdos vão">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {OBJECTIVES.map((o) => {
                const Icon = OBJECTIVE_ICONS[o.key];
                return (
                  <button key={o.key} type="button" aria-pressed={type === o.key} onClick={() => setType(o.key)}
                    className={cn("flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-xs font-medium transition", type === o.key ? ACTIVE : "border-border/60 text-muted-foreground hover:border-violet-500/40 hover:text-foreground")}>
                    <Icon className="h-5 w-5" />
                    {o.label}
                  </button>
                );
              })}
            </div>
            <Input id="plan-objective" lang="pt-BR" spellCheck className="h-11 text-base" value={objective} onChange={(e) => setObjective(e.target.value)} placeholder={`Ex.: ${preset.example}`} />
          </Step>

          <Step n={2} title="Entregas do mês" hint="Depende só da equipe"
            action={total > 0 && <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-600 dark:text-violet-300">{total} {total === 1 ? "conteúdo" : "conteúdos"}</span>}>
            <div className="space-y-2">
              {deliveries.map((row, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="flex h-10 shrink-0 items-center rounded-lg border border-input">
                    <button type="button" aria-label="Diminuir quantidade" className="flex h-full w-8 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => step(i, -1)}>
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input inputMode="numeric" aria-label="Quantidade" placeholder="0" value={row.quantity} onChange={(e) => setRow(i, "quantity", e.target.value.replace(/\D/g, ""))}
                      className="h-full w-8 bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus:bg-violet-500/10" />
                    <button type="button" aria-label="Aumentar quantidade" className="flex h-full w-8 items-center justify-center text-muted-foreground hover:text-foreground" onClick={() => step(i, 1)}>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Input aria-label="Entrega" lang="pt-BR" spellCheck autoFocus={i === focusRow} placeholder={DELIVERY_HINTS[i] ?? "Outra entrega"} value={row.label}
                    onChange={(e) => setRow(i, "label", e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addRow(); } }} />
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground" aria-label="Tirar entrega" onClick={() => { setFocusRow(null); setDeliveries((rows) => rows.filter((_, x) => x !== i)); }}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
            <Button variant="outline" size="sm" className="w-full gap-1.5 border-dashed" onClick={addRow}>
              <Plus className="h-3.5 w-3.5" /> Adicionar entrega
            </Button>
          </Step>

          <Step n={3} title="Metas de resultado" hint="O que se espera dos números"
            action={hasNumbers && (
              <div className="flex rounded-full border border-border/60 p-0.5">
                {([["realistic", "Realista"], ["challenge", "Desafio"]] as const).map(([key, name]) => (
                  <button key={key} type="button" aria-pressed={level === key} onClick={() => chooseLevel(key)}
                    className={cn("rounded-full border border-transparent px-3 py-1 text-xs font-medium transition", level === key ? ACTIVE : "text-muted-foreground hover:text-foreground")}>
                    {name}
                  </button>
                ))}
              </div>
            )}>
            {snapshots.isLoading || media.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando os números...</p>
            ) : !hasNumbers ? (
              <p className="text-sm text-muted-foreground">Este cliente ainda não tem métricas no Fluxo. Dá para salvar o plano sem metas de resultado.</p>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_6.5rem] gap-x-3 px-3 text-[11px] text-muted-foreground">
                    <span />
                    <span className="text-right">Antes</span>
                    <span className="text-right">Meta do mês</span>
                  </div>
                  {rows.map((key, i) => {
                    const before = current.numbers[key];
                    const target = typed[key] !== undefined ? Number(typed[key]) : suggested[key];
                    const change = before && target ? Math.round(((target - before) / before) * 100) : null;
                    return (
                      <div key={i} className={cn("grid grid-cols-[minmax(0,1fr)_4.5rem_6.5rem] items-center gap-x-3 rounded-xl border p-3", i === 0 ? "border-violet-500/40 bg-violet-500/5" : "border-border/60")}>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className={cn("text-[11px] font-semibold", i === 0 ? "text-violet-600 dark:text-violet-300" : "text-muted-foreground")}>{i === 0 ? "Meta principal" : `Apoio ${i}`}</p>
                            {i > 0 && (
                              <button type="button" aria-label={`Tirar a meta ${metricLabel(key, cut)}`} className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => setPicked(support.filter((k) => k !== key))}>
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          {i === 0 ? (
                            <p className="text-sm font-medium">{metricLabel(key, cut)}</p>
                          ) : (
                            <div className="relative">
                              <select aria-label={`Meta de apoio ${i}`} value={key} onChange={(e) => setPicked(support.map((k) => (k === key ? (e.target.value as MetricKey) : k)))}
                                className="h-9 w-full appearance-none rounded-lg border border-border/60 bg-background pl-3 pr-9 text-sm">
                                {METRICS.filter((m) => m.key !== "posts_fortes" && (m.key === key || !support.includes(m.key))).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                              </select>
                              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            </div>
                          )}
                        </div>
                        <p className="text-right text-sm tabular-nums text-muted-foreground">{before === undefined ? "—" : int(before)}</p>
                        <div className="space-y-0.5">
                          <Input inputMode="numeric" aria-label={`Meta de ${metricLabel(key, cut)}`} className="h-9 text-right font-semibold tabular-nums"
                            value={withDots(typed[key] ?? String(suggested[key] ?? ""))} onChange={(e) => setTyped((t) => ({ ...t, [key]: e.target.value.replace(/\D/g, "") }))} />
                          {!target ? (
                            <p className="text-right text-[11px] text-muted-foreground">sem número, não salva</p>
                          ) : change !== null && (
                            <p className={cn("text-right text-[11px] tabular-nums", change >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>{change >= 0 ? "+" : ""}{change}%</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {unused.length > 0 && (
                  <Button variant="outline" size="sm" className="w-full gap-1.5 border-dashed" onClick={() => setPicked([...support, unused[0]])}>
                    <Plus className="h-3.5 w-3.5" /> Adicionar meta
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Realista sobe cerca de 20%; Desafio, até 50%. "Antes" são {current.beforeMonth ? "os 30 dias antes do mês" : "os últimos 30 dias"}{current.days > 0 && current.days < 25 ? ` (há dados de só ${current.days})` : ""}. Se estiverem antigos, toque em "Atualizar dados" nos Resultados.
                </p>
              </>
            )}
          </Step>

          <Step n={4} title={<Label htmlFor="plan-client" className="font-semibold">Número que o cliente informa</Label>} hint="O Instagram não mostra">
            <Input id="plan-client" lang="pt-BR" spellCheck value={kpiClient} onChange={(e) => setKpiClient(e.target.value)} placeholder="Ex.: perguntas no direct ou agendamentos sobre facetas" />
          </Step>
        </div>

        <div className="flex justify-end gap-2 border-t border-border/60 px-4 py-3 sm:px-6">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} disabled={save.isPending} className="gap-1.5">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar plano
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
