import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, Film } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { toStorageRenderUrl } from "@/lib/storage-image-url";
import { Button } from "@/components/ui/button";
import { useCalendarPublicationById, useTaskAttachmentsMap } from "@/features/calendario/hooks/use-calendar-data";
import { PublicationPreviewPanel } from "@/features/calendario/components/PublicationPreviewPanel";
import { lateLabel } from "@/features/calendario/lib/manual-post";
import { useMyManualPosts, type MyManualPost } from "../hooks/use-my-manual-posts";
import { useViewedUser } from "../view-as";

interface Props {
  onOpenTask: (taskId: string) => void;
}

async function downloadVideo(post: MyManualPost) {
  if (!post.videoUrl) return;
  try {
    const res = await fetch(post.videoUrl);
    if (!res.ok) throw new Error(String(res.status));
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `${post.clientName} - ${post.title ?? "reels"}.mp4`.replace(/[\\/:*?"<>|]/g, "");
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    // sem permissão de leitura cruzada: abre o arquivo e deixa o navegador baixar
    window.open(post.videoUrl, "_blank", "noopener,noreferrer");
  }
}

async function copyCaption(post: MyManualPost) {
  if (!post.caption?.trim()) return;
  try {
    await navigator.clipboard.writeText(post.caption);
    toast.success("Legenda copiada.");
  } catch {
    toast.error("Não consegui copiar a legenda.");
  }
}

/**
 * Lembrete em Minhas tarefas: Reels de postagem manual ("Reels Teste") que vencem hoje ou estão atrasados,
 * uma linha por post, com atalhos para baixar o vídeo, copiar a legenda e marcar como postado.
 */
export function ManualPostsReminder({ onOpenTask }: Props) {
  const qc = useQueryClient();
  const { viewing } = useViewedUser();
  const postsQ = useMyManualPosts();
  const posts = postsQ.data ?? [];
  const [openId, setOpenId] = useState<string | null>(null);
  const open = posts.find((p) => p.id === openId) ?? null;
  const fullQ = useCalendarPublicationById(openId);
  const taskIds = useMemo(() => (open ? [open.taskId] : []), [open]);
  const attachmentsQ = useTaskAttachmentsMap(taskIds);

  if (posts.length === 0) return null;

  return (
    <div className="mx-3 mb-2 space-y-1.5">
      {posts.map((p) => {
        const late = p.daysLate > 0;
        return (
          <div
            key={p.id}
            className={cn(
              "flex flex-wrap items-center justify-end gap-2 rounded-xl border px-2 py-1.5",
              late ? "border-destructive/40 bg-destructive/[0.06]" : "border-pink-500/35 bg-pink-500/[0.06]",
            )}
          >
            <span className="relative h-9 w-7 shrink-0 overflow-hidden rounded-md bg-pink-500/15">
              {p.thumbUrl ? (
                <img src={toStorageRenderUrl(p.thumbUrl)} alt="" className="h-full w-full object-cover" draggable={false} />
              ) : (
                <Film className="absolute inset-0 m-auto h-3.5 w-3.5 text-pink-400" />
              )}
            </span>
            <span className="min-w-[60%] flex-1 truncate text-xs">
              <span className={cn("font-semibold", late ? "text-destructive" : "text-pink-400")}>Postar à mão</span>
              <span className="text-muted-foreground"> · </span>
              <span className="font-semibold">{p.clientName}</span>
              {p.title && <span className="text-muted-foreground"> · {p.title}</span>}
            </span>
            {p.coveringFor && (
              <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-500">cobrindo {p.coveringFor}</span>
            )}
            <span className={cn("shrink-0 text-[11px] font-medium", late ? "text-destructive" : "text-warning")}>
              {late ? lateLabel(p.daysLate) : `Hoje${p.publishTime ? ` · ${p.publishTime.slice(0, 5)}` : ""}`}
            </span>
            {p.videoUrl && (
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Baixar vídeo" aria-label="Baixar vídeo" onClick={() => downloadVideo(p)}>
                <Download className="h-3.5 w-3.5" />
              </Button>
            )}
            {p.caption?.trim() && (
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Copiar legenda" aria-label="Copiar legenda" onClick={() => copyCaption(p)}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button type="button" size="sm" disabled={!!viewing} className="h-7 shrink-0 gap-1 px-2 text-xs" onClick={() => setOpenId(p.id)} title="Abre a publicação para confirmar que já foi postado">
              <Check className="h-3.5 w-3.5" /> Marcar postado
            </Button>
          </div>
        );
      })}

      {open && fullQ.data && (
        <PublicationPreviewPanel
          publication={fullQ.data}
          media={(attachmentsQ.data?.get(open.taskId) ?? []).map((a) => ({ id: a.id, url: a.url, type: a.type }))}
          clientId={open.clientId}
          clientName={open.clientName}
          clientLogoUrl={open.clientLogoUrl}
          onClose={() => {
            setOpenId(null);
            qc.invalidateQueries({ queryKey: ["my_manual_posts"] });
          }}
          onOpenTask={onOpenTask}
        />
      )}
    </div>
  );
}
