// Apoio para montar o plano: o que aconteceu nos últimos 30 dias e ideias tiradas dos próprios posts.
import { snippet } from "@/features/resultados/lib/insights";
import { FORMAT_LABELS, dayKey, postsInWindow, type MediaInsight } from "@/features/resultados/lib/report-metrics";

export type PlanIdea = { id: string; title: string; why: string; delivery: string; quantity: number };

const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const sharesAndSaves = (m: MediaInsight) => (m.shares ?? 0) + (m.saves ?? 0);

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const feed = (media: MediaInsight[], from: string, to: string) => postsInWindow(media, from, to).filter((m) => m.content_type !== "story");

/** Últimos 30 dias contra os 30 anteriores, pelos posts (o Instagram não guarda os números da conta tão para trás). */
export function reviewLastPeriod(media: MediaInsight[]) {
  const now = feed(media, dayKey(29), dayKey(0));
  const before = feed(media, dayKey(59), dayKey(30));
  const reachOf = (posts: MediaInsight[]) => posts.map((m) => m.reach ?? 0).filter((r) => r > 0);
  const typical = reachOf(now).length ? Math.round(median(reachOf(now))) : null;
  // com menos de 3 posts de um dos lados, a comparação enganaria
  const change = reachOf(now).length >= 3 && reachOf(before).length >= 3 ? Math.round((median(reachOf(now)) / median(reachOf(before)) - 1) * 100) : null;

  const byFormat = new Map<string, number[]>();
  for (const m of now) if (m.reach) byFormat.set(m.content_type ?? "outro", [...(byFormat.get(m.content_type ?? "outro") ?? []), m.reach]);
  const formats = [...byFormat]
    .map(([type, reaches]) => ({ label: FORMAT_LABELS[type] ?? "Outros", posts: reaches.length, average: reaches.reduce((a, b) => a + b, 0) / reaches.length }))
    .sort((a, b) => b.average - a.average);

  const top = [...now].sort((a, b) => (b.reach ?? 0) - (a.reach ?? 0))[0];
  const shared = [...now].sort((a, b) => sharesAndSaves(b) - sharesAndSaves(a))[0];

  const ideas: PlanIdea[] = [];
  if (formats.length > 1) {
    const [best, next] = formats;
    ideas.push({ id: "formato", title: `Puxar mais ${best.label}`, why: `média de ${int(best.average)} contas por post, contra ${int(next.average)} em ${next.label}`, delivery: best.label, quantity: 4 });
  }
  if (top?.reach) ideas.push({ id: "continuar", title: "Fazer a continuação do post que mais alcançou", why: `“${snippet(top.caption)}” chegou a ${int(top.reach)} contas`, delivery: `Continuação de: ${snippet(top.caption)}`, quantity: 1 });
  if (shared && sharesAndSaves(shared) > 0 && shared !== top) {
    ideas.push({ id: "salvar", title: "Repetir o que as pessoas salvam e enviam", why: `“${snippet(shared.caption)}” teve ${int(sharesAndSaves(shared))} salvos e envios`, delivery: `Conteúdo na linha de: ${snippet(shared.caption)}`, quantity: 1 });
  }
  if (now.length > 0 && now.length < 8) ideas.push({ id: "frequencia", title: "Publicar com mais frequência", why: `foram ${now.length} posts em 30 dias`, delivery: "Publicações no mês", quantity: 8 });

  return { posts: now.length, typical, change, ideas };
}
