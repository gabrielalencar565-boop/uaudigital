// Regras da aba "Insights": transformam as métricas do período em funil e plano de ação.
// Tudo calculado aqui, sem IA, para o mesmo número gerar sempre a mesma recomendação.
import {
  computeBestTimes, FORMAT_LABELS, slotRange, weekdayName,
  type DateRange, type MediaInsight, type Summary,
} from "./report-metrics";

/** Referências do Fluxo (não são um padrão do Instagram). Ajuste aqui. */
export const RULES = {
  /** Abaixo disso, de cada 100 contas alcançadas, poucas abriram o perfil. */
  minVisitRate: 2,
  /** Abaixo disso, de cada 100 visitas, poucas tocaram no link. */
  minClickRate: 2,
  /** Com menos visitas que isso, zero clique ainda não diz nada. */
  minVisitsForClicks: 20,
  /** Variação de alcance (%) que vale um aviso. */
  reachChange: 15,
  minPostsPerWeek: 2,
} as const;

export type Priority = "alta" | "media" | "testar";
export type PostPreview = { thumbnail: string | null; type: string | null };
export type Action = { id: string; priority: Priority; title: string; why: string; how: string };
export type StepStatus = "ok" | "atencao" | "travado" | "semdado";
export type Step = { key: "reach" | "visits" | "clicks"; label: string; value: number | null; status: StepStatus; note: string; meaning: string };

export type PostHighlight = PostPreview & { id: string; title: string; reach: number; link: string | null; shares: number | null; saves: number | null; comments: number | null };

