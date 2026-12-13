import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, Eye, Heart, Send, X } from "lucide-react";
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

/** A foto atual e as vizinhas, com a distância de cada uma até ela. */
function around(viewer: { list: Photo[]; index: number }, span: number) {
  const start = Math.max(0, viewer.index - span);
  return viewer.list.slice(start, viewer.index + span + 1).map((photo, i) => ({ photo, index: start + i, offset: start + i - viewer.index }));
}

/** Fotos da capa, trocando sozinhas. Saem espalhadas pelo ensaio, porque as vizinhas são quase iguais. */
function CoverSlides({ photos }: { photos: Photo[] }) {
  const [tick, setTick] = useState(0);
  const total = Math.min(6, photos.length);
  const slides = Array.from({ length: total }, (_, i) => photos[Math.floor((i * photos.length) / total)]);

  useEffect(() => {
    if (total < 2) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 3500);
    return () => window.clearInterval(timer);
  }, [total]);

  return (
    <>
      {slides.map((photo, i) => (i <= tick + 1 ? (
        <img key={photo.id} src={photo.url} alt="" {...noSave}
          className={cn("absolute inset-0 h-full w-full select-none object-cover object-[50%_25%] transition-opacity duration-1000 motion-reduce:transition-none",
            i === tick % total ? "opacity-100" : "opacity-0")} />
      ) : null))}
    </>
  );
}

const STEPS = [
  { icon: Eye, text: "Toque na foto para ver grande" },
  { icon: Heart, text: "Marque no coração as que você gostou" },
  { icon: Send, text: "Envie a escolha, e a gente edita com carinho" },
];

