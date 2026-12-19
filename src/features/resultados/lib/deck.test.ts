import { describe, expect, it } from "vitest";

import { audienceBlocks, conclusions, formatRows, highlights, monthTitle, numbersNote, periodText } from "./deck";
import type { DateRange, MediaInsight } from "./report-metrics";

const range: DateRange = { from: "2026-10-27", to: "2026-11-27", days: 32, label: "", phrase: "" };
const post = (id: string, content_type: string, reach: number, extra: Partial<MediaInsight> = {}) =>
  ({ ig_media_id: id, content_type, reach, likes: 10, comments: 0, saves: 0, shares: 0, total_interactions: null, caption: id, ...extra }) as MediaInsight;

const media = [
  post("a", "reel", 900, { comments: 5 }),
  post("b", "reel", 600, { shares: 7 }),
  post("c", "reel", 300),
  post("d", "carrossel", 100),
  post("s", "story", 5000),
];

describe("apresentação do cliente", () => {
  it("usa o mês do fim do período", () => {
    expect(monthTitle(range)).toBe("Novembro");
    expect(periodText(range)).toBe("27 de outubro a 27 de novembro");
  });

  it("soma interações por formato", () => {
    expect(formatRows(media).map((f) => [f.type, f.posts, f.interactions, f.avgReach])).toEqual([
      ["reel", 3, 42, 600],
      ["carrossel", 1, 10, 100],
      ["story", 1, 10, 5000],
    ]);
  });

  it("escolhe os destaques sem stories e diz por quê", () => {
    const top = highlights(media);
    expect(top.map((h) => h.media.ig_media_id)).toEqual(["a", "b", "c"]);
    expect(top[0].why).toContain("mais alcançou");
    expect(top[0].why).toContain("comentários");
    expect(top[1].why).toContain("compartilhado");
  });

  it("fala da variação só quando há comparação", () => {
    expect(numbersNote([{ label: "Alcance", value: 1, delta: null }])).toContain("Ainda não há");
    expect(numbersNote([{ label: "Alcance", value: 1, delta: -89.4 }])).toBe("Em relação ao período anterior: alcance -89%.");
  });

  it("não compara formato com amostra pequena e usa as ideias como próximos passos", () => {
    const out = conclusions([{ label: "Alcance", value: 1, delta: 12 }], media, ["Ideia 1", "Ideia 2"]);
    expect(out.worked).toContain("Reels foram o formato");
    expect(out.worked).toContain("Alcance subiu +12%.");
    expect(out.improve).not.toContain("carrosséis");
    expect(out.next).toBe("Ideia 1\n\nIdeia 2");
  });

  it("esconde o público quando não há dados", () => {
    expect(audienceBlocks(null)).toBeNull();
    expect(audienceBlocks({ gender: { F: 3, M: 1 }, age: null, city: { "Goiânia, Goiás": 2 }, country: null })?.cities[0].label).toBe("Goiânia");
  });
});
