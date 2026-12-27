// Dicas do Meu Painel: como foi a semana e o que fazer agora. Sai só dos números do relatório e dos posts anteriores.
import { snippet } from "@/features/resultados/lib/insights";
import type { MediaInsight, MetricSnapshot } from "@/features/resultados/lib/report-metrics";
import type { Goal } from "./month-plan";

const spDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
const dayOf = (m: MediaInsight) => (m.posted_at ? spDay.format(new Date(m.posted_at)) : "");
const daysBefore = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const int = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: n < 10 ? 1 : 0 });
const about = (m: MediaInsight) => `“${snippet(m.caption)}”`;

const FORMATS: Record<string, [string, string]> = { reel: ["Reels", "Reels"], carrossel: ["carrossel", "carrosséis"], foto: ["foto", "fotos"] };
const formatName = (type: string, n = 1) => FORMATS[type][n === 1 ? 0 : 1];
const feed = (media: MediaInsight[]) => media.filter((m) => m.content_type !== "story" && m.posted_at);

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** Posts com alcance dos últimos 60 dias, separados por formato. */
function byFormat(media: MediaInsight[], todayKey: string) {
  const since = daysBefore(todayKey, 60);
  const groups = new Map<string, number[]>();
  for (const m of feed(media)) {
    if (dayOf(m) < since || !m.reach || !FORMATS[m.content_type ?? ""]) continue;
    groups.set(m.content_type!, [...(groups.get(m.content_type!) ?? []), m.reach]);
  }
  return [...groups.entries()];
}

