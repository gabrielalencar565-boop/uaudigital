import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ArrowLeft, CircleHelp, ListTree, Network, Trash2, X } from "lucide-react";
import { useConnectInstagram, useInstagramConnections } from "@/features/calendario/hooks/use-instagram";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useClients } from "@/features/data/queries";
import { useDeleteIgAutomation, useIgAutomations, useIgFunnel, useIgLog, useUpdateIgAutomation } from "../hooks/use-ig-automations";
import { LOG_STATUS_LABEL, type IgAutomation } from "../lib/types";
import { IgFlowMap } from "./IgFlowMap";
import { IgPhonePreview } from "./IgPhonePreview";
import { IgPostPicker } from "./IgPostPicker";

type Draft = Pick<IgAutomation,
  "name" | "media_id" | "media_label" | "keywords" | "match_mode" | "public_replies" | "dm_text" | "dm_button_label" |
  "require_follow" | "not_following_text" | "not_following_button_label" | "final_text" | "final_link" | "final_link_label">;

const pick = (a: IgAutomation): Draft => ({
  name: a.name, media_id: a.media_id, media_label: a.media_label, keywords: a.keywords, match_mode: a.match_mode,
  public_replies: a.public_replies, dm_text: a.dm_text, dm_button_label: a.dm_button_label, require_follow: a.require_follow,
  not_following_text: a.not_following_text, not_following_button_label: a.not_following_button_label,
  final_text: a.final_text, final_link: a.final_link, final_link_label: a.final_link_label,
});

