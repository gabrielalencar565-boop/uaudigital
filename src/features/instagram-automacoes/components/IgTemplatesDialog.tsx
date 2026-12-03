import { useMemo, useState } from "react";
import { Check, Gift, Link2, Plus, Search, ShoppingBag, UserCheck, type LucideIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { IG_TEMPLATES, type IgTemplate, type IgTemplatePatch } from "../lib/templates";

export interface IgClientOption { id: string; name: string; logo_url: string | null; username: string | null }

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

const OBJECTIVES = ["Aumente seus seguidores", "Engaje seu público", "Direcionar tráfego"];

const TEMPLATE_STYLE: Record<string, { icon: LucideIcon; tile: string }> = {
  "link-por-dm": { icon: Link2, tile: "bg-sky-500/15 text-sky-500" },
  "mais-seguidores": { icon: UserCheck, tile: "bg-emerald-500/15 text-emerald-500" },
  "material-gratuito": { icon: Gift, tile: "bg-amber-500/15 text-amber-500" },
  "link-produto": { icon: ShoppingBag, tile: "bg-violet-500/15 text-violet-500" },
};

function ClientAvatar({ c, className }: { c: IgClientOption; className?: string }) {
  return (
    <Avatar className={cn("shrink-0", className)}>
      <AvatarImage src={c.logo_url ?? undefined} alt={c.name} className="object-cover" />
      <AvatarFallback className="bg-primary/15 text-[10px] font-semibold text-primary">{initials(c.name)}</AvatarFallback>
    </Avatar>
  );
}

export function IgTemplatesDialog({ open, onOpenChange, clients, busy, onPick }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  clients: IgClientOption[];
  busy: boolean;
  onPick: (clientId: string, preset?: IgTemplatePatch) => void;
}) {
  const [clientId, setClientId] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  const [query, setQuery] = useState("");
  const [objective, setObjective] = useState<string | null>(null);
  const selectedId = clientId || (clients.length === 1 ? clients[0].id : "");
  const selected = clients.find((c) => c.id === selectedId) ?? null;

  const visibleClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    return q ? clients.filter((c) => `${c.name} ${c.username ?? ""}`.toLowerCase().includes(q)) : clients;
  }, [clients, clientQuery]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return IG_TEMPLATES.filter((t) =>
      (!objective || t.tags.includes(objective)) &&
      (!q || `${t.title} ${t.description}`.toLowerCase().includes(q)));
  }, [query, objective]);

  const pick = (t?: IgTemplate) => { if (selected) onPick(selected.id, t?.patch); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl gap-0 overflow-hidden p-0">
        <div className="grid h-[min(640px,88vh)] grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[230px_minmax(0,1fr)] md:grid-rows-1">
          <aside className="flex max-h-56 min-h-0 flex-col border-b bg-muted/40 p-3 md:max-h-none md:border-b-0 md:border-r">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Clientes</p>
            <div className="relative mb-2">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input className="h-8 pl-8 text-xs" placeholder="Buscar cliente" value={clientQuery} onChange={(e) => setClientQuery(e.target.value)} />
            </div>
            <div className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1">
              {visibleClients.length === 0 && <p className="p-2 text-xs text-muted-foreground">Nenhum cliente encontrado.</p>}
              {visibleClients.map((c) => {
                const on = c.id === selectedId;
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => setClientId(c.id)}
                    className={cn("flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition",
                      on ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-muted")}>
                    <ClientAvatar c={c} className="h-8 w-8" />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[13px]", on ? "font-semibold text-primary" : "font-medium")}>{c.name}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">{c.username ? `@${c.username}` : "Instagram conectado"}</span>
                    </span>
                    {on && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
              <div className="min-w-0">
                <DialogTitle className="truncate">{selected ? `Modelos para ${selected.name}` : "Modelos"}</DialogTitle>
                <DialogDescription className="text-xs">
                  {selected ? (selected.username ? `@${selected.username}` : "Instagram conectado") : "Escolha um cliente na lista para liberar os modelos."}
                </DialogDescription>
              </div>
              <Button variant="outline" size="sm" className="gap-1.5" disabled={!selected || busy} onClick={() => pick()}>
                <Plus className="h-4 w-4" /> Começar do zero
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant={objective === null ? "default" : "outline"} className="h-7 rounded-full px-3 text-xs" onClick={() => setObjective(null)}>Todos</Button>
              {OBJECTIVES.map((o) => (
                <Button key={o} size="sm" variant={objective === o ? "default" : "outline"} className="h-7 rounded-full px-3 text-xs" onClick={() => setObjective(o)}>{o}</Button>
              ))}
              <div className="relative ml-auto min-w-[140px] flex-1 sm:max-w-[200px]">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input className="h-7 pl-8 text-xs" placeholder="Buscar modelo" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>

            {list.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nenhum modelo encontrado.</p>
            ) : (
              <div className="space-y-2">
                {list.map((t) => {
                  const st = TEMPLATE_STYLE[t.key] ?? TEMPLATE_STYLE["link-por-dm"];
                  const Icon = st.icon;
                  return (
                    <button key={t.key} type="button" disabled={!selected || busy} onClick={() => pick(t)}
                      className="flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-50">
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", st.tile)}><Icon className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{t.title}</span>
                        <span className="block text-xs text-muted-foreground">{t.description}</span>
                      </span>
                      {t.popular && <Badge className="shrink-0 bg-orange-600 text-[10px] text-white hover:bg-orange-600">POPULAR</Badge>}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
