import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsFetching, useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileDown, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { audienceBlocks, conclusions, deckNumbers, formatRows, highlights, monthTitle, numbersNote, periodText } from "../lib/deck";
import type { AiReading } from "../lib/ai-reading";
import { saveDeckPdf, urlToDataUrl } from "../lib/deck-pdf";
import { computeSummary, postsWithin, type DateRange, type ReportData } from "../lib/report-metrics";

// Páginas em tamanho fixo (16:9, como o PDF que a agência já entrega): a tela só reduz, o arquivo usa 1:1.
const WIDTH = 1280;
const HEIGHT = 720;
const BRAND = "linear-gradient(90deg, #5b21b6, #8C52FF 25%, #D0679F 60%, #FF914D)";

type Edits = Record<string, string>;

// Os textos editados ficam neste navegador, por cliente e período.
function useEdits(key: string) {
  const [edits, setEdits] = useState<Edits>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}") as Edits;
    } catch {
      return {};
    }
  });
  const [version, setVersion] = useState(0);
  const save = (field: string, text: string) =>
    setEdits((prev) => {
      const next = { ...prev, [field]: text };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // sem espaço ou bloqueado: a edição vale só enquanto a tela estiver aberta
      }
      return next;
    });
  const reset = () => {
    try {
      localStorage.removeItem(key);
    } catch {
      // nada guardado para apagar
    }
    setEdits({});
    setVersion((v) => v + 1);
  };
  return { edits, save, reset, version };
}

function Editable({ value, onSave, className }: { value: string; onSave: (text: string) => void; className?: string }) {
  return (
    <div
      role="textbox"
      aria-multiline="true"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      onBlur={(e) => onSave(e.currentTarget.innerText)}
      className={cn("whitespace-pre-line rounded-md outline-none hover:bg-violet-500/10 focus:bg-violet-500/10", className)}
    >
      {value}
    </div>
  );
}