export function IgAutomationEditor({ id, onBack }: { id: string; onBack: () => void }) {
  const autos = useIgAutomations();
  const clients = useClients().data ?? [];
  const update = useUpdateIgAutomation();
  const funnel = useIgFunnel(id).data;
  const conns = useInstagramConnections().data ?? [];
  const del = useDeleteIgAutomation();
  const connect = useConnectInstagram();
  const auto = autos.data?.find((a) => a.id === id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [kwInput, setKwInput] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [view, setView] = useState<"form" | "map">("form");
  const [rtab, setRtab] = useState<"insights" | "preview">("preview");

  useEffect(() => { if (auto && !draft) setDraft(pick(auto)); }, [auto, draft]);

  if (autos.isLoading || (auto && !draft)) return <div className="p-6"><Skeleton className="h-64 w-full" /></div>;
  if (!auto || !draft) {
    return <div className="p-6 text-sm text-muted-foreground">Automação não encontrada. <button className="underline" onClick={onBack}>Voltar</button></div>;
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const dirty = JSON.stringify(draft) !== JSON.stringify(pick(auto));
  const clientRow = clients.find((c) => c.id === auto.client_id);
  const clientName = clientRow?.name ?? "Cliente";
  const username = conns.find((c) => c.client_id === auto.client_id)?.instagram_username ?? null;
  const replyOn = draft.public_replies.length > 0;

  const addKeywords = (raw: string) => {
    const parts = raw.split(",").map((x) => x.trim()).filter(Boolean);
    if (parts.length) {
      const next = [...draft.keywords];
      for (const k of parts) if (!next.some((x) => x.toLowerCase() === k.toLowerCase())) next.push(k);
      set("keywords", next);
    }
    setKwInput("");
  };

  const save = (extra?: Partial<IgAutomation>, after?: () => void) => {
    const patch: Partial<IgAutomation> = {
      ...draft,
      ...extra,
      name: draft.name.trim() || "Automação sem nome",
      final_link: draft.final_link.trim(),
      public_replies: draft.public_replies.map((r) => r.trim()).filter(Boolean),
      media_id: draft.media_id?.trim() || null,
    };
    const willBeActive = extra?.active ?? auto.active;
    if (willBeActive && (patch.keywords?.length === 0 || !patch.dm_text?.trim() || !patch.final_link)) {
      toast.error(extra?.active ? "Complete palavra-chave, mensagem do direct e link antes de ativar." : "Automação ativa precisa de palavra-chave, mensagem do direct e link. Pause antes de esvaziar.");
      return;
    }
    update.mutate({ id, patch }, { onSuccess: () => { setDraft(null); if (after) after(); else toast.success(extra?.active === true ? "Automação ativada" : extra?.active === false ? "Automação pausada" : "Salvo"); } });
  };

  // alterações sem salvar são salvas antes de sair para o Instagram, senão se perderiam no redirecionamento
  const goConnect = () => {
    const go = () => connect.mutate({ clientId: auto.client_id, withChat: true }, { onSuccess: (url) => { window.location.href = url; } });
    if (dirty) save(undefined, go);
    else go();
  };

  const liveBadge = auto.active
    ? <span className="shrink-0 rounded bg-red-600 px-2 py-1 text-xs font-bold tracking-wide text-white">LIVE</span>
    : <span className="shrink-0 rounded bg-muted px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground">{auto.runs > 0 ? "PAUSADA" : "RASCUNHO"}</span>;
  const toggle = (
    <div className="flex rounded-md border bg-background p-0.5">
      <Button type="button" size="sm" variant={view === "form" ? "default" : "ghost"} className="h-7 gap-1.5 px-2" onClick={() => setView("form")}><ListTree className="h-3.5 w-3.5" /> Formulário</Button>
      <Button type="button" size="sm" variant={view === "map" ? "default" : "ghost"} className="h-7 gap-1.5 px-2" onClick={() => setView("map")}><Network className="h-3.5 w-3.5" /> Mapa</Button>
    </div>
  );
  const actionButtons = (
    <>
      <Button size="sm" variant="outline" disabled={connect.isPending || update.isPending} title="Reconecta o Instagram deste cliente pedindo a permissão de comentários e mensagens. O que estiver sem salvar é salvo antes."
        onClick={goConnect}>Conectar mensagens</Button>
      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /></Button>
      <Button size="sm" variant="outline" disabled={!dirty || update.isPending} onClick={() => save()}>Salvar</Button>
      <Button size="sm" className={auto.active ? "" : "bg-blue-600 text-white hover:bg-blue-700"} variant={auto.active ? "outline" : "default"} disabled={update.isPending} onClick={() => save({ active: !auto.active })}>{auto.active ? "Pausar" : "Ativar"}</Button>
    </>
  );
  const f = funnel;
  const insights: [string, number][] = [
    ["Comentários com a palavra", f?.comments ?? 0], ["Respostas públicas", f?.replies ?? 0], ["DMs enviadas", f?.dm ?? 0],
    ["Tocaram no botão", f?.clicked ?? 0], ["Seguem o perfil", f?.following ?? 0], ["Ainda não seguem", f?.notFollowing ?? 0], ["Links entregues", f?.links ?? 0],
  ];
  const tabBtn = (k: "insights" | "preview", label: string) => (
    <button key={k} type="button" onClick={() => setRtab(k)}
      className={cn("-mb-px border-b-2 px-1 pb-3 text-sm transition", rtab === k ? "border-blue-600 font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>
  );

  return (
    <div className="mx-auto w-full max-w-[1500px] p-3 md:p-4">
      {view === "map" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={onBack}><ArrowLeft className="h-4 w-4" /> Voltar</Button>
            <Input className="h-9 max-w-xs font-medium" value={draft.name} onChange={(e) => set("name", e.target.value)} aria-label="Nome da automação" />
            <Badge variant="secondary">{clientName}</Badge>
            {liveBadge}
            <div className="ml-auto flex items-center gap-2">{toggle}{actionButtons}</div>
          </div>
          <IgFlowMap automationId={id} data={draft} funnel={funnel} onOpen={(n) => {
            setView("form");
            setTimeout(() => document.getElementById(`ig-sec-${n}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
          }} />
        </div>
      ) : (
        <div className="grid overflow-hidden rounded-xl border bg-card lg:h-[calc(100vh-120px)] lg:grid-cols-[minmax(380px,460px)_minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col border-r">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <button type="button" aria-label="Voltar" onClick={onBack} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"><ArrowLeft className="h-4 w-4" /></button>
              <Input className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 text-base font-semibold shadow-none focus-visible:ring-1" value={draft.name} onChange={(e) => set("name", e.target.value)} aria-label="Nome da automação" />
              {liveBadge}
            </div>
            <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-5 [scrollbar-gutter:stable]">
          <Section n={1} title="Quando alguém faz um comentário">
            <RadioRow checked={draft.media_id !== null} onSelect={() => set("media_id", draft.media_id ?? "")} label="uma publicação ou Reels específico">
              {draft.media_id !== null && (
                <IgPostPicker clientId={auto.client_id} mediaId={draft.media_id} mediaLabel={draft.media_label}
                  onChange={(pid, label) => setDraft((d) => (d ? { ...d, media_id: pid, media_label: label } : d))} />
              )}
            </RadioRow>
            <RadioRow checked={draft.media_id === null} onSelect={() => { set("media_id", null); set("media_label", ""); }} label="qualquer publicação ou Reel" help="A automação roda em qualquer post ou Reel do perfil." />
            <RadioRow checked={false} disabled soon label="próxima publicação ou Reel" help="Roda só na próxima publicação que você fizer." />

            <h2 className="pt-6 text-xl font-semibold leading-tight">E esse comentário possui</h2>
            <RadioRow checked onSelect={() => undefined} label="uma palavra ou expressão específica">
              <div className="flex flex-wrap gap-1.5">
                {draft.keywords.map((k) => (
                  <Badge key={k} variant="secondary" className="gap-1 pr-1">
                    {k}
                    <button type="button" aria-label={`Remover ${k}`} onClick={() => set("keywords", draft.keywords.filter((x) => x !== k))}><X className="h-3 w-3" /></button>
                  </Badge>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Input placeholder="Digite e use vírgula ou Enter para separar" value={kwInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.includes(",")) { addKeywords(v); } else setKwInput(v);
                  }}
                  onBlur={() => addKeywords(kwInput)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeywords(kwInput); } }} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>Use vírgulas para separar as palavras. Por exemplo:</span>
                {["Preço", "Link", "Comprar"].map((ex) => (
                  <button key={ex} type="button" className="rounded-full border border-sky-500/40 px-2.5 py-0.5 text-sky-500 hover:bg-sky-500/10" onClick={() => addKeywords(ex)}>{ex}</button>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Button type="button" size="sm" variant={draft.match_mode === "contains" ? "default" : "outline"} onClick={() => set("match_mode", "contains")}>Contém a palavra</Button>
                <Button type="button" size="sm" variant={draft.match_mode === "exact" ? "default" : "outline"} onClick={() => set("match_mode", "exact")}>Comentário exato</Button>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">Não diferencia maiúsculas nem acentos.</p>
            </RadioRow>
            <RadioRow checked={false} disabled soon label="qualquer palavra" />

            <div className="space-y-2 rounded-xl bg-muted/50 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reply-on" className="text-sm font-normal">interagir com os comentários deles na publicação</Label>
                <Switch id="reply-on" checked={replyOn} onCheckedChange={(v) => set("public_replies", v ? ["Te enviei no direct! 📩", "Enviado! Confere o direct 👀", "Já tá no seu direct, aproveita! ✨"] : [])} />
              </div>
              {replyOn && (
                <>
                  <p className="text-[11px] text-muted-foreground">Uma das respostas é sorteada pra variar.</p>
                  {draft.public_replies.map((r, i) => (
                    <div key={i} className="flex gap-2">
                      <Input value={r} onChange={(e) => set("public_replies", draft.public_replies.map((x, j) => (j === i ? e.target.value : x)))} />
                      <Button type="button" variant="ghost" size="icon" aria-label="Remover resposta" onClick={() => set("public_replies", draft.public_replies.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => set("public_replies", [...draft.public_replies, ""])}>+ Adicionar resposta</Button>
                </>
              )}
            </div>
          </Section>

          <Section n={3} panel title="Eles receberão: mensagem no direct (com botão)">
            <Field label="Texto"><Textarea rows={3} value={draft.dm_text} onChange={(e) => set("dm_text", e.target.value)} /></Field>
            <Field label="Texto do botão"><Input maxLength={20} value={draft.dm_button_label} onChange={(e) => set("dm_button_label", e.target.value)} /></Field>
          </Section>

          <Section n={4} panel title="Só entregar o link pra quem segue">
            <div className="flex items-center gap-2">
              <Switch checked={draft.require_follow} onCheckedChange={(v) => set("require_follow", v)} id="req-follow" />
              <Label htmlFor="req-follow" className="text-sm">Exigir que a pessoa siga o perfil</Label>
            </div>
            {draft.require_follow && (
              <>
                <Field label="Se ainda não segue, responder"><Textarea rows={2} value={draft.not_following_text} onChange={(e) => set("not_following_text", e.target.value)} /></Field>
                <Field label="Texto do botão pra tentar de novo"><Input maxLength={20} value={draft.not_following_button_label} onChange={(e) => set("not_following_button_label", e.target.value)} /></Field>
              </>
            )}
          </Section>

          <Section n={5} panel title="Mensagem final com o link">
            <Field label="Texto"><Textarea rows={2} value={draft.final_text} onChange={(e) => set("final_text", e.target.value)} /></Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Link"><Input placeholder="https://" value={draft.final_link} onChange={(e) => set("final_link", e.target.value)} /></Field>
              <Field label="Texto do botão do link"><Input maxLength={20} value={draft.final_link_label} onChange={(e) => set("final_link_label", e.target.value)} /></Field>
            </div>
          </Section>

          <Historico automationId={id} />
            </div>
          </div>

          <div className="flex min-h-0 flex-col bg-muted/30">
            <div className="flex flex-wrap items-end gap-6 border-b px-6 pt-3">
              {tabBtn("insights", "Insights")}
              {tabBtn("preview", "Visualização")}
              <div className="ml-auto flex items-center gap-2 pb-2">{toggle}{actionButtons}</div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
              {rtab === "preview" ? (
                <IgPhonePreview data={draft} name={clientName} username={username} logoUrl={clientRow?.logo_url ?? null} />
              ) : (
                <div className="grid w-full max-w-xl grid-cols-2 gap-3">
                  {insights.map(([label, v]) => (
                    <div key={label} className="rounded-xl border bg-background p-4">
                      <p className="text-2xl font-semibold tabular-nums">{v}</p>
                      <p className="text-xs text-muted-foreground">{label}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir automação?</AlertDialogTitle>
            <AlertDialogDescription>“{auto.name}” e o histórico dela serão apagados. Não dá pra desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate(id, { onSuccess: onBack })}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Section({ n, title, panel, children }: { n: number; title: string; panel?: boolean; children: React.ReactNode }) {
  return (
    <section id={`ig-sec-${n}`} className="scroll-mt-4 space-y-3">
      <h2 className="text-xl font-semibold leading-tight">{title}</h2>
      {panel ? <div className="space-y-3 rounded-xl bg-muted/50 p-3.5">{children}</div> : children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>;
}

function RadioRow({ checked, onSelect, label, children, disabled, soon, help }: {
  checked: boolean; onSelect?: () => void; label: string; children?: React.ReactNode; disabled?: boolean; soon?: boolean; help?: string;
}) {
  return (
    <div className={cn("rounded-xl bg-muted/50 p-3.5", disabled && "opacity-60")}>
      <button type="button" disabled={disabled} onClick={onSelect} className="flex w-full items-center gap-3 text-left" aria-pressed={checked}>
        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", checked ? "border-blue-600" : "border-muted-foreground/40")}>
          {checked && <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />}
        </span>
        <span className="text-[15px]">{label}</span>{help && <span title={help}><CircleHelp className="h-4 w-4 text-muted-foreground" /></span>}
        {soon && <Badge variant="outline" className="ml-auto text-[10px]">em breve</Badge>}
      </button>
      {checked && children && <div className="mt-3">{children}</div>}
    </div>
  );
}

function Historico({ automationId }: { automationId: string }) {
  const log = useIgLog(automationId);
  const rows = log.data ?? [];
  return (
    <Section n={6} panel title="Histórico">
      {log.isLoading ? <Skeleton className="h-10 w-full" /> : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nada por aqui ainda — as interações aparecem assim que o envio estiver ligado.</p>
      ) : (
        <ul className="divide-y text-xs">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="font-medium">@{r.ig_username ?? r.ig_user_id}</span>
              <Badge variant={r.status === "failed" ? "destructive" : "secondary"} className="text-[10px]">{LOG_STATUS_LABEL[r.status]}</Badge>
              {r.comment_text && <span className="truncate text-muted-foreground">“{r.comment_text}”</span>}
              <span className="ml-auto text-muted-foreground">{new Date(r.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
