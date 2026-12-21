import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import type { InstagramFormat } from "../calendar-types";
import { CENTER, cropAxis, cropWindow, positionFromPointer, type CropPosition, type Framing, type VideoDims } from "../lib/video-crop";

type Props = { file: File; dims: VideoDims; format: InstagramFormat; onConfirm: (framing: Framing) => void; onCancel: () => void };

/** Mostra o vídeo inteiro com a moldura do formato por cima; arrastar a moldura (ou o controle) escolhe a parte que fica. */
export function VideoCropDialog({ file, dims, format, onConfirm, onCancel }: Props) {
  const axis = cropAxis(dims, format.aspect);
  const [position, setPosition] = useState<CropPosition>(CENTER);
  const [broken, setBroken] = useState(false);
  const [whole, setWhole] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const box = cropWindow(dims, format.aspect, position);
  const along = axis === "x" ? position.x : position.y;
  const setAlong = (value: number) => setPosition(axis === "x" ? { x: value, y: 0.5 } : { x: 0.5, y: value });

  const drag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = frame.current?.getBoundingClientRect();
    if (!rect || (event.type === "pointermove" && event.buttons === 0)) return;
    const pointer = axis === "x" ? (event.clientX - rect.left) / rect.width : (event.clientY - rect.top) / rect.height;
    setAlong(positionFromPointer(pointer, axis === "x" ? box.width : box.height));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [axis, box.width, box.height]);

  const dim = "absolute bg-black/60";
  const seek = (e: { currentTarget: HTMLVideoElement }) => { e.currentTarget.currentTime = Math.min(1, (e.currentTarget.duration || 0) / 2); };
  const mode = (active: boolean) => `rounded-md px-3 py-1 text-xs font-medium transition ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      {/* acima da janela da tarefa (z-120), de onde o envio também pode começar */}
      <DialogContent className="z-[200] max-w-xl" overlayClassName="z-[190]">
        <DialogHeader>
          <DialogTitle>Como o vídeo entra no vertical</DialogTitle>
          <DialogDescription>
            {format.label.split(" (")[0]} é vertical (9:16).{" "}
            {whole ? "O vídeo aparece inteiro no meio, com um fundo desfocado em volta. Nada é cortado." : "Arraste a moldura para escolher o que fica no vídeo."}
          </DialogDescription>
        </DialogHeader>

        <div className="mx-auto flex w-fit gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Modo de ajuste">
          <button type="button" className={mode(!whole)} aria-pressed={!whole} onClick={() => setWhole(false)}>Cortar</button>
          <button type="button" className={mode(whole)} aria-pressed={whole} onClick={() => setWhole(true)}>Inteiro</button>
        </div>

        {whole ? (
          <div className="relative mx-auto overflow-hidden rounded-lg bg-black" style={{ height: "min(52vh, 520px)", aspectRatio: "9 / 16" }}>
            {broken ? (
              <div className="absolute inset-0 flex items-center justify-center bg-muted p-4 text-center text-xs text-muted-foreground">
                Este computador não mostra a prévia deste vídeo. O ajuste vale mesmo assim.
              </div>
            ) : (
              <>
                <video src={url} muted playsInline preload="metadata" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl" onLoadedMetadata={seek} />
                <video src={url} muted playsInline preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-contain" onLoadedMetadata={seek} onError={() => setBroken(true)} />
              </>
            )}
          </div>
        ) : (
          <>
            <div
              ref={frame}
              className="relative mx-auto max-h-[52vh] w-full cursor-grab touch-none select-none overflow-hidden rounded-lg bg-black active:cursor-grabbing"
              style={{ aspectRatio: `${dims.width} / ${dims.height}`, maxWidth: `min(100%, calc(52vh * ${dims.width / dims.height}))` }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }}
              onPointerMove={drag}
            >
              {broken ? (
                <div className="absolute inset-0 flex items-center justify-center bg-muted p-4 text-center text-xs text-muted-foreground">
                  Este computador não mostra a prévia deste vídeo. A moldura vale mesmo assim.
                </div>
              ) : (
                <video src={url} muted playsInline preload="metadata" className="pointer-events-none absolute inset-0 h-full w-full object-contain" onLoadedMetadata={seek} onError={() => setBroken(true)} />
              )}
              {axis === "x" ? (
                <>
                  <div className={dim} style={{ left: 0, top: 0, bottom: 0, width: `${box.left * 100}%` }} />
                  <div className={dim} style={{ right: 0, top: 0, bottom: 0, width: `${(1 - box.left - box.width) * 100}%` }} />
                </>
              ) : (
                <>
                  <div className={dim} style={{ left: 0, right: 0, top: 0, height: `${box.top * 100}%` }} />
                  <div className={dim} style={{ left: 0, right: 0, bottom: 0, height: `${(1 - box.top - box.height) * 100}%` }} />
                </>
              )}
              <div className="pointer-events-none absolute border-2 border-white" style={{ left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }} />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">{axis === "x" ? "Posição da moldura, da esquerda para a direita" : "Posição da moldura, de cima para baixo"}</p>
              <Slider aria-label="Posição do corte" min={0} max={100} step={1} value={[Math.round(along * 100)]} onValueChange={([v]) => setAlong(v / 100)} />
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
          <Button onClick={() => onConfirm(whole ? { blur: true } : { position })}>{whole ? "Usar o vídeo inteiro" : "Usar este corte"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
