import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Instagram, Link2, MessageCircle, Plus, Reply, Send, UserCheck, type LucideIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useClients } from "@/features/data/queries";
import { useInstagramConnections } from "@/features/calendario/hooks/use-instagram";
import { useCreateIgAutomation, useIgAutomations, useIgStats, useUpdateIgAutomation } from "./hooks/use-ig-automations";
import { IgAutomationEditor } from "./components/IgAutomationEditor";
import { IgTemplatesDialog } from "./components/IgTemplatesDialog";

export function InstagramAutomacoesPanel() {
  const [params, setParams] = useSearchParams();
  const editId = params.get("edit");
  const autos = useIgAutomations();
  const clients = useClients().data ?? [];
  const conns = useInstagramConnections().data ?? [];
  const create = useCreateIgAutomation();
  const update = useUpdateIgAutomation();
  const [pickerOpen, setPickerOpen] = useState(false);

  const clientInfo = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const stats = useIgStats().data ?? {};
  const connectedClients = useMemo(
    () => clients.flatMap((c) => {
      const conn = conns.find((x) => x.client_id === c.id && x.status === "active");
      return conn ? [{ id: c.id, name: c.name, logo_url: c.logo_url ?? null, username: conn.instagram_username }] : [];
    }),
    [clients, conns],
  );

  const setEdit = (id: string | null) =>
    setParams((p) => { const n = new URLSearchParams(p); if (id) n.set("edit", id); else n.delete("edit"); return n; }, { replace: true });

  if (editId) return <IgAutomationEditor key={editId} id={editId} onBack={() => setEdit(null)} />;

  const list = autos.data ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><Instagram className="h-5 w-5" /> UauChat</h1>
          <p className="text-xs text-muted-foreground">Automações do Instagram: palavra-chave no comentário → resposta pública + mensagem no direct com botão. Libera o link só pra quem segue.</p>
        </div>
        <Button size="sm" className="gap-1.5" disabled={connectedClients.length === 0} onClick={() => setPickerOpen(true)}>
          <Plus className="h-4 w-4" /> Nova automação
        </Button>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-600 dark:text-amber-400">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Modo montagem: você já pode criar e ajustar as automações, mas o envio real (ler comentários e mandar mensagens) ainda não está ligado.
          Ele depende de reconectar o Instagram do cliente com as permissões de comentários e mensagens.
        </p>
      </div>

      <IgTemplatesDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        clients={connectedClients}
        busy={create.isPending}
        onPick={(clientId, preset) => create.mutate({ clientId, preset }, { onSuccess: (a) => { setPickerOpen(false); setEdit(a.id); } })}
      />

      {autos.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-44 w-full rounded-xl" />)}</div>
      ) : autos.isError ? (
        <p className="text-sm text-destructive">Não foi possível carregar as automações.</p>
      ) : list.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Nenhuma automação ainda. {connectedClients.length === 0
            ? "Conecte o Instagram de um cliente para começar."
            : "Toque em “Nova automação” e escolha o cliente."}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((a) => {
            const c = clientInfo.get(a.client_id);
            const st = stats[a.id] ?? { executions: 0, links: 0, today: 0 };
            const hasReply = a.public_replies.some((r) => r.trim());
            const steps: { icon: LucideIcon; tone: string; label: string }[] = [
              { icon: MessageCircle, tone: "bg-sky-500/15 text-sky-500", label: "Comentário" },
              ...(hasReply ? [{ icon: Reply, tone: "bg-violet-500/15 text-violet-500", label: "Resposta pública" }] : []),
              { icon: Send, tone: "bg-pink-500/15 text-pink-500", label: "Direct" },
              ...(a.require_follow ? [{ icon: UserCheck, tone: "bg-amber-500/15 text-amber-500", label: "Checa se segue" }] : []),
              { icon: Link2, tone: "bg-emerald-500/15 text-emerald-500", label: "Link" },
            ];
            return (
              <div key={a.id} role="button" tabIndex={0} onClick={() => setEdit(a.id)} onKeyDown={(e) => { if (e.key === "Enter") setEdit(a.id); }}
                className={cn("cursor-pointer rounded-xl border bg-card p-3.5 transition hover:border-primary/60", !a.active && "opacity-80")}>
                <div className="flex items-center gap-2.5">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarImage src={c?.logo_url ?? undefined} alt={c?.name ?? ""} className="object-cover" />
                    <AvatarFallback className="bg-primary/15 text-[11px] font-semibold text-primary">{initials(c?.name ?? "?")}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{a.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{c?.name ?? "Cliente"} · {a.media_id !== null ? (a.media_label || "post específico") : "qualquer post"}</p>
                  </div>
                  <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <Switch
                      checked={a.active}
                      aria-label={a.active ? "Pausar automação" : "Ativar automação"}
                      onCheckedChange={(v) => {
                        if (v && (a.keywords.length === 0 || !a.dm_text.trim() || !a.final_link.trim())) {
                          toast.error("Complete palavras-chave, mensagem do direct e link antes de ativar.");
                          return;
                        }
                        update.mutate({ id: a.id, patch: { active: v } });
                      }}
                    />
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  {steps.map((s, i) => (
                    <span key={s.label} className="flex items-center gap-1.5">
                      {i > 0 && <span className="text-xs text-muted-foreground">→</span>}
                      <span title={s.label} className={cn("flex h-7 w-7 items-center justify-center rounded-lg", s.tone)}><s.icon className="h-4 w-4" /></span>
                    </span>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  {a.keywords.length === 0 ? <span className="text-[11px] italic text-muted-foreground">Sem palavra-chave ainda</span> : a.keywords.slice(0, 4).map((k) => (
                    <Badge key={k} variant="secondary" className="text-[10px]">{k}</Badge>
                  ))}
                  {a.keywords.length > 4 && <span className="text-[11px] text-muted-foreground">+{a.keywords.length - 4}</span>}
                </div>

                <div className="mt-3 flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                  <span>{a.active ? `${st.executions} execuções · hoje ${st.today}` : "Pausada"}</span>
                  <span>{st.executions ? `${Math.round((st.links / st.executions) * 100)}% receberam o link` : "sem execuções ainda"}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