const WEEKDAYS = ["no domingo", "na segunda", "na terça", "na quarta", "na quinta", "na sexta", "no sábado"];
const spWeekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short" });
const spHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" });
const weekdayOf = (m: MediaInsight) => WEEKDAYS[["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(spWeekday.format(new Date(m.posted_at!)))];
const periodOf = (m: MediaInsight) => {
  const hour = Number(spHour.format(new Date(m.posted_at!)));
  return hour < 12 ? "de manhã" : hour < 18 ? "à tarde" : "à noite";
};

/** O dia ou horário em que os posts costumam ir bem acima do normal (no mínimo 3 posts para valer). */
function bestTime(posts: MediaInsight[]) {
  if (posts.length < 6) return null;
  const usual = median(posts.map((m) => m.reach!));
  for (const label of [(m: MediaInsight) => `${weekdayOf(m)} ${periodOf(m)}`, weekdayOf, periodOf]) {
    const groups = new Map<string, number[]>();
    for (const m of posts) groups.set(label(m), [...(groups.get(label(m)) ?? []), m.reach!]);
    const [best] = [...groups.entries()].filter(([, reach]) => reach.length >= 3).map(([when, reach]) => ({ when, reach: median(reach) })).sort((a, b) => b.reach - a.reach);
    if (best && best.reach >= usual * 1.25) return { ...best, usual };
  }
  return null;
}

/** O dia do mês com mais cliques no link e o post que saiu nele (ou na véspera). */
function bestClickDay(month: string, snapshots: MetricSnapshot[], media: MediaInsight[]) {
  const best = snapshots
    .filter((s) => s.snapshot_date.slice(0, 7) === month.slice(0, 7) && (s.profile_link_taps ?? 0) > 0)
    .sort((a, b) => b.profile_link_taps! - a.profile_link_taps!)[0];
  if (!best) return null;
  const days = [best.snapshot_date, daysBefore(best.snapshot_date, 1)];
  return feed(media).filter((m) => m.caption && days.includes(dayOf(m))).sort((a, b) => (b.reach ?? 0) - (a.reach ?? 0))[0] ?? null;
}

/** A dica, em linguagem de conversa, e o motivo, com o post que serve de modelo quando há um. */
export type WeekTip = { ask: string; why: string; url?: string; thumb?: string };
const model = (m: MediaInsight) => ({ url: m.permalink ?? undefined, thumb: m.thumbnail_url ?? undefined });

/** Resumo dos últimos 7 dias e três dicas: o quanto publicar, sobre o quê e o que puxa a meta. */
export function weekPlan({ goals, month, todayKey, cut, snapshots, media }: {
  goals: Goal[]; month: string; todayKey: string; cut: number; snapshots: MetricSnapshot[]; media: MediaInsight[];
}): { summary: string; tips: WeekTip[] } {
  const days = new Date(Number(todayKey.slice(0, 4)), Number(todayKey.slice(5, 7)), 0).getDate();
  const daysLeft = Math.max(1, days - Number(todayKey.slice(8, 10)));

  const recent = feed(media).filter((m) => dayOf(m) >= daysBefore(todayKey, 90) && (m.reach ?? 0) > 0);
  const usual = median(recent.map((m) => m.reach!));
  const week = feed(media).filter((m) => dayOf(m) >= daysBefore(todayKey, 6));
  const weekBest = week.filter((m) => m.reach).sort((a, b) => b.reach! - a.reach!)[0];

  let summary = "Ainda não saiu nada nos últimos 7 dias.";
  if (week.length) {
    const count = week.length === 1 ? "saiu 1 post" : `saíram ${week.length} posts`;
    if (!weekBest) summary = `Nos últimos 7 dias ${count}, ainda sem números de alcance.`;
    else {
      const reached = week.length === 1 ? "e ele chegou a" : "e o melhor chegou a";
      const [mood, note] = !usual
        ? ["Nos últimos 7 dias", ""]
        : weekBest.reach! >= usual * 1.25 ? ["Semana boa:", `, acima do normal do perfil (${int(usual)})`]
        : weekBest.reach! <= usual * 0.75 ? ["Semana fraca:", `, abaixo do normal do perfil (${int(usual)})`]
        : ["Semana dentro do normal:", ""];
      summary = `${mood} ${count} ${reached} ${int(weekBest.reach!)} contas${note}.`;
    }
  }

  const open = (key: Goal["key"]) => goals.find((g) => g.key === key && g.current !== null && g.current < g.target);
  const strong = open("posts_fortes");
  const clicks = open("cliques");

  // 1. quanto publicar, no formato que mais ajuda a meta
  const formats = byFormat(media, todayKey);
  const passing = strong
    ? formats.map(([type, reach]) => ({ type, total: reach.length, hits: reach.filter((r) => r >= cut).length })).filter((f) => f.hits > 0).sort((a, b) => b.hits / b.total - a.hits / a.total || b.hits - a.hits)[0]
    : undefined;
  const widest = formats.filter(([, reach]) => reach.length >= 2).map(([type, reach]) => ({ type, reach: median(reach) })).sort((a, b) => b.reach - a.reach)[0];
  const format = passing?.type ?? widest?.type ?? "reel";
  const amount = Math.min(3, Math.max(1, Math.floor(Math.min(daysLeft, 7) / 2)));

  let why = "Assim o perfil não esfria até o fim do mês.";
  if (strong && passing) {
    const missing = strong.target - strong.current!;
    const needed = Math.ceil(missing / (passing.hits / passing.total));
    why = `É o que mais tem passado de ${int(cut)} contas aqui (${passing.hits} dos últimos ${passing.total}). `;
    why += needed > Math.floor(daysLeft / 2)
      ? `Pra bater os ${int(missing)} que faltam seriam uns ${needed}, e não dá tempo em ${daysLeft} dias. O foco é chegar o mais perto que der.`
      : `${missing === 1 ? "Falta só 1 post forte" : `Ainda faltam ${int(missing)} posts fortes`}.`;
  } else if (widest) {
    why = `É o formato que mais alcança nesse perfil, umas ${int(widest.reach)} contas por post.`;
  }
  const time = bestTime(recent);
  if (time) why += ` Se der, poste ${time.when}, que costuma render mais (${int(time.reach)} contas, contra ${int(time.usual)}).`;
  const tips: WeekTip[] = [{ ask: `Vale soltar ${amount} ${formatName(format, amount)} essa semana`, why }];

  // 2. sobre o quê: o destaque da semana, ou o que mais alcançou antes
  const hit = week.filter((m) => m.caption && usual && (m.reach ?? 0) >= usual * 1.5).sort((a, b) => b.reach! - a.reach!)[0];
  const top = hit ?? recent.filter((m) => m.caption).sort((a, b) => b.reach! - a.reach!)[0];
  if (top) {
    const times = usual ? top.reach! / usual : 0;
    tips.push(hit
      ? { ask: `${about(top)} foi bem: dá pra fazer uma continuação`, why: `Foi o destaque da semana, com ${int(top.reach!)} contas. Um post normal aqui fica em ${int(usual)}.`, ...model(top) }
      : { ask: `Dá pra gravar outro nessa pegada: ${about(top)}`, why: `É o que mais deu alcance nos últimos 3 meses: ${int(top.reach!)} contas${times >= 1.5 ? `, ${int(times)} vezes um post normal` : ""}.`, ...model(top) });
  }

  // 3. o que puxa a meta: cliques no link, ou um conteúdo que as pessoas mandam a alguém
  const shared = recent.filter((m) => m.caption && m !== top && (m.shares ?? 0) >= 3).sort((a, b) => b.shares! - a.shares!)[0];
  if (clicks) {
    const onTrack = clicks.status === "no_ritmo";
    const missing = clicks.target - clicks.current!;
    const stories = onTrack ? 1 : Math.min(3, Math.ceil(Math.min(daysLeft, 7) / 2));
    const subject = bestClickDay(month, snapshots, media);
    const count = missing === 1 ? "1 clique" : `${int(missing)} cliques`;
    tips.push({
      ask: stories === 1 ? "Coloca um story com o link da bio" : `Coloca o link da bio em ${stories} stories essa semana`,
      why: `${onTrack ? `Os cliques estão no ritmo, ${missing === 1 ? "falta" : "faltam"} só ${int(missing)}.` : `Ainda ${missing === 1 ? "falta" : "faltam"} ${count}, uns ${int(missing / daysLeft)} por dia.`}${subject ? ` Puxa o assunto de ${about(subject)}, que saiu no dia em que mais gente clicou.` : ""}`,
      ...(subject ? model(subject) : {}),
    });
  } else if (shared) {
    tips.push({ ask: "Faz um conteúdo que a pessoa queira mandar pra alguém", why: `Tipo ${about(shared)}, que foi enviado ${int(shared.shares!)} vezes. Quando compartilham, o post chega em gente nova.`, ...model(shared) });
  } else {
    tips.push({ ask: "Coloca um story com o link da bio", why: "É o jeito mais fácil de quem viu o conteúdo chegar no cliente." });
  }

  return { summary, tips };
}
