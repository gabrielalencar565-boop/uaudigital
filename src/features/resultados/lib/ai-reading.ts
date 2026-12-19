// Formato da leitura feita pela IA (função content-insights) e como ela vira itens da tela.
import type { MediaInsight } from "../hooks/use-resultados";
import type { Priority } from "./insights";

export type AiReading = {
  diagnostico: string;
  classificacao: { id: string; familia: string }[];
  posts: { id: string; leitura: string; proximo: string }[];
  plano: { prioridade: Priority; titulo: string; porque: string; passos: string[]; meta: string }[];
  ideias: { titulo: string; formato: string; familia: string; gancho: string; roteiro: string[]; chamada: string; objetivo: string; inspirado_em: string }[];
};

/** Um parágrafo por frase: o diagnóstico chega em um bloco só, cansativo de ler. */
export function paragraphs(text: string): string[] {
  return text.replace(/([.!?])\s+(?=\p{Lu})/gu, "$1\n").split("\n").map((line) => line.trim()).filter(Boolean);
}

/** Alcance do meio entre os posts analisados: acima dele o post é "melhor", abaixo é "mais fraco". */
export function medianReach(reading: AiReading, media: MediaInsight[]): number {
  const analyzed = new Set((reading.classificacao ?? []).map((c) => c.id));
  const values = media.filter((m) => analyzed.has(m.ig_media_id) && m.reach !== null).map((m) => m.reach!).sort((a, b) => a - b);
  const half = Math.floor(values.length / 2);
  if (values.length === 0) return 0;
  return values.length % 2 ? values[half] : (values[half - 1] + values[half]) / 2;
}

const PLAN_ORDER: Record<Priority, number> = { alta: 0, media: 1, testar: 2 };

/** O plano na ordem de fazer: primeiro o que a IA marcou como alta. */
export function planItems(reading: AiReading) {
  return (reading.plano ?? [])
    .map((item, i) => ({ ...item, id: `ia-plano-${i}` }))
    .sort((a, b) => PLAN_ORDER[a.prioridade] - PLAN_ORDER[b.prioridade]);
}

/** As ideias, cada uma com o post que a inspirou (quando a IA apontou um). */
export function ideaItems(reading: AiReading, media: MediaInsight[]) {
  const byId = new Map(media.map((m) => [m.ig_media_id, m]));
  return (reading.ideias ?? []).map((idea, i) => ({ ...idea, id: `ia-ideia-${i}`, source: byId.get(idea.inspirado_em) }));
}

/** "Cena 2 (3 a 7s): texto" vira tempo + texto: a tela já numera as cenas. */
export function sceneParts(step: string): { time: string | null; text: string } {
  const match = step.match(/^\s*(?:cena|slide)\s*\d+\s*(?:\(([^)]*)\))?\s*[:\-–]\s*/i);
  return match ? { time: match[1] ?? null, text: step.slice(match[0].length) } : { time: null, text: step };
}

export type FamilyStats = { familia: string; posts: number; reach: number; sharesPerThousand: number; savesPerThousand: number; items: MediaInsight[] };

// As médias são calculadas aqui, a partir dos posts: da IA vem só a classificação.
export function familyStats(reading: AiReading, media: MediaInsight[]): FamilyStats[] {
  const family = new Map((reading.classificacao ?? []).map((c) => [c.id, c.familia]));
  const groups = new Map<string, MediaInsight[]>();
  for (const m of media) {
    const name = family.get(m.ig_media_id);
    if (!name || m.reach === null) continue;
    groups.set(name, [...(groups.get(name) ?? []), m]);
  }
  const total = (items: MediaInsight[], pick: (m: MediaInsight) => number | null) => items.reduce((sum, m) => sum + (pick(m) ?? 0), 0);
  return [...groups]
    .map(([familia, items]) => {
      const reach = total(items, (m) => m.reach);
      return {
        familia,
        items,
        posts: items.length,
        reach: Math.round(reach / items.length),
        sharesPerThousand: reach ? (total(items, (m) => m.shares) / reach) * 1000 : 0,
        savesPerThousand: reach ? (total(items, (m) => m.saves) / reach) * 1000 : 0,
      };
    })
    .sort((a, b) => b.reach - a.reach);
}
