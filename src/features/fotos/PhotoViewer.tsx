import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, Heart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadPhoto, usePhotoPreview, type Gallery, type GalleryPhoto } from "./use-photo-galleries";

/** A foto aberta em tamanho grande, para a equipe conferir e baixar uma de cada vez. */
export function PhotoViewer({ gallery, photos, openId, onOpen }: { gallery: Gallery; photos: GalleryPhoto[]; openId: string | null; onOpen: (id: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const index = photos.findIndex((p) => p.id === openId);
  const photo = photos[index];
  const preview = usePhotoPreview(photo?.preview_path);
  const go = (step: number) => onOpen(photos[(index + step + photos.length) % photos.length]!.id);

  const download = async () => {
    setBusy(true);
    try {
      const { reduced } = await downloadPhoto(gallery, photo!);
      if (reduced) toast.warning("Essa foto foi enviada do computador e saiu em tamanho reduzido. O original está no seu computador.");
    } catch (err) {
      console.error(err);
      toast.error("Não consegui baixar a foto. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!photo} onOpenChange={(v) => !v && onOpen(null)}>
      {photo && (
        <DialogContent className="max-w-3xl gap-3 p-3" onKeyDown={(e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}>
          <div className="min-w-0 pr-8">
            <DialogTitle className="truncate text-sm">{photo.file_name}</DialogTitle>
            <DialogDescription className="flex items-center gap-1 text-xs">
              {index + 1} de {photos.length}
              {photo.selected && <><Heart className="ml-1 h-3 w-3 fill-current text-primary" /> escolhida pelo cliente</>}
            </DialogDescription>
          </div>
          <div className="relative flex h-[68vh] min-w-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
            {preview.isError ? (
              <p className="text-sm text-muted-foreground">Não consegui abrir a foto.</p>
            ) : (
              // a miniatura segura o lugar enquanto a foto grande carrega
              <img key={photo.id} src={preview.data ?? photo.thumbUrl} alt={photo.file_name} className="h-full w-full object-contain" />
            )}
            {photos.length > 1 && (
              <>
                <button type="button" aria-label="Foto anterior" onClick={() => go(-1)} className="absolute left-2 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white"><ChevronLeft className="h-5 w-5" /></button>
                <button type="button" aria-label="Próxima foto" onClick={() => go(1)} className="absolute right-2 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white"><ChevronRight className="h-5 w-5" /></button>
              </>
            )}
          </div>
          <Button className="w-full sm:w-auto sm:justify-self-end" onClick={download} disabled={busy}>
            <Download className="mr-2 h-4 w-4" /> {busy ? "Baixando…" : "Baixar foto"}
          </Button>
        </DialogContent>
      )}
    </Dialog>
  );
}
