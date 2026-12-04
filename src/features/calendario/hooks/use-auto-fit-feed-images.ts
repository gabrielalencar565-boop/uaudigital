import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fitImageToFormat } from "@/lib/image-format";
import { readImageSizeFromUrl } from "@/lib/image-size";
import { deleteSameFileRows } from "@/features/gestao/lib/attachment-sync";
import { useUploadPmAttachment } from "@/features/gestao/hooks/use-pm-data";
import { buildCarouselPages } from "../lib/carousel-pages";
import { FEED_ASPECT_CONTENT_TYPES, FEED_FORMAT, type CalendarPublication } from "../calendar-types";
import { useReorderCarouselImages } from "./use-calendar-data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

type MediaItem = { id: string; url: string; type: string | null; name?: string | null; sourceId?: string | null };

// Margem de 1,5%: a mesma que o publicador usa para barrar o post.
const RATIO_TOLERANCE = 0.015;

/**
 * O Instagram não recorta o carrossel: uma página fora do 4:5 sai com faixas pretas nas laterais.
 * Quem sobe pela tela já passa pelo recorte; foto que entrou por outro caminho (importação, script) não passa.
 * Enquanto o painel de um Post/Foto/Carrossel ainda não publicado está aberto, cada foto fora de 4:5 é recortada ao centro em
 * 1080x1350, entra no lugar da antiga (mesma posição, original guardado para "Ajustar") e a antiga é apagada.
 * Cada foto é tentada uma vez por abertura do painel, então uma falha não vira repetição infinita.
 */
export function useAutoFitFeedImages(publication: CalendarPublication | null, media: MediaItem[], paused: boolean) {
  const qc = useQueryClient();
  const upload = useUploadPmAttachment();
  const reorder = useReorderCarouselImages();
  const tried = useRef<Set<string>>(new Set());
  const running = useRef(false);
  const [fitting, setFitting] = useState(false);

  const eligible =
    !!publication &&
    FEED_ASPECT_CONTENT_TYPES.includes(publication.content_type) &&
    publication.instagram_status !== "published" &&
    publication.instagram_status !== "publishing" &&
    !publication.deleted_at;

  // trocar de publicação recomeça a contagem de tentativas
  useEffect(() => {
    tried.current = new Set();
  }, [publication?.id]);

  useEffect(() => {
    if (!publication || !eligible || paused || fitting || running.current) return;
    const isCarousel = publication.content_type === "carrossel";
    // páginas de vídeo (miniatura + vídeo) não entram: o recorte é só de foto
    const groups: { id: string; ids: string[] }[] = isCarousel
      ? buildCarouselPages(media).filter((p) => !p.videoUrl).map((p) => ({ id: p.id, ids: p.ids }))
      : media.filter((m) => m.type?.startsWith("image/")).map((m) => ({ id: m.id, ids: [m.id] }));
    const todo = groups.filter((g) => !tried.current.has(g.id));
    if (todo.length === 0) return;

    running.current = true;
    setFitting(true);
    (async () => {
      let fixed = 0;
      try {
        for (const g of todo) {
          tried.current.add(g.id);
          const item = media.find((m) => m.id === g.id);
          if (!item) continue;
          const size = await readImageSizeFromUrl(item.url);
          if (!size) continue;
          const target = FEED_FORMAT.aspect;
          if (Math.abs(size.w / size.h - target) / target <= RATIO_TOLERANCE) continue;

          const res = await fetch(item.url);
          if (!res.ok) continue;
          const blob = await res.blob();
          const file = new File([blob], item.name || `foto-${Date.now()}.${(blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")}`, { type: blob.type || "image/jpeg" });
          const fitted = await fitImageToFormat(file, FEED_FORMAT);
          const att = await upload.mutateAsync({
            task_id: publication.task_id,
            file: fitted,
            category: "final",
            ...(item.sourceId ? { source_attachment_id: item.sourceId } : { original: file }),
          });

          // a foto nova ocupa o lugar da antiga na ordem do carrossel
          const order = groups.map((x) => (x.id === g.id ? [att.id] : x.ids));
          await reorder.mutateAsync({ groups: order });

          // apaga a antiga; se não puder (só quem enviou ou um admin apaga), desfaz a nova para não duplicar a página
          const { data: removed } = await sb.from("pm_attachments").delete().eq("id", g.id).select("id, task_id, category, drive_file_id, storage_path").maybeSingle();
          if (!removed) {
            await sb.from("pm_attachments").delete().eq("id", att.id);
            toast.error("Uma foto está fora do formato 4:5, mas você não tem permissão para trocá-la. Peça a quem enviou ou a um admin para usar \"Ajustar\".");
            continue;
          }
          await deleteSameFileRows(removed);
          if (removed.drive_file_id) {
            const { error } = await supabase.functions.invoke("drive-delete", { body: { drive_file_id: removed.drive_file_id, attachment_id: g.id } });
            if (error) console.warn("Drive delete error:", error);
          }
          fixed++;
        }
      } catch (err) {
        console.error("auto-fit feed images:", err);
        toast.error("Não consegui ajustar uma das fotos para 4:5. Use \"Ajustar\" nela.");
      } finally {
        if (fixed > 0) {
          qc.invalidateQueries({ queryKey: ["pm_attachments_for_calendar"] });
          qc.invalidateQueries({ queryKey: ["cover_candidates"] });
          toast.success(fixed === 1 ? "Uma foto estava fora do 4:5 e foi recortada para 1080x1350." : `${fixed} fotos estavam fora do 4:5 e foram recortadas para 1080x1350.`);
        }
        running.current = false;
        setFitting(false);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publication?.id, publication?.content_type, publication?.instagram_status, eligible, paused, fitting, media.map((m) => m.id).join(",")]);


  return { fitting };
}
