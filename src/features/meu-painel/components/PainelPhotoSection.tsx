import { useEffect, useRef, type CSSProperties } from "react";
import { Loader2, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ADJUST_FIELDS, DEFAULT_ADJUST, type usePainelPhoto } from "../hooks/use-painel-photo";

// altura da prévia em relação à do bloco de verdade, para o tamanho e a posição baterem
const SCALE = 0.55;

/** Editar perfil: como a foto fica no topo do Meu Painel. */
export function PainelPhotoSection({ photo, avatar, name }: { photo: ReturnType<typeof usePainelPhoto>; avatar: string | null; name: string }) {
  const { adjust, url } = photo;
  const section = useRef<HTMLDivElement>(null);
  // depois do recorte redondo, leva a pessoa para o segundo ajuste
  useEffect(() => {
    if (photo.hasNewPhoto) section.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [photo.hasNewPhoto]);
  const style = {
    height: `calc(100% + ${adjust.size * SCALE}px)`,
    transform: `translate(${adjust.side * SCALE}px, ${adjust.down * SCALE}px)`,
  } as CSSProperties;

  return (
    <div ref={section} className="space-y-2">
      <Label>No Meu Painel (sem fundo)</Label>

      {/* a folga em cima deixa a foto passar do bloco, como no painel */}
      <div className="pt-8">
        <div className="relative h-[140px] rounded-2xl text-white" style={{ background: "linear-gradient(135deg, hsl(var(--brand-glow-1)), hsl(var(--brand-glow-4)))" }}>
          <div className="pointer-events-none absolute inset-0" style={{ clipPath: "inset(-200px 0 0 -200px round 0 0 16px 16px)" }}>
            {url ? (
              <img src={url} alt="" className="absolute bottom-0 right-0 w-auto max-w-none" style={style} />
            ) : (
              avatar && <img src={avatar} alt="" className="absolute right-4 top-1/2 h-16 w-16 -translate-y-1/2 rounded-full border-4 border-white/25 object-cover" />
            )}
          </div>
          <p className="relative max-w-[55%] break-words p-4 text-base font-semibold leading-tight">Boa tarde, {name.split(" ")[0]}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {photo.cutting ? (
          <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Tirando o fundo…
          </span>
        ) : (
          <>
            {!url && avatar && !photo.hasNewPhoto && (
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void photo.cutAvatar()}>
                <Wand2 className="h-3.5 w-3.5" /> Tirar o fundo
              </Button>
            )}
            {url && !photo.hasNewPhoto && (
              <Button type="button" variant="ghost" size="sm" disabled={photo.saving} onClick={photo.remove}>
                Deixar só a redonda
              </Button>
            )}
          </>
        )}
        {photo.warning && <span className="text-xs text-amber-500">{photo.warning}</span>}
      </div>

      {url && (
        <div className="space-y-2">
          {ADJUST_FIELDS.map((f) => (
            <label key={f.key} className="flex items-center gap-3 text-xs font-medium">
              <span className="w-16 shrink-0">{f.label}</span>
              <input type="range" min={f.min} max={f.max} value={adjust[f.key]} onChange={(e) => photo.change({ ...adjust, [f.key]: Number(e.target.value) })} className="min-w-0 flex-1 accent-primary" />
            </label>
          ))}
          <button type="button" onClick={() => photo.change(DEFAULT_ADJUST)} className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
            Voltar ao padrão
          </button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">O fundo é tirado sozinho. As mudanças valem quando você clicar em Salvar.</p>
    </div>
  );
}
