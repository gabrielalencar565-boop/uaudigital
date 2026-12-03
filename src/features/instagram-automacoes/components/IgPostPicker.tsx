import { useState } from "react";
import { Check, Film, Image as ImageIcon, Images, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useIgRecentPosts, type IgPost } from "../hooks/use-ig-automations";

const TYPE_LABEL: Record<string, string> = { REEL: "Reel", VIDEO: "Vídeo", IMAGE: "Foto", CAROUSEL_ALBUM: "Carrossel" };
const TypeIcon = ({ type }: { type: string }) =>
  type === "REEL" || type === "VIDEO" ? <Film className="h-3 w-3" /> : type === "CAROUSEL_ALBUM" ? <Images className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />;

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "");
const labelFor = (p: IgPost) => `${TYPE_LABEL[p.type] ?? "Post"} de ${fmtDate(p.timestamp)}${p.caption ? ` · ${p.caption.replace(/\s+/g, " ").slice(0, 40)}` : ""}`;

export function IgPostPicker({ clientId, mediaId, mediaLabel, onChange }: {
  clientId: string;
  mediaId: string;
  mediaLabel: string;
  onChange: (id: string, label: string) => void;
}) {
  const posts = useIgRecentPosts(clientId, true);
  const [manual, setManual] = useState(false);

  if (posts.isLoading) {
    return <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-square w-full rounded-lg" />)}</div>;
  }

  if (posts.isError || manual) {
    return (
      <div className="mt-2 space-y-2">
        {posts.isError && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-amber-600 dark:text-amber-400">
            <span className="min-w-0 flex-1">Não consegui carregar os posts agora: {(posts.error as Error)?.message ?? "erro desconhecido"}.</span>
            <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5" onClick={() => { setManual(false); posts.refetch(); }}><RefreshCw className="h-3 w-3" /> Tentar de novo</Button>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="ID do post" value={mediaId} onChange={(e) => onChange(e.target.value, mediaLabel)} />
          <Input placeholder="Apelido do post (ex.: Reels do lançamento)" value={mediaLabel} onChange={(e) => onChange(mediaId, e.target.value)} />
        </div>
        {!posts.isError && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setManual(false)}>Escolher da lista de posts</button>}
      </div>
    );
  }

  const list = posts.data ?? [];
  return (
    <div className="mt-2 space-y-2">
      {list.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum post encontrado nesta conta.</p>
      ) : (
        <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
          {list.map((p) => {
            const on = p.id === mediaId;
            return (
              <button key={p.id} type="button" aria-pressed={on} title={p.caption || "Sem legenda"} onClick={() => onChange(p.id, labelFor(p))}
                className={cn("group relative aspect-square overflow-hidden rounded-lg border bg-muted text-left transition", on ? "ring-2 ring-primary" : "hover:border-primary/60")}>
                {p.thumb ? <img src={p.thumb} alt={p.caption || "Post"} loading="lazy" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-muted-foreground"><TypeIcon type={p.type} /></span>}
                <span className="absolute left-1 top-1 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white"><TypeIcon type={p.type} />{TYPE_LABEL[p.type] ?? "Post"}</span>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-[10px] text-white">{fmtDate(p.timestamp)}</span>
                {on && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-3 w-3" /></span>}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{mediaId ? `Selecionado: ${mediaLabel || mediaId}` : "Toque no post que vai disparar a automação."}</span>
        <button type="button" className="underline" onClick={() => setManual(true)}>Informar o ID manualmente</button>
      </div>
    </div>
  );
}