export const snippet = (caption: string | null) => {
  const text = (caption ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "Post sem legenda";
  return text.length > 55 ? `${text.slice(0, 55).trimEnd()}…` : text;
};
const preview = (m: MediaInsight): PostPreview => ({ thumbnail: m.thumbnail_url, type: m.content_type });
const toHighlight = (m: MediaInsight): PostHighlight => ({ id: m.ig_media_id, title: snippet(m.caption), reach: m.reach ?? 0, link: m.permalink, shares: m.shares, saves: m.saves, comments: m.comments, ...preview(m) });

/** Post com menos que isso de publicado ainda está juntando alcance: não entra nos mais fracos. */
const MIN_AGE_DAYS = 3;

// Melhores e mais fracos do período (stories ficam de fora, o alcance deles não se compara).
function postHighlights(periodMedia: MediaInsight[], range: DateRange) {
  const posts = periodMedia.filter((m) => m.content_type !== "story" && m.reach !== null).sort((a, b) => b.reach! - a.reach!);
  const best = posts.slice(0, 2);
  const cutoff = Date.parse(`${range.to}T23:59:59-03:00`) - MIN_AGE_DAYS * 24 * 3600 * 1000;
  const weak = posts.slice(2).filter((m) => m.posted_at && Date.parse(m.posted_at) <= cutoff).slice(-2).reverse();
  return { best: best.map(toHighlight), weak: weak.map(toHighlight) };
}

const int = (n: number) => n.toLocaleString("pt-BR");
const dec = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const ORDER: Record<Priority, number> = { alta: 0, media: 1, testar: 2 };

export function buildInsights(args: { range: DateRange; summary: Summary; periodMedia: MediaInsight[]; allMedia: MediaInsight[] }) {
  const { range, summary, periodMedia, allMedia } = args;
  const reach = summary.reach.days > 0 ? summary.reach.value : null;
  const visits = summary.profileViews.days > 0 ? summary.profileViews.value : null;
  const clicks = summary.linkTaps.days > 0 ? summary.linkTaps.value : null;
  const actions: Action[] = [];

  const visitRate = reach && visits !== null ? (visits / reach) * 100 : null;
  const clickRate = visits && clicks !== null ? (clicks / visits) * 100 : null;
  const reachDelta = summary.reach.delta;

  // ---- Funil ----
  const reachStep: Step = {
    key: "reach",
    label: "Alcance",
    value: reach,
    status: reach === null ? "semdado" : reachDelta !== null && reachDelta <= -RULES.reachChange ? "atencao" : "ok",
    note: reach === null ? "sem dado no período"
      : reachDelta === null ? "sem comparação com o período anterior ainda"
      : `${dec(Math.abs(reachDelta))}% ${reachDelta >= 0 ? "a mais" : "a menos"} que no período anterior`,
    meaning: "Quantas contas viram o conteúdo (somando cada dia).",
  };

  const visitsLow = visitRate !== null && visitRate < RULES.minVisitRate;
  const visitsStep: Step = {
    key: "visits",
    label: "Visitas ao perfil",
    value: visits,
    status: visits === null ? "semdado" : visitsLow ? "atencao" : "ok",
    note: visitRate === null ? "sem dado no período" : `${dec(visitRate)} de cada 100 alcançados abriram o perfil`,
    meaning: "Quantas vezes alguém abriu o perfil para saber mais.",
  };

  const noClicks = clicks === 0 && (visits ?? 0) >= RULES.minVisitsForClicks;
  const clicksLow = !noClicks && clickRate !== null && (visits ?? 0) >= RULES.minVisitsForClicks && clickRate < RULES.minClickRate;
  const clicksStep: Step = {
    key: "clicks",
    label: "Cliques no link",
    value: clicks,
    status: clicks === null ? "semdado" : noClicks ? "travado" : clicksLow ? "atencao" : "ok",
    note: clicks === null ? "sem dado no período"
      : noClicks ? "travou aqui: ninguém tocou no link"
      : clickRate === null ? "toques no link da bio"
      : `${dec(clickRate)} de cada 100 visitas tocaram no link`,
    meaning: "Quantas vezes tocaram no link da bio (WhatsApp, site).",
  };

  // ---- Plano de ação ----
  if (noClicks) {
    actions.push({
      id: "link-zero", priority: "alta", title: "Conferir o link da bio",
      why: `${int(visits!)} visitas ao perfil e nenhum clique no link.`,
      how: "Abra o perfil pelo celular, veja se há link e se ele abre. Depois peça o clique nos stories.",
    });
  } else if (clicksLow) {
    actions.push({
      id: "link-baixo", priority: "media", title: "Pedir o clique no link",
      why: `Só ${dec(clickRate!)} de cada 100 visitas tocam no link.`,
      how: "Deixe claro na bio o que a pessoa ganha ao clicar e repita o convite nos stories.",
    });
  }

  if (visitsLow) {
    actions.push({
      id: "visitas", priority: "media", title: "Chamar para o perfil no fim dos vídeos",
      why: `Só ${dec(visitRate!)} de cada 100 alcançados abrem o perfil.`,
      how: "Termine Reels e carrosséis com um convite direto para ver o perfil.",
    });
  }

  if (reachDelta !== null && reachDelta <= -RULES.reachChange) {
    actions.push({
      id: "alcance-caiu", priority: "alta", title: "Recuperar o alcance",
      why: `O alcance caiu ${dec(Math.abs(reachDelta))}% em relação ao período anterior.`,
      how: "Compare os posts dos dois períodos: o que saiu de cena (formato, tema, frequência)?",
    });
  }

  if (summary.newFollowers !== null && summary.newFollowers < 0) {
    actions.push({
      id: "seguidores", priority: "alta", title: "Entender a perda de seguidores",
      why: `O perfil perdeu ${int(Math.abs(summary.newFollowers))} seguidores.`,
      how: "Veja se houve excesso de promoção ou mudança de assunto nos posts do período.",
    });
  }

  const perWeek = periodMedia.length / (range.days / 7);
  if (allMedia.length > 0 && perWeek < RULES.minPostsPerWeek) {
    actions.push({
      id: "frequencia", priority: periodMedia.length === 0 ? "alta" : "media", title: "Postar com mais frequência",
      why: periodMedia.length === 0 ? "Nenhum post no período." : `${int(periodMedia.length)} ${periodMedia.length === 1 ? "post" : "posts"} em ${range.days} dias.`,
      how: `Planeje pelo menos ${RULES.minPostsPerWeek} publicações por semana no Cronograma.`,
    });
  }

  // Formato: só compara formatos com 2 posts ou mais, para um post isolado não decidir.
  const byFormat = new Map<string, number[]>();
  for (const m of periodMedia) {
    if (!m.content_type || m.content_type === "outro" || !(m.reach ?? 0)) continue;
    byFormat.set(m.content_type, [...(byFormat.get(m.content_type) ?? []), m.reach!]);
  }
  const formats = [...byFormat.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([type, list]) => ({ type, avg: list.reduce((a, b) => a + b, 0) / list.length }))
    .sort((a, b) => b.avg - a.avg);
  if (formats.length >= 2 && formats[0].avg >= formats[1].avg * 1.3) {
    const name = FORMAT_LABELS[formats[0].type] ?? formats[0].type;
    actions.push({
      id: "formato", priority: "testar", title: `Fazer mais ${name}`,
      why: `Cada um alcançou em média ${int(Math.round(formats[0].avg))} contas, contra ${int(Math.round(formats[1].avg))} de ${FORMAT_LABELS[formats[1].type] ?? formats[1].type}.`,
      how: `Inclua mais ${name} no próximo planejamento e compare de novo.`,
    });
  }

  const times = computeBestTimes(allMedia);
  if (times.posts >= 8 && times.bestDay !== null && times.bestSlot !== null) {
    actions.push({
      id: "horario", priority: "testar", title: `Testar ${weekdayName(times.bestDay)}, das ${slotRange(times.bestSlot)}`,
      why: "É o dia e a faixa de horário com maior alcance médio nos posts já publicados.",
      how: "Agende um conteúdo forte nesse dia e horário.",
    });
  }

  actions.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);

  const hasData = reach !== null || periodMedia.length > 0;
  let headline = "O funil está saudável no período. Siga o plano e teste melhorias.";
  if (!hasData) headline = "Ainda não há dados neste período.";
  else if (noClicks) headline = "O perfil está sendo visto, mas não está levando ninguém para o contato.";
  else if (reachDelta !== null && reachDelta <= -RULES.reachChange) headline = "O conteúdo está chegando a menos gente que antes.";
  else if (visitsLow) headline = "Muita gente vê o conteúdo, mas pouca se interessa em abrir o perfil.";
  else if (clicksLow) headline = "As pessoas visitam o perfil, mas poucas tocam no link.";
  else if (reach === null) headline = "Há posts no período, mas os números da conta ainda não chegaram.";

  return {
    hasData,
    headline,
    steps: [reachStep, visitsStep, clicksStep],
    newFollowers: summary.newFollowers,
    actions,
    highlights: postHighlights(periodMedia, range),
    /** Dias com dado, quando faltam vários no período. */
    partialDays: reach !== null && summary.reach.days < range.days - 3 ? summary.reach.days : null,
  };
}