export default function GaleriaPublic() {
  const { token = "" } = useParams();
  const [data, setData] = useState<GalleryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // a lista é guardada ao ampliar, para as setas seguirem o filtro que estava na tela
  const [viewer, setViewer] = useState<{ list: Photo[]; index: number } | null>(null);
  const [started, setStarted] = useState(false);
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [drag, setDrag] = useState(0);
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

  const step = useCallback((delta: number) => setViewer((v) => (v ? { ...v, index: (v.index + delta + v.list.length) % v.list.length } : v)), []);
  const viewing = viewer !== null;

  useEffect(() => {
    if (!viewing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "Escape") setViewer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewing, step]);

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
  const current = viewer ? viewer.list[viewer.index] : null;
  const visible = locked || onlyPicked ? data.photos.filter((p) => picked.has(p.id)) : data.photos;
  const about = [data.title, `${data.photos.length} fotos`].filter(Boolean).join(" · ");

  if (!locked && !started) {
    // tela em pé (celular, tablet): foto em cima e texto embaixo; tela deitada: foto de um lado e texto do outro
    return (
      <div className="flex min-h-svh flex-col bg-background text-foreground md:landscape:flex-row">
        <div className="relative min-h-[46svh] flex-1 overflow-hidden bg-muted md:landscape:aspect-[2/3] md:landscape:h-svh md:landscape:max-w-[55%] md:landscape:flex-none">
          <CoverSlides photos={data.photos} />
          <div className="absolute inset-x-0 bottom-0 bg-black/50 px-5 py-4 text-white md:landscape:px-8 md:landscape:py-6">
            <p className="text-xs md:landscape:text-sm">{data.agencyName}</p>
            <h1 className="text-3xl font-bold leading-tight md:landscape:text-4xl">{data.clientName}</h1>
            <p className="text-sm">{about}</p>
          </div>
        </div>
        <div className="mx-auto w-full max-w-md px-6 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] pt-5 md:landscape:m-auto md:landscape:max-w-lg md:landscape:px-10">
          <h2 className="text-center text-xl font-bold md:landscape:text-3xl">Hora de escolher as suas favoritas</h2>
          <p className="mt-1.5 text-center text-sm text-muted-foreground md:landscape:text-base">Estas fotos ainda não foram editadas. Marque as que mais gostou.</p>
          <ol className="mt-4 space-y-2.5">
            {STEPS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sidebar/10 text-sidebar"><Icon className="h-4 w-4" /></span>
                {text}
              </li>
            ))}
          </ol>
          {data.packageLimit && <p className="mt-3 text-center text-xs text-muted-foreground">Seu pacote tem {data.packageLimit} fotos.</p>}
          <button type="button" onClick={() => setStarted(true)} className="mt-5 w-full rounded-full bg-sidebar py-3.5 text-sm font-semibold text-sidebar-foreground">
            {count ? "Continuar escolhendo" : "Começar a escolher"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-svh bg-background pb-32 text-foreground">
      <header className="mx-auto max-w-5xl px-3 pb-2.5 pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="truncate text-2xl font-bold">{data.clientName}</h1>
          <span className="shrink-0 text-xs text-muted-foreground">{data.photos.length} fotos</span>
        </div>
        {locked ? (
          <p className="mt-1 text-sm text-muted-foreground">Sua seleção foi enviada. Estas são as {visible.length} fotos escolhidas.</p>
        ) : (
          <div className="mt-2 flex gap-1.5 text-xs font-medium">
            {[{ only: false, text: "Todas" }, { only: true, text: `Minhas escolhas (${count})` }].map((f) => (
              <button key={f.text} type="button" onClick={() => setOnlyPicked(f.only)} aria-pressed={onlyPicked === f.only}
                className={cn("rounded-full border px-3.5 py-1.5", onlyPicked === f.only ? "border-foreground bg-foreground text-background" : "border-border")}>
                {f.text}
              </button>
            ))}
          </div>
        )}
      </header>

      {!visible.length && <p className="px-6 py-10 text-center text-sm text-muted-foreground">Nenhuma foto marcada ainda. Toque no coração das que você gostar.</p>}
      <main className="mx-auto grid max-w-5xl grid-cols-3 gap-0.5 sm:grid-cols-4 lg:grid-cols-6">
        {visible.map((p, index) => {
          const on = picked.has(p.id);
          return (
            <div key={p.id} className="relative aspect-[3/4] overflow-hidden bg-muted">
              <button type="button" onClick={() => setViewer({ list: visible, index })} className="block h-full w-full" aria-label={`Ampliar foto ${index + 1}`}>
                <img src={p.thumb} alt="" loading="lazy" className="h-full w-full select-none object-cover" {...noSave} />
              </button>
              {on && <span className="pointer-events-none absolute inset-0 border-[3px] border-sidebar" />}
              <button type="button" onClick={() => toggle(p.id)} disabled={locked} aria-pressed={on} aria-label={`Escolher foto ${index + 1}`}
                className={cn("absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full", on ? "bg-sidebar text-sidebar-foreground" : "bg-black/45 text-white")}>
                <Heart className={cn("h-4 w-4", on && "fill-current")} />
              </button>
            </div>
          );
        })}
      </main>

      {!locked && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-10 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]">
          <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-3 rounded-full bg-foreground py-1.5 pl-5 pr-1.5 text-background shadow-lg">
            <span className="min-w-0 text-sm font-medium leading-tight">{counter}{hint && <span className="block text-[11px] font-normal opacity-70">{hint}</span>}</span>
            <button type="button" disabled={!count} onClick={() => setReviewing(true)} className="shrink-0 rounded-full bg-sidebar px-5 py-2.5 text-sm font-semibold text-sidebar-foreground disabled:opacity-40">Enviar</button>
          </div>
        </footer>
      )}

      {viewer && current && (
        <div className="fixed inset-0 z-20 flex flex-col overflow-hidden bg-black text-white">
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span>Foto {viewer!.index + 1} de {viewer!.list.length}</span>
            <span className="text-white/60">{counter}</span>
            <button type="button" onClick={() => setViewer(null)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><X className="h-4 w-4" /></button>
          </div>
          <div className="relative min-h-0 flex-1 touch-pan-y touch-pinch-zoom"
            onTouchStart={(e) => {
              // com a foto ampliada pelos dedos, arrastar serve para olhar os detalhes, não para passar
              const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
              touchX.current = e.touches.length === 1 && !zoomed ? e.touches[0].clientX : null;
            }}
            onTouchMove={(e) => {
              if (touchX.current === null) return;
              if (e.touches.length > 1) { touchX.current = null; setDrag(0); return; }
              setDrag(e.touches[0].clientX - touchX.current);
            }}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              setDrag(0);
              if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
            }}
            onTouchCancel={() => { touchX.current = null; setDrag(0); }}>
            {around(viewer, 2).map(({ photo, index, offset }) => (
              <div key={photo.id} aria-hidden={offset !== 0} onClick={() => offset && step(offset)}
                className={cn("absolute inset-y-0 left-1/2 flex w-[76%] max-w-md items-center justify-center motion-reduce:transition-none",
                  !drag && "transition-[transform,opacity] duration-300 ease-out", Math.abs(offset) > 1 && "pointer-events-none")}
                style={{
                  transform: `translateX(calc(${-50 + offset * 93}% + ${drag}px)) scale(${offset ? 0.82 : 1})`,
                  opacity: !offset ? 1 : Math.abs(offset) === 1 ? 0.4 : 0,
                }}>
                <img src={photo.url} alt={offset ? "" : `Foto ${index + 1}`} className="max-h-full max-w-full select-none rounded-xl object-contain" {...noSave} />
              </div>
            ))}
          </div>
          <div className="relative mt-3 h-14 shrink-0">
            {around(viewer, 4).map(({ photo, index, offset }) => (
              <button key={photo.id} type="button" aria-label={`Ir para a foto ${index + 1}`} aria-current={!offset} onClick={() => setViewer({ ...viewer, index })}
                className={cn("absolute left-1/2 top-1 h-12 w-9 overflow-hidden rounded-md transition-transform duration-300 motion-reduce:transition-none", offset ? "opacity-55" : "ring-2 ring-white")}
                style={{ transform: `translateX(calc(-50% + ${offset * 42}px)) scale(${offset ? 1 : 1.15})` }}>
                <img src={photo.thumb} alt="" className="h-full w-full select-none object-cover" {...noSave} />
                {picked.has(photo.id) && <span className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-sidebar ring-1 ring-white" />}
              </button>
            ))}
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