function Frame({ scale, dark, title, children }: { scale: number; dark?: boolean; title?: string; children: ReactNode }) {
  return (
    <div className="relative mx-auto mb-5 overflow-hidden rounded-xl shadow-lg" style={{ width: WIDTH * scale, height: HEIGHT * scale }}>
      <section
        className="deck-page absolute left-0 top-0 flex origin-top-left flex-col overflow-hidden"
        style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})`, background: dark ? "#111014" : "#EFEDF2", color: dark ? "#fff" : "#17121F" }}
      >
        <div className="flex min-h-0 flex-1 flex-col px-20 pb-12 pt-14">
          {title && <h2 className="mb-9 text-[44px] font-bold leading-tight" style={{ color: "#6D35E0" }}>{title}</h2>}
          {children}
        </div>
        <div className="h-4 w-full shrink-0" style={{ background: BRAND }} />
      </section>
    </div>
  );
}

function Bars({ rows }: { rows: { label: string; pct: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.pct));
  return (
    <div className="space-y-4">
      {rows.map((r) => (
        <div key={r.label} className="grid items-center gap-3 text-[19px]" style={{ gridTemplateColumns: "170px minmax(0,1fr) 52px" }}>
          <span>{r.label}</span>
          <span className="h-4 rounded-full bg-white">
            <span className="block h-4 rounded-full" style={{ width: `${(r.pct / max) * 100}%`, background: "#8C52FF" }} />
          </span>
          <span className="text-right tabular-nums">{Math.round(r.pct)}%</span>
        </div>
      ))}
    </div>
  );
}

const int = (n: number) => n.toLocaleString("pt-BR");

// A imagem vira fundo (e não <img>) porque é assim que o gerador do PDF recorta sem esticar.
function Picture({ src, className }: { src: string | null; className: string }) {
  const image = useQuery({
    queryKey: ["deck_image", src],
    enabled: !!src,
    staleTime: Infinity,
    retry: 1,
    queryFn: () => urlToDataUrl(src!),
  });
  return <span className={cn("block shrink-0 bg-cover bg-center", className)} style={{ backgroundImage: image.data ? `url("${image.data}")` : BRAND }} />;
}

export function ReportDeck({ clientId, data, range, onClose }: { clientId: string; data: ReportData; range: DateRange; onClose: () => void }) {
  const { edits, save, reset, version } = useEdits(`report-deck:${clientId}:${range.from}:${range.to}`);
  const agency = useQuery({
    queryKey: ["agency_name"],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: row } = await (supabase as any).from("agencies").select("name").maybeSingle();
      return (row?.name as string | undefined) ?? "";
    },
  });
  // A leitura salva da IA, quando existe, sugere os conteúdos do próximo mês.
  const reading = useQuery({
    queryKey: ["content_reading_ideas", clientId],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: row } = await (supabase as any).from("content_readings").select("reading").eq("client_id", clientId).maybeSingle();
      return ((row?.reading as AiReading | undefined)?.ideias ?? []).map((idea) => idea.titulo);
    },
  });

  const periodMedia = useMemo(() => postsWithin(data.media, range), [data.media, range]);
  const summary = useMemo(() => computeSummary(data.snapshots, data.media, range), [data.snapshots, data.media, range]);
  const numbers = deckNumbers(summary, periodMedia);
  const formats = formatRows(periodMedia);
  const top = highlights(periodMedia);
  const audience = audienceBlocks(data.audience);
  const ending = conclusions(numbers, periodMedia, reading.data ?? []);
  const month = monthTitle(range);

  const text = (field: string, fallback: string, className?: string) => (
    <Editable key={`${field}-${version}-${fallback}`} value={edits[field] ?? fallback} onSave={(t) => save(field, t)} className={className} />
  );

  const pages = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(1, ((pages.current?.clientWidth ?? WIDTH) - 32) / WIDTH));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const [saving, setSaving] = useState(false);
  const images = useIsFetching({ queryKey: ["deck_image"] });
  const loading = reading.isLoading || agency.isLoading || images > 0;

  const download = async () => {
    const list = [...(pages.current?.querySelectorAll<HTMLElement>(".deck-page") ?? [])];
    setSaving(true);
    try {
      await saveDeckPdf(list, `Relatório de métricas - ${data.client.name} - ${month}.pdf`, WIDTH, HEIGHT);
    } catch (error) {
      console.error(error);
      toast.error("Não deu para gerar o PDF. Tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-background">
      <div className="flex flex-wrap items-center gap-3 border-b border-border/40 px-4 py-3">
        <Button variant="ghost" size="sm" className="gap-1.5 rounded-full" onClick={onClose}>
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Button>
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">Clique em um texto para editar. Confira os números no Instagram antes de enviar.</p>
        <Button variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={Object.keys(edits).length === 0} onClick={reset}>
          <RotateCcw className="h-4 w-4" /> Desfazer edições
        </Button>
        <Button size="sm" className="gap-1.5 rounded-full" disabled={loading || saving} onClick={download}>
          {loading || saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} {saving ? "Gerando..." : "Baixar PDF"}
        </Button>
      </div>

      <div ref={pages} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4">
        <Frame scale={scale} dark>
          <div className="flex h-full flex-col items-center justify-center text-center">
            {data.client.logo_url && <Picture src={data.client.logo_url} className="mb-6 h-28 w-28 rounded-full" />}
            <p className="text-[58px] font-extrabold uppercase leading-[1.2]">Resultados de</p>
            <p className="text-[108px] font-extrabold leading-[1.25]" style={{ color: "#B58CFF" }}>{month}</p>
            <p className="mt-6 text-[30px] font-semibold">{data.client.name}</p>
            <p className="mt-1 text-[21px] text-white/60">{periodText(range)}</p>
            <p className="mt-10 text-[17px] uppercase tracking-[0.3em] text-white/50">{agency.data}</p>
          </div>
        </Frame>

        <Frame scale={scale} title="O mês em números">
          <div className="grid grid-cols-3 gap-5">
            {numbers.map((n) => (
              <div key={n.label} className="rounded-2xl bg-white p-7">
                <p className="text-[52px] font-bold leading-[1.25] tabular-nums">{n.value === null ? "—" : int(n.value)}</p>
                <p className="mt-1 text-[21px] text-black/60">{n.label}</p>
              </div>
            ))}
          </div>
          {text("note", numbersNote(numbers), "mt-8 text-[22px] leading-relaxed")}
          <p className="mt-auto text-[14px] text-black/45">Alcance é a soma do alcance de cada dia: a mesma pessoa pode ser contada em dias diferentes.</p>
        </Frame>

        {formats.length > 0 && (
          <Frame scale={scale} title="De onde vieram as interações">
            <div className="my-auto space-y-10">
              {formats.map((f) => (
                <div key={f.type} className="grid items-center gap-5 text-[24px]" style={{ gridTemplateColumns: "230px minmax(0,1fr) 110px" }}>
                  <span>
                    {f.label}
                    <span className="block text-[15px] text-black/50">{f.posts} {f.posts === 1 ? "publicação" : "publicações"}</span>
                  </span>
                  <span className="h-8 rounded-full bg-white">
                    <span className="block h-8 rounded-full" style={{ width: `${(f.interactions / Math.max(1, formats[0].interactions)) * 100}%`, background: BRAND }} />
                  </span>
                  <span className="text-right font-bold tabular-nums">{int(f.interactions)}</span>
                </div>
              ))}
            </div>
            {text("formats", `${formats[0].label} concentraram a maior parte das interações do período.`, "text-[22px]")}
          </Frame>
        )}

        {top.length > 0 && (
          <Frame scale={scale} title="Conteúdos que mais performaram">
            <div className="grid grid-cols-3 gap-6">
              {top.map((h) => (
                <div key={h.media.ig_media_id} className="flex flex-col rounded-2xl bg-white p-5">
                  <Picture src={h.media.thumbnail_url} className="h-[250px] w-full rounded-xl" />
                  <p className="mt-3 text-[34px] font-bold leading-[1.3] tabular-nums">{int(h.media.reach!)}</p>
                  <p className="text-[15px] text-black/55">pessoas alcançadas</p>
                  <p className="mt-2 text-[15px] tabular-nums">
                    {int(h.media.likes ?? 0)} curtidas · {int(h.media.shares ?? 0)} envios · {int(h.media.saves ?? 0)} salvos · {int(h.media.comments ?? 0)} comentários
                  </p>
                  {text(`why-${h.media.ig_media_id}`, h.why, "mt-3 text-[16px] leading-snug")}
                </div>
              ))}
            </div>
          </Frame>
        )}

        {audience && (
          <Frame scale={scale} title="Quem está vendo">
            <div className="grid grid-cols-3 gap-10">
              {[
                { title: "Principais cidades", rows: audience.cities },
                { title: "Idade", rows: audience.ages },
                { title: "Gênero", rows: audience.gender },
              ].map((block) => (
                <div key={block.title}>
                  <p className="mb-5 text-[24px] font-semibold">{block.title}</p>
                  {block.rows.length ? <Bars rows={block.rows} /> : <p className="text-[18px] text-black/50">Sem dados ainda.</p>}
                </div>
              ))}
            </div>
            <p className="mt-auto text-[14px] text-black/45">Perfil dos seguidores, informado pelo Instagram.</p>
          </Frame>
        )}

        <Frame scale={scale} title="Conclusão e próximos passos">
          <div className="grid min-h-0 flex-1 grid-cols-3 gap-6">
            {[
              { field: "worked", title: "Pontos positivos", fallback: ending.worked },
              { field: "improve", title: "A melhorar", fallback: ending.improve },
              { field: "next", title: "Próximo mês", fallback: ending.next },
            ].map((block) => (
              <div key={block.field} className="rounded-2xl bg-white p-7">
                <p className="mb-5 text-[26px] font-bold" style={{ color: "#6D35E0" }}>{block.title}</p>
                {text(block.field, block.fallback, "text-[20px] leading-snug")}
              </div>
            ))}
          </div>
        </Frame>
      </div>
    </div>,
    document.body,
  );
}
