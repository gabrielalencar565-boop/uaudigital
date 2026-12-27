import { useState } from "react";
import { Camera, Crop } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { usePainelPhoto } from "../hooks/use-painel-photo";
import { AvatarCropDialog } from "./AvatarCropDialog";
import { PainelPhotoSection } from "./PainelPhotoSection";

/** Admin em "Ver como": os mesmos dois ajustes do "Editar perfil" (redonda e painel), na foto de outra pessoa. */
export function OtherPhotoDialog({ photo, name, onClose }: { photo: ReturnType<typeof usePainelPhoto>; name: string; onClose: () => void }) {
  // sem arquivo: está só reajustando a redonda atual
  const [crop, setCrop] = useState<{ file?: File; src: string } | null>(null);
  const close = () => {
    photo.discard();
    onClose();
  };
  const closeCrop = () => {
    if (crop?.file) URL.revokeObjectURL(crop.src);
    setCrop(null);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Foto de {name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          <Label>Foto redonda (fundo claro)</Label>
          <div className="flex flex-wrap items-center gap-3">
            <span className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-muted ring-2 ring-[var(--brand-color-hex,#6236c4)] ring-offset-2 ring-offset-background">
              {photo.avatar && <img src={photo.avatar} alt="" className="h-full w-full object-cover" />}
            </span>
            <Button type="button" variant="outline" size="sm" className="relative gap-1.5" disabled={photo.cutting} asChild>
              <label className="cursor-pointer">
                <Camera className="h-3.5 w-3.5" aria-hidden /> Trocar foto
                <input type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" disabled={photo.cutting} onChange={(e) => { const file = e.target.files?.[0]; if (file) setCrop({ file, src: URL.createObjectURL(file) }); e.target.value = ""; }} />
              </label>
            </Button>
            {photo.avatar && (
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setCrop({ src: photo.avatar! })}>
                <Crop className="h-3.5 w-3.5" aria-hidden /> Ajustar redonda
              </Button>
            )}
          </div>
        </div>

        <PainelPhotoSection photo={photo} avatar={photo.avatar} name={name} />

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>Cancelar</Button>
          <Button type="button" disabled={!photo.dirty || photo.saving || photo.cutting} onClick={() => photo.save(onClose)}>
            {photo.saving ? "Salvando…" : "Salvar"}
          </Button>
        </div>

        {crop && (
          <AvatarCropDialog
            open
            title="Foto redonda"
            imageSrc={crop.src}
            onConfirm={async (cropped) => {
              const { file } = crop;
              closeCrop();
              const round = await photo.makeRound(cropped);
              if (file) await photo.pick(file, round);
              else photo.cropRound(round);
            }}
            onCancel={closeCrop}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
