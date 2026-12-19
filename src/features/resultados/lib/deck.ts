// Conteúdo da apresentação mensal para o cliente. Tudo sai dos números já calculados; os textos são
// só um ponto de partida, o social media edita antes de salvar o PDF.
import { snippet } from "./insights";
import {
  FORMAT_LABELS, GENDER_LABELS, sortAges, toPercentList,
  type Audience, type DateRange, type MediaInsight, type Summary,
} from "./report-metrics";

export type DeckNumber = { label: string; value: number | null; delta: number | null };

const int = (n: number) => n.toLocaleString("pt-BR");

export const interactionsOf = (m: MediaInsight) =>
  m.total_interactions ?? (m.likes ?? 0) + (m.comments ?? 0) + (m.saves ?? 0) + (m.shares ?? 0);

const toDate = (key: string) => new Date(`${key}T12:00:00`);
const longDay = (key: string) => toDate(key).toLocaleDateString("pt-BR", { day: "numeric", month: "long" });

export function monthTitle(range: DateRange) {
  const month = toDate(range.to).toLocaleDateString("pt-BR", { month: "long" });
  return month.charAt(0).toUpperCase() + month.slice(1);
}

export const periodText = (range: DateRange) => `${longDay(range.from)} a ${longDay(range.to)}`;

export function deckNumbers(summary: Summary, periodMedia: MediaInsight[]): DeckNumber[] {
  const account = (label: string, m: Summary["reach"]): DeckNumber => ({ label, value: m.days > 0 ? m.value : null, delta: m.delta });
  return [
    account("Visualizações", summary.views),
    account("Alcance", summary.reach),
    { label: "Interações", value: periodMedia.length ? periodMedia.reduce((sum, m) => sum + interactionsOf(m), 0) : null, delta: null },
    account("Visitas ao perfil", summary.profileViews),
    account("Cliques no link", summary.linkTaps),
    // O Instagram informa o saldo do dia; como no relatório do app, saldo negativo aparece como zero.
    { label: "Novos seguidores", value: summary.newFollowers === null ? null : Math.max(summary.newFollowers, 0), delta: summary.newFollowersDelta },
  ];
}

const signed = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n).toLocaleString("pt-BR")}%`;

export function numbersNote(numbers: DeckNumber[]) {
  const moved = numbers.filter((n) => n.delta !== null && Math.round(n.delta) !== 0);
  if (moved.length === 0) return "Ainda não há um período anterior completo para comparar.";
  return `Em relação ao período anterior: ${moved.map((n) => `${n.label.toLowerCase()} ${signed(n.delta!)}`).join(", ")}.`;
}

export type FormatRow = { type: string; label: string; posts: number; interactions: number; avgReach: number };

export function formatRows(periodMedia: MediaInsight[]): FormatRow[] {
  const groups = new Map<string, MediaInsight[]>();
  for (const m of periodMedia) {
    const type = m.content_type ?? "outro";
    groups.set(type, [...(groups.get(type) ?? []), m]);
  }
  return [...groups]
    .map(([type, items]) => ({
      type,
      label: FORMAT_LABELS[type] ?? type,
      posts: items.length,
      interactions: items.reduce((sum, m) => sum + interactionsOf(m), 0),
      avgReach: Math.round(items.reduce((sum, m) => sum + (m.reach ?? 0), 0) / items.length),
    }))
    .sort((a, b) => b.interactions - a.interactions);
}

export function highlights(periodMedia: MediaInsight[]) {
  const top = periodMedia
    .filter((m) => m.content_type !== "story" && m.reach !== null)
    .sort((a, b) => b.reach! - a.reach!)
    .slice(0, 3);
  const most = (pick: (m: MediaInsight) => number | null) => {
    const best = [...top].sort((a, b) => (pick(b) ?? 0) - (pick(a) ?? 0))[0];
    return best && (pick(best) ?? 0) > 0 ? best.ig_media_id : null;
  };
  const shared = most((m) => m.shares);
  const talked = most((m) => m.comments);
  return top.map((m, i) => {
    const why = [
      i === 0 ? "Foi o que mais alcançou pessoas no período." : "",
      m.ig_media_id === shared ? "Foi o mais compartilhado entre os destaques." : "",
      m.ig_media_id === talked ? "Foi o que mais gerou comentários entre os destaques." : "",
    ].filter(Boolean).join(" ");
    return { media: m, title: snippet(m.caption), why: why || "Ficou entre os que mais alcançaram pessoas." };
  });
}

export function audienceBlocks(audience: Audience) {
  const gender = toPercentList(audience?.gender).map((g) => ({ label: GENDER_LABELS[g.label] ?? g.label, pct: g.pct }));
  const ages = sortAges(toPercentList(audience?.age)).map((a) => ({ label: a.label, pct: a.pct }));
  const cities = toPercentList(audience?.city, 5).map((c) => ({ label: c.label.split(",")[0], pct: c.pct }));
  return gender.length || ages.length || cities.length ? { gender, ages, cities } : null;
}

/** Comparar formatos pede uma amostra mínima; com um post só a média é o próprio post. */
const MIN_POSTS = 3;

export function conclusions(numbers: DeckNumber[], periodMedia: MediaInsight[], ideas: string[]) {
  const compared = formatRows(periodMedia)
    .filter((f) => f.type !== "story" && f.posts >= MIN_POSTS)
    .sort((a, b) => b.avgReach - a.avgReach);
  const best = compared[0];
  const worst = compared.length > 1 ? compared[compared.length - 1] : null;
  const top = highlights(periodMedia)[0];

  const worked = [
    best ? `${best.label} foram o formato que mais alcançou: ${int(best.avgReach)} pessoas por post, em média.` : "",
    top ? `O conteúdo de maior destaque chegou a ${int(top.media.reach!)} pessoas.` : "",
    ...numbers.filter((n) => (n.delta ?? 0) >= 1).slice(0, 2).map((n) => `${n.label} subiu ${signed(n.delta!)}.`),
  ].filter(Boolean);
  const improve = [
    ...numbers.filter((n) => (n.delta ?? 0) <= -1).slice(0, 2).map((n) => `Recuperar ${n.label.toLowerCase()} (${signed(n.delta!)}).`),
    worst ? `Testar novas capas e aberturas em ${worst.label.toLowerCase()} (${int(worst.avgReach)} pessoas por post).` : "",
    "Levar mais pessoas do conteúdo até o link da bio.",
    "Buscar mais conversa com o público.",
  ].filter(Boolean).slice(0, 3);
  const next = ideas.length
    ? ideas.slice(0, 3)
    : [
        best ? `Manter ${best.label.toLowerCase()} no calendário.` : "Manter a frequência de publicações.",
        "Fazer perguntas nos stories.",
        "Colocar uma chamada clara para o link da bio.",
      ];
  return { worked: worked.join("\n\n"), improve: improve.join("\n\n"), next: next.join("\n\n") };
}
