import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, Heart, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type Photo = { id: string; url: string; thumb: string; selected: boolean };
type GalleryData = {
  agencyName: string;
  clientName: string;
  title: string;
  packageLimit: number | null;
  submittedAt: string | null;
  photos: Photo[];
};

const call = (body: Record<string, unknown>) => supabase.functions.invoke("public-photo-gallery", { body });
const noSave = { draggable: false, onContextMenu: (e: React.MouseEvent) => e.preventDefault() };

export default function GaleriaPublic() {
  const { token = "" } = useParams();
  const [data, setData] = useState<GalleryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const touchX = useRef<number | null>(null);
  const storageKey = `galeria:${token}`;

  useEffect(() => {
    let alive = true;
    call({ action: "load", token }).then(({ data: res, error }) => {
      if (!alive) return;
      if (error || !res) { setFailed(true); return; }
      const gallery = res as GalleryData;
      let saved: string[] = [];
      try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]"); } catch { /* sem rascunho */ }
      const known = new Set(gallery.photos.map((p) => p.id));
      const fromServer = gallery.photos.filter((p) => p.selected).map((p) => p.id);
      setPicked(new Set((!gallery.submittedAt && saved.length ? saved : fromServer).filter((id) => known.has(id))));
      setData(gallery);
    });
    return () => { alive = false; };
  }, [token, storageKey]);

  const locked = !!data?.submittedAt;
  const total = data?.photos.length ?? 0;

  const toggle = useCallback((id: string) => {
    if (locked) return;
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      // o rascunho fica no aparelho: fechar a página não perde a escolha
      try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* aparelho sem espaço */ }
      return next;
    });
  }, [locked, storageKey]);

  const step = useCallback((delta: number) => setOpen((i) => (i === null || !total ? i : (i + delta + total) % total)), [total]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  const send = async () => {
    setSending(true);
    setSendError("");
    const { error } = await call({ action: "submit", token, selected: [...picked], note });
    setSending(false);
    if (error) { setSendError("Não foi possível enviar. Confira a internet e tente de novo."); return; }
    localStorage.removeItem(storageKey);
    setReviewing(false);
    setData((d) => (d ? { ...d, submittedAt: new Date().toISOString() } : d));
    window.scrollTo({ top: 0 });
  };

  if (failed) return <p className="p-10 text-center text-sm text-muted-foreground">Essa galeria não foi encontrada. Peça um novo link a quem enviou.</p>;
  if (!data) return <p className="p-10 text-center text-sm text-muted-foreground">Carregando suas fotos…</p>;

  const limit = data.packageLimit;
  const count = picked.size;
  const counter = !limit ? `${count} escolhidas` : count > limit ? `${count} escolhidas (pacote de ${limit})` : `${count} de ${limit} do pacote`;
  const hint = !limit ? "" : count > limit ? `${count - limit} foto(s) extra` : count === limit ? "Pacote completo" : `Faltam ${limit - count}`;
  const current = open === null ? null : data.photos[open];
  const visible = locked ? data.photos.filter((p) => picked.has(p.id)) : data.photos;

  return (
    <div className="min-h-svh bg-background pb-32 text-foreground">
      <header className="mx-auto max-w-5xl px-4 pb-3 pt-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-sidebar">{data.agencyName}</p>
        <h1 className="text-2xl font-bold">Olá, {data.clientName}!</h1>
        <p className="text-sm text-muted-foreground">
          {locked
            ? `Sua seleção foi enviada. Estas são as ${visible.length} fotos escolhidas.`
            : `${data.title ? `${data.title}. ` : ""}Toque na foto para ampliar e no coração para escolher.`}
        </p>
      </header>

      <main className="mx-auto grid max-w-5xl grid-cols-3 gap-1 px-2 sm:grid-cols-4 lg:grid-cols-5">
        {visible.map((p) => {
          const index = data.photos.indexOf(p);
          const on = picked.has(p.id);
          return (
            <div key={p.id} className={cn("relative aspect-[3/4] overflow-hidden rounded-lg bg-muted", on && "ring-2 ring-inset ring-sidebar")}>
              <button type="button" onClick={() => setOpen(index)} className="block h-full w-full" aria-label={`Ampliar foto ${index + 1}`}>
                <img src={p.thumb} alt="" loading="lazy" className="h-full w-full select-none object-cover" {...noSave} />
              </button>
              <button type="button" onClick={() => toggle(p.id)} disabled={locked} aria-pressed={on} aria-label={`Escolher foto ${index + 1}`}
                className={cn("absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full", on ? "bg-sidebar text-sidebar-foreground" : "bg-black/45 text-white")}>
                <Heart className={cn("h-4 w-4", on && "fill-current")} />
              </button>
            </div>
          );
        })}
      </main>

      {!locked && (
        <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pt-3 backdrop-blur">
          <div className="mx-auto max-w-5xl space-y-2">
            <div className="flex items-center justify-between text-sm font-medium"><span>{counter}</span><span className="text-xs text-muted-foreground">{hint}</span></div>
            {limit && <div className="h-1 rounded-full bg-muted"><div className="h-full rounded-full bg-sidebar transition-all" style={{ width: `${Math.min((count / limit) * 100, 100)}%` }} /></div>}
            <button type="button" disabled={!count} onClick={() => setReviewing(true)} className="w-full rounded-full bg-sidebar py-3 text-sm font-semibold text-sidebar-foreground disabled:opacity-40">Revisar e enviar</button>
          </div>
        </footer>
      )}

      {current && (
        <div className="fixed inset-0 z-20 flex flex-col bg-black text-white">
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span>Foto {open! + 1} de {total}</span>
            <span className="text-white/60">{counter}</span>
            <button type="button" onClick={() => setOpen(null)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><X className="h-4 w-4" /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center"
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
            }}>
            <img src={current.url} alt={`Foto ${open! + 1}`} className="max-h-full max-w-full select-none object-contain" {...noSave} />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] pt-3">
            <button type="button" onClick={() => step(-1)} aria-label="Foto anterior" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><ChevronLeft className="h-5 w-5" /></button>
            {!locked && (
              <button type="button" onClick={() => toggle(current.id)} aria-pressed={picked.has(current.id)}
                className={cn("flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold", picked.has(current.id) ? "bg-sidebar text-sidebar-foreground" : "bg-white text-black")}>
                <Heart className={cn("h-4 w-4", picked.has(current.id) && "fill-current")} /> {picked.has(current.id) ? "Escolhida" : "Escolher"}
              </button>
            )}
            <button type="button" onClick={() => step(1)} aria-label="Próxima foto" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><ChevronRight className="h-5 w-5" /></button>
          </div>
        </div>
      )}

      {reviewing && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 sm:items-center">
          <div className="max-h-[90svh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-background p-5 sm:rounded-3xl">
            <h2 className="text-lg font-bold">Enviar {count} fotos?</h2>
            <p className="text-sm text-muted-foreground">{hint ? `${counter}. ${hint}. ` : ""}Depois de enviar, a escolha fica fechada.</p>
            <div className="grid grid-cols-5 gap-1">
              {data.photos.filter((p) => picked.has(p.id)).map((p) => (
                <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-label="Tirar da seleção" className="relative aspect-square overflow-hidden rounded-md">
                  <img src={p.thumb} alt="" className="h-full w-full object-cover" {...noSave} />
                  <X className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-black/60 p-0.5 text-white" />
                </button>
              ))}
            </div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} placeholder="Quer deixar um recado? (opcional)"
              className="w-full rounded-xl border border-input bg-background p-3 text-sm" />
            {sendError && <p className="text-sm text-destructive">{sendError}</p>}
            <button type="button" onClick={send} disabled={sending || !count} className="flex w-full items-center justify-center gap-2 rounded-full bg-sidebar py-3 text-sm font-semibold text-sidebar-foreground disabled:opacity-50">
              <Check className="h-4 w-4" /> {sending ? "Enviando…" : "Confirmar envio"}
            </button>
            <button type="button" onClick={() => setReviewing(false)} className="w-full py-2 text-sm text-muted-foreground">Voltar para as fotos</button>
          </div>
        </div>
      )}
    </div>
  );
}
