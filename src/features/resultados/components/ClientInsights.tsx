import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bookmark, ChevronRight, Eye, Image as ImageIcon, Lightbulb, Loader2, MessageCircle, Send, Sparkles } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { PeriodFilter } from "./PeriodFilter";
import { Thumb } from "./TopContent";
import { useMediaInsights, useMetricSnapshots, type MediaInsight } from "../hooks/use-resultados";
import { familyStats, ideaItems, medianReach, paragraphs, planItems, sceneParts, type AiReading, type FamilyStats } from "../lib/ai-reading";
import { buildInsights, snippet, type Action, type PostHighlight, type PostPreview, type Priority, type StepStatus } from "../lib/insights";
import { computeSummary, postsWithin, resolveRange, type DateRange, type PeriodSelection } from "../lib/report-metrics";

// Funil nas cores da marca: cada etapa começa mais estreita que a anterior.
const FUNNEL = [
  { points: "2,9 98,9 87,91 13,91", color: "#8C52FF", text: "#FFFFFF" },
  { points: "16,9 84,9 74,91 26,91", color: "#D0679F", text: "#FFFFFF" },
  { points: "29,9 71,9 65,91 35,91", color: "#FF914D", text: "#3B1A05" },
];
// A frase de cada etapa ganha cor quando pede atenção.
const NOTE: Record<StepStatus, string> = {
  ok: "",
  atencao: "font-medium text-amber-700 dark:text-amber-300",
  travado: "font-medium text-rose-700 dark:text-rose-300",
  semdado: "text-muted-foreground",
};

// Etapa zerada ou sem dado fica só no contorno tracejado: nada passou por ali.
function FunnelShape({ index, value }: { index: number; value: number | null }) {
  const { points, color, text } = FUNNEL[index];
  const empty = !value;
  return (
    <div className="relative flex h-[72px] items-center justify-center">
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon
          points={points}
          fill={empty ? "none" : color}
          stroke={color}
          strokeWidth={empty ? 2 : 10}
          strokeDasharray={empty ? "7 6" : undefined}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="relative text-xl font-bold tabular-nums" style={{ color: empty ? color : text }}>
        {value === null ? "—" : value.toLocaleString("pt-BR")}
      </span>
    </div>
  );
}

