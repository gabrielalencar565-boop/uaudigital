import { describe, expect, it } from "vitest";

import type { MediaInsight } from "../hooks/use-resultados";
import { familyStats, ideaItems, medianReach, paragraphs, planItems, sceneParts, type AiReading } from "./ai-reading";

const post = (id: string, reach: number, shares: number) =>
  ({ ig_media_id: id, reach, shares, saves: 0, permalink: `https://instagram.com/p/${id}`, thumbnail_url: null, content_type: "reel" }) as MediaInsight;

const reading: AiReading = {
  diagnostico: "",
  classificacao: [{ id: "a", familia: "meme/trend" }, { id: "b", familia: "meme/trend" }, { id: "c", familia: "educativo" }],
  posts: [],
  plano: [{ prioridade: "alta", titulo: "T", porque: "P", passos: ["um", "dois"], meta: "10 envios" }],
  ideias: [{ titulo: "I", formato: "Reel", familia: "bastidores", gancho: "G", roteiro: ["cena"], chamada: "C", objetivo: "alcance", inspirado_em: "a" }],
};

describe("leitura da IA", () => {
  it("tira a numeração repetida das cenas e guarda o tempo", () => {
    expect(sceneParts("Cena 1 (0 a 3s): O ring light.")).toEqual({ time: "0 a 3s", text: "O ring light." });
    expect(sceneParts("Slide 2: Passo 1 - Definição")).toEqual({ time: null, text: "Passo 1 - Definição" });
    expect(sceneParts("Corta para o cliente.")).toEqual({ time: null, text: "Corta para o cliente." });
  });

  it("calcula o alcance do meio só com os posts analisados", () => {
    const media = [post("a", 1000, 0), post("b", 2000, 0), post("c", 400, 0), post("fora", 9999, 0)];
    expect(medianReach(reading, media)).toBe(1000);
    expect(medianReach(reading, [])).toBe(0);
  });

  it("separa o diagnóstico em parágrafos sem quebrar números", () => {
    expect(paragraphs("Passou de 1.500 contas. Só 4,4 de cada 100 clicam. É pouco?\nSim.")).toEqual([
      "Passou de 1.500 contas.",
      "Só 4,4 de cada 100 clicam.",
      "É pouco?",
      "Sim.",
    ]);
  });

  const media = [post("a", 2000, 4), post("b", 1000, 2), post("c", 400, 4), post("sem-familia", 9000, 0)];

  it("calcula as médias por família a partir dos posts", () => {
    const stats = familyStats(reading, media);
    expect(stats.map((s) => [s.familia, s.posts, s.reach])).toEqual([["meme/trend", 2, 1500], ["educativo", 1, 400]]);
    expect(stats[0].sharesPerThousand).toBeCloseTo(2);
    expect(stats[0].items.map((m) => m.ig_media_id).sort()).toEqual(["a", "b"]);
    expect(stats[1].sharesPerThousand).toBeCloseTo(10);
  });

  it("vira plano e ideias com passos e link do post que inspirou", () => {
    expect(planItems(reading)[0]).toMatchObject({ id: "ia-plano-0", passos: ["um", "dois"], meta: "10 envios" });
    const [idea] = ideaItems(reading, media);
    expect(idea.source?.permalink).toBe("https://instagram.com/p/a");
    expect(ideaItems({ ...reading, ideias: [{ ...reading.ideias[0], inspirado_em: "" }] }, media)[0].source).toBeUndefined();
  });
});