const PRIORITY: Record<Priority, { label: string; className: string }> = {
  alta: { label: "Alta", className: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  media: { label: "Média", className: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  testar: { label: "Testar", className: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
};

function useInsights(clientId: string, selection: PeriodSelection) {
  const range = useMemo(() => resolveRange(selection), [selection]);
  const snapshotsQ = useMetricSnapshots(clientId);
  const mediaQ = useMediaInsights(clientId);
  const insights = useMemo(() => {
    const media = mediaQ.data ?? [];
    const periodMedia = postsWithin(media, range);
    const summary = computeSummary(snapshotsQ.data ?? [], media, range);
    return buildInsights({ range, summary, periodMedia, allMedia: media });
  }, [snapshotsQ.data, mediaQ.data, range]);
  const periodMedia = useMemo(() => postsWithin(mediaQ.data ?? [], range), [mediaQ.data, range]);
  return { insights, range, periodMedia, allMedia: mediaQ.data ?? [], isLoading: snapshotsQ.isLoading || mediaQ.isLoading };
}

// Contagem por prioridade, como aparece no botão.
const ALERTS: { priority: Priority; one: string; many: string; className: string }[] = [
  { priority: "alta", one: "urgente", many: "urgentes", className: "bg-rose-100 text-rose-800" },
  { priority: "media", one: "atenção", many: "atenção", className: "bg-amber-100 text-amber-800" },
  { priority: "testar", one: "para testar", many: "para testar", className: "bg-violet-100 text-violet-800" },
];

// Botão no topo dos Resultados: mostra quantos alertas há e abre o funil com o plano.
export function InsightsButton({ clientId, selection, onOpen }: { clientId: string; selection: PeriodSelection; onOpen: () => void }) {
  const { insights, isLoading } = useInsights(clientId, selection);
  if (isLoading || !insights.hasData) return null;
  const alerts = ALERTS.map((a) => ({ ...a, count: insights.actions.filter((x) => x.priority === a.priority).length })).filter((a) => a.count > 0);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-wrap items-center gap-3 rounded-2xl bg-sidebar p-4 text-left text-sidebar-foreground shadow-md transition hover:brightness-110"
    >
      <Lightbulb className="h-6 w-6 shrink-0" />
      <span className="min-w-[12rem] flex-1">
        <span className="block font-semibold">Resumo para o social media</span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {alerts.length === 0 && <span className="text-sm opacity-80">Sem alertas neste período</span>}
          {alerts.map((a) => (
            <span key={a.priority} className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", a.className)}>
              {a.count} {a.count === 1 ? a.one : a.many}
            </span>
          ))}
        </span>
      </span>
      <span className="rounded-full bg-violet-100 px-4 py-1.5 text-sm font-medium text-violet-800">Abrir</span>
    </button>
  );
}

// Miniatura do post (4:5); abre o post no Instagram quando há link.
function PostThumb({ post, link }: { post: PostPreview; link?: string | null }) {
  const box = (
    <span className="block h-[70px] w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
      <Thumb url={post.thumbnail} icon={ImageIcon} />
    </span>
  );
  return link ? <a href={link} target="_blank" rel="noreferrer" aria-label="Abrir o post" className="shrink-0">{box}</a> : box;
}

function ActionList({ actions }: { actions: Action[] }) {
  return (
    <ul className="divide-y divide-border/40">
      {actions.map((action) => (
        <li key={action.id} className="flex flex-wrap items-start gap-3 py-3">
          <span className={cn("mt-0.5 w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium", PRIORITY[action.priority].className)}>
            {PRIORITY[action.priority].label}
          </span>
          <div className="min-w-[12rem] flex-1">
            <p className="text-sm font-medium">{action.title}</p>
            <p className="text-xs">{action.why}</p>
            <p className="text-xs text-muted-foreground">{action.how}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const POST_COUNTS = [
  { key: "shares", label: "envios", Icon: Send },
  { key: "saves", label: "salvos", Icon: Bookmark },
  { key: "comments", label: "comentários", Icon: MessageCircle },
] as const;

// O que as pessoas fizeram com o post; o número que o Instagram não informou fica de fora.
function PostCounts({ post }: { post: PostHighlight }) {
  return (
    <p className="mt-1 flex gap-3 text-xs text-muted-foreground">
      {POST_COUNTS.filter(({ key }) => post[key] !== null).map(({ key, label, Icon }) => (
        <span key={key} title={label} className="inline-flex items-center gap-1 tabular-nums">
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {post[key]!.toLocaleString("pt-BR")}
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </p>
  );
}

function PostList({ label, posts, pill, empty }: { label: string; posts: PostHighlight[]; pill: string; empty: string }) {
  return (
    <div>
      <p className={cn("w-fit rounded-full px-3 py-0.5 text-xs font-medium", pill)}>{label}</p>
      {posts.length === 0 && <p className="mt-2 text-xs text-muted-foreground">{empty}</p>}
      <ul className="divide-y divide-border/40">
        {posts.map((post) => (
          <li key={post.id} className="flex items-start gap-3 py-3">
            <PostThumb post={post} link={post.link} />
            <div className="min-w-0 flex-1">
              {post.link ? (
                <a href={post.link} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-medium hover:underline">{post.title}</a>
              ) : (
                <p className="line-clamp-2 text-sm font-medium">{post.title}</p>
              )}
              <p className="text-xs text-muted-foreground">{post.reach.toLocaleString("pt-BR")} contas alcançadas</p>
              <PostCounts post={post} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type AiSectionProps = {
  clientId: string;
  range: DateRange;
  account: Record<string, number | null>;
  media: MediaInsight[];
  canGenerate: boolean;
};

type SavedReading = { reading: AiReading; period_from: string; period_to: string; created_at: string };

const FAMILY_METRICS = [
  { key: "reach", tab: "Alcance", hint: "Quantas contas cada post alcança, em média.", value: (f: FamilyStats) => f.reach, post: (m: MediaInsight) => m.reach, unit: "contas" },
  { key: "shares", tab: "Compartilhado", hint: "De cada mil pessoas alcançadas, quantas enviaram para alguém.", value: (f: FamilyStats) => f.sharesPerThousand, post: (m: MediaInsight) => m.shares, unit: "envios" },
  { key: "saves", tab: "Salvo", hint: "De cada mil pessoas alcançadas, quantas salvaram.", value: (f: FamilyStats) => f.savesPerThousand, post: (m: MediaInsight) => m.saves, unit: "salvos" },
] as const;

/** Com menos posts que isso a média ainda não diz muito. */
const FEW_POSTS = 3;

// Uma pergunta por aba; tocar no tipo abre as capas dos posts que entraram na média.
function FamilyRanking({ families }: { families: FamilyStats[] }) {
  const [metricKey, setMetricKey] = useState<(typeof FAMILY_METRICS)[number]["key"]>("reach");
  const [open, setOpen] = useState<string | null>(null);
  const metric = FAMILY_METRICS.find((m) => m.key === metricKey)!;
  // Média de um ou dois posts não entra no ranking: um post só decidiria o primeiro lugar.
  const ranked = families.filter((f) => f.posts >= FEW_POSTS).sort((a, b) => metric.value(b) - metric.value(a));
  const few = families.filter((f) => f.posts < FEW_POSTS);
  const top = ranked.length ? metric.value(ranked[0]) || 1 : 1;

  const row = (f: FamilyStats, compare: boolean) => (
    <li key={f.familia} className="py-2.5">
      <button type="button" aria-expanded={open === f.familia} onClick={() => setOpen(open === f.familia ? null : f.familia)} className="block w-full text-left">
        <span className="flex items-center gap-2 text-sm">
          <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open === f.familia && "rotate-90")} aria-hidden />
          <span className="font-medium capitalize">{f.familia}</span>
          <span className="text-xs text-muted-foreground">{f.posts} {f.posts === 1 ? "post" : "posts"}</span>
          {compare && <span className="ml-auto tabular-nums">{metric.value(f).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</span>}
        </span>
        {compare && (
          <span className="mt-1.5 block h-2 rounded-full bg-muted">
            <span className="block h-2 rounded-full bg-violet-400" style={{ width: `${(metric.value(f) / top) * 100}%` }} />
          </span>
        )}
      </button>
      {open === f.familia && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {[...f.items].sort((a, b) => (metric.post(b) ?? 0) - (metric.post(a) ?? 0)).map((m) => (
            <li key={m.ig_media_id} className="w-14">
              <PostThumb post={{ thumbnail: m.thumbnail_url, type: m.content_type }} link={m.permalink} />
              <p className="mt-1 text-center text-xs tabular-nums text-muted-foreground">{metric.post(m)?.toLocaleString("pt-BR") ?? "—"}</p>
            </li>
          ))}
        </ul>
      )}
      {open === f.familia && <p className="mt-2 text-xs text-muted-foreground">Embaixo de cada capa: {metric.unit} daquele post.</p>}
    </li>
  );
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {FAMILY_METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            aria-pressed={m.key === metricKey}
            onClick={() => setMetricKey(m.key)}
            className={cn("rounded-full px-3 py-1 text-xs font-medium", m.key === metricKey ? "bg-violet-600 text-white" : "bg-muted text-muted-foreground")}
          >
            {m.tab}
          </button>
        ))}
      </div>
      <p className="my-3 text-xs text-muted-foreground">{metric.hint} Toque em um tipo para ver os posts.</p>
      {ranked.length > 0 && <ul className="divide-y divide-border/40">{ranked.map((f) => row(f, true))}</ul>}
      {few.length > 0 && (
        <>
          <p className="mt-4 text-xs font-medium text-muted-foreground">Poucos posts para comparar</p>
          <ul className="divide-y divide-border/40">{few.map((f) => row(f, false))}</ul>
        </>
      )}
    </div>
  );
}

// Bloco com itens longos: todos chegam minimizados e abrem um a um, ou de uma vez.
function ClosableSection({ title, note, ids, children }: { title: string; note?: string; ids: string[]; children: (isOpen: (id: string) => boolean, toggle: (id: string) => void) => ReactNode }) {
  const [opened, setOpened] = useState<string[]>([]);
  const allOpen = ids.every((id) => opened.includes(id));
  return (
    <section className="rounded-2xl border border-border/40 bg-card/40 p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => setOpened(allOpen ? [] : ids)}>
          {allOpen ? "Minimizar todos" : "Abrir todos"}
        </Button>
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <ul className="divide-y divide-border/40">
        {children(
          (id) => opened.includes(id),
          (id) => setOpened((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])),
        )}
      </ul>
    </section>
  );
}

function CloseButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Button variant="ghost" size="icon" className="shrink-0 rounded-full" aria-expanded={open} aria-label={open ? "Minimizar" : "Abrir"} onClick={onToggle}>
      <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} aria-hidden />
    </Button>
  );
}

function PlanItem({ item, open, onToggle }: { item: ReturnType<typeof planItems>[number]; open: boolean; onToggle: () => void }) {
  return (
    <li className="py-5 text-sm">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("w-fit rounded-full px-3 py-0.5 text-xs font-medium", PRIORITY[item.prioridade].className)}>{PRIORITY[item.prioridade].label}</p>
          <p className="mt-2 text-base font-semibold">{item.titulo}</p>
        </div>
        <CloseButton open={open} onToggle={onToggle} />
      </div>
      {open && (
        <>
          <p className="mt-4 text-xs font-semibold text-muted-foreground">Por quê</p>
          <div className="mt-1 space-y-3 leading-relaxed">
            {paragraphs(item.porque).map((text, i) => <p key={i}>{text}</p>)}
          </div>
          <p className="mt-4 text-xs font-semibold text-muted-foreground">Passos</p>
          <ol className="mt-1 space-y-2">
            {(item.passos ?? []).map((step, i) => (
              <li key={i} className="flex gap-3 leading-relaxed">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs text-white">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 rounded-xl bg-violet-500/10 px-4 py-3 leading-relaxed">
            <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">Meta</p>
            <p>{item.meta}</p>
          </div>
        </>
      )}
    </li>
  );
}

function IdeaItem({ idea, open, onToggle }: { idea: ReturnType<typeof ideaItems>[number]; open: boolean; onToggle: () => void }) {
  return (
    <li className="py-5 text-sm">
      <div className="flex items-center gap-3">
        {idea.source && <PostThumb post={{ thumbnail: idea.source.thumbnail_url, type: idea.source.content_type }} link={idea.source.permalink} />}
        <div className="min-w-0 flex-1">
          <p className="w-fit rounded-full bg-violet-500/15 px-3 py-0.5 text-xs font-medium capitalize text-violet-700 dark:text-violet-300">
            {idea.formato} · {idea.familia}
          </p>
          <p className="mt-1 text-base font-semibold">{idea.titulo}</p>
          {idea.source && <p className="text-xs text-muted-foreground">A capa é do post que inspirou a ideia.</p>}
        </div>
        <CloseButton open={open} onToggle={onToggle} />
      </div>
      {open && (
        <>
          <p className="mt-4 text-xs font-semibold text-muted-foreground">Objetivo</p>
          <p className="mt-1 leading-relaxed">{idea.objetivo}</p>
          <p className="mt-4 text-xs font-semibold text-muted-foreground">Gancho</p>
          <p className="mt-1 border-l-2 border-violet-500 pl-3 text-base leading-relaxed">{idea.gancho}</p>
          <p className="mt-4 text-xs font-semibold text-muted-foreground">{/carross/i.test(idea.formato) ? "Slides" : "Cenas"}</p>
          <ol className="mt-1 space-y-2">
            {(idea.roteiro ?? []).map(sceneParts).map((scene, i) => (
              <li key={i} className="flex gap-3 leading-relaxed">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs text-white">{i + 1}</span>
                <span>
                  {scene.time && <span className="mr-2 text-xs text-muted-foreground">{scene.time}</span>}
                  {scene.text}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 rounded-xl bg-violet-500/10 px-4 py-3 leading-relaxed">
            <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">Chamada</p>
            <p>{idea.chamada}</p>
          </div>
        </>
      )}
    </li>
  );
}

const READING_COUNTS = [
  { key: "reach", label: "de alcance", Icon: Eye },
  { key: "shares", label: "envios", Icon: Send },
  { key: "comments", label: "comentários", Icon: MessageCircle },
] as const;

// A leitura de um post: capa, título e números no alto, o texto com respiro e o próximo passo em destaque.
function PostReading({ post, leitura, proximo, isBest, open, onToggle }: { post: MediaInsight; leitura: string; proximo: string; isBest: boolean; open: boolean; onToggle: () => void }) {
  return (
    <li className="py-5 text-sm">
      <div className="flex items-center gap-3">
        <PostThumb post={{ thumbnail: post.thumbnail_url, type: post.content_type }} link={post.permalink} />
        <div className="min-w-0 flex-1">
          <p className={cn("w-fit rounded-full px-3 py-0.5 text-xs font-medium", isBest ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300")}>
            {isBest ? "Melhor" : "Mais fraco"}
          </p>
          <p className="mt-1 line-clamp-2 font-medium">{snippet(post.caption)}</p>
          <p className="mt-0.5 flex gap-3 text-xs text-muted-foreground">
            {READING_COUNTS.filter(({ key }) => post[key] !== null).map(({ key, label, Icon }) => (
              <span key={key} title={label} className="inline-flex items-center gap-1 tabular-nums">
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {post[key]!.toLocaleString("pt-BR")}
                <span className="sr-only">{label}</span>
              </span>
            ))}
          </p>
        </div>
        <CloseButton open={open} onToggle={onToggle} />
      </div>
      {open && (
        <>
          <div className="mt-3 space-y-3 leading-relaxed">
            {paragraphs(leitura).map((text, i) => <p key={i}>{text}</p>)}
          </div>
          <div className="mt-3 rounded-xl bg-violet-500/10 px-4 py-3 leading-relaxed">
            <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">O que fazer</p>
            <p>{proximo}</p>
          </div>
        </>
      )}
    </li>
  );
}

const shortDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// Leitura feita pela IA. Cada geração é uma chamada paga ao Gemini, por isso a última de cada
// cliente fica salva e abre sem gerar de novo.
function AiSection({ clientId, range, account, media, canGenerate }: AiSectionProps) {
  const queryClient = useQueryClient();
  const key = ["content_reading", clientId];
  const saved = useQuery({
    queryKey: key,
    queryFn: async () => {
      // Tabela fora dos tipos gerados, como as outras do Instagram.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from("content_readings")
        .select("reading, period_from, period_to, created_at")
        .eq("client_id", clientId)
        .maybeSingle();
      if (error) throw error;
      return data as SavedReading | null;
    },
  });
  const generate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("content-insights", {
        body: { client_id: clientId, from: range.from, to: range.to, account },
      });
      if (error) {
        const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(detail?.error ?? "Não foi possível gerar a leitura agora.");
      }
      return data as { reading: AiReading; created_at: string; saved: boolean };
    },
    onSuccess: (data) => {
      queryClient.setQueryData(key, { reading: data.reading, period_from: range.from, period_to: range.to, created_at: data.created_at });
      if (!data.saved) toast.error("A leitura foi gerada, mas não ficou salva.");
    },
  });
  const isBusy = generate.isPending;
  const reading = saved.data?.reading;
  // Cada geração é uma lista nova: o "Criada" não passa de uma para a outra.
  const families = reading ? familyStats(reading, media) : [];
  const byId = new Map(media.map((m) => [m.ig_media_id, m]));
  const median = reading ? medianReach(reading, media) : 0;
  const posts = (reading?.posts ?? []).flatMap((p) => {
    const post = byId.get(p.id);
    return post ? [{ ...p, post }] : [];
  });

  return (
    <>
      <section className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <Sparkles className="h-5 w-5 text-violet-500" />
          <div className="min-w-[12rem] flex-1">
            <h3 className="font-semibold">Leitura com IA</h3>
            <p className="text-xs text-muted-foreground">Analisa a capa, a legenda e os números de cada post. Leva cerca de um minuto.</p>
          </div>
          <Button className="gap-1.5 rounded-full" variant={reading ? "outline" : "default"} disabled={isBusy || saved.isLoading || !canGenerate} onClick={() => generate.mutate()}>
            {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {isBusy ? "Analisando…" : reading ? "Gerar de novo" : "Gerar leitura"}
          </Button>
        </div>
        {!canGenerate && <p className="mt-3 text-xs text-muted-foreground">Precisa de pelo menos 3 posts no período.</p>}
        {generate.error && !isBusy && <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{generate.error.message}</p>}
        {saved.data && (
          <p className="mt-3 text-xs text-muted-foreground">
            Gerada em {format(new Date(saved.data.created_at), "dd/MM 'às' HH:mm")}, com os posts de {shortDay(saved.data.period_from)} a {shortDay(saved.data.period_to)}.
          </p>
        )}
        {reading && (
          <div className="mt-4 space-y-4 text-sm leading-relaxed">
            {paragraphs(reading.diagnostico).map((text, i) => <p key={i}>{text}</p>)}
          </div>
        )}
      </section>

      {reading && (
        <>
          {families.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 p-5">
              <h3 className="mb-3 font-semibold">Por tipo de conteúdo</h3>
              <FamilyRanking families={families} />
            </section>
          )}

          {posts.length > 0 && (
            <ClosableSection title="Leitura post a post" ids={posts.map((p) => p.id)}>
              {(isOpen, toggle) =>
                posts.map((p) => (
                  <PostReading key={p.id} post={p.post} leitura={p.leitura} proximo={p.proximo} isBest={(p.post.reach ?? 0) >= median} open={isOpen(p.id)} onToggle={() => toggle(p.id)} />
                ))
              }
            </ClosableSection>
          )}

          <ClosableSection title="Plano de ação criativo" ids={planItems(reading).map((item) => item.id)}>
            {(isOpen, toggle) => planItems(reading).map((item) => <PlanItem key={item.id} item={item} open={isOpen(item.id)} onToggle={() => toggle(item.id)} />)}
          </ClosableSection>

          <ClosableSection title="Ideias para o próximo mês" note="Sugestões da IA: confira os números citados, o tom do cliente e se a trend ainda está em alta." ids={ideaItems(reading, media).map((idea) => idea.id)}>
            {(isOpen, toggle) => ideaItems(reading, media).map((idea) => <IdeaItem key={idea.id} idea={idea} open={isOpen(idea.id)} onToggle={() => toggle(idea.id)} />)}
          </ClosableSection>
        </>
      )}
    </>
  );
}

type ClientInsightsProps = { clientId: string; selection: PeriodSelection; onSelectionChange: (next: PeriodSelection) => void; onBack: () => void };

// Visão interna: o cliente não vê. O funil mostra onde as pessoas param e o plano diz o que fazer.
export function ClientInsights({ clientId, selection, onSelectionChange, onBack }: ClientInsightsProps) {
  const { insights, range, periodMedia, allMedia, isLoading } = useInsights(clientId, selection);
  const value = (key: string) => insights.steps.find((s) => s.key === key)?.value ?? null;
  const account = { alcance: value("reach"), visitas_ao_perfil: value("visits"), cliques_no_link: value("clicks"), seguidores_novos: insights.newFollowers };

  if (isLoading) {
    return <p className="p-10 text-center text-sm text-muted-foreground">Carregando…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-full" onClick={onBack}>
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar aos resultados
        </Button>
        <PeriodFilter value={selection} onChange={onSelectionChange} />
      </div>

      <section className="flex gap-3 rounded-2xl border border-border/40 bg-card/40 p-5">
        <Lightbulb className="h-5 w-5 shrink-0 text-violet-500" />
        <div>
          <p className="text-sm text-muted-foreground">Resumo para o social media</p>
          <p className="font-medium">{insights.headline}</p>
        </div>
      </section>

      {!insights.hasData ? (
        <p className="rounded-2xl border border-dashed border-border/40 p-8 text-center text-sm text-muted-foreground">
          Abra a aba Resultados e toque em “Atualizar dados”, ou escolha outro período.
        </p>
      ) : (
        <>
          <section className="space-y-4 rounded-2xl border border-border/40 bg-card/40 p-5">
            <div>
              <h3 className="font-semibold">Onde as pessoas param</h3>
              <p className="text-xs text-muted-foreground">
                De quem vê o conteúdo até quem toca no link.
                {insights.partialDays !== null && ` Há dados de apenas ${insights.partialDays} dos ${range.days} dias.`}
              </p>
            </div>
            <ol className="space-y-2">
              {insights.steps.map((step, i) => (
                <li key={step.key} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-center gap-3">
                  <FunnelShape index={i} value={step.value} />
                  <div title={step.meaning}>
                    <p className="text-sm font-semibold">{step.label}</p>
                    <p className={cn("text-xs", NOTE[step.status])}>{step.note}</p>
                    <p className="text-xs text-muted-foreground">{step.meaning}</p>
                  </div>
                </li>
              ))}
            </ol>
            {insights.newFollowers !== null && (
              <p className="border-t border-border/40 pt-3 text-sm">
                <b className="tabular-nums">{insights.newFollowers.toLocaleString("pt-BR")}</b>{" "}
                <span className="text-muted-foreground">seguidores novos no período (saldo de quem entrou e saiu).</span>
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-border/40 bg-card/40 p-5">
            <h3 className="font-semibold">Plano de ação</h3>
            {insights.actions.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nenhum ponto de atenção neste período.</p>
            ) : (
              <ActionList actions={insights.actions} />
            )}
          </section>

          {insights.highlights.best.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 p-5">
              <h3 className="mb-3 font-semibold">O que repetir e o que rever</h3>
              <div className="grid gap-5 sm:grid-cols-2">
                <PostList label="Melhores" posts={insights.highlights.best} pill="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" empty="Sem posts." />
                <PostList label="Mais fracos" posts={insights.highlights.weak} pill="bg-rose-500/15 text-rose-700 dark:text-rose-300" empty="Ainda não há posts suficientes para comparar." />
              </div>
            </section>
          )}

          <AiSection key={clientId} clientId={clientId} range={range} account={account} media={allMedia} canGenerate={periodMedia.length >= 3} />
        </>
      )}

    </div>
  );
}
