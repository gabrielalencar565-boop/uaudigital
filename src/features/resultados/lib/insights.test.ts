import { describe, expect, it } from "vitest";
import { buildInsights } from "./insights";
import type { DateRange, MediaInsight, Summary } from "./report-metrics";

const range: DateRange = { from: "2026-11-20", to: "2026-12-19", days: 30, label: "", phrase: "" };

const metric = (value: number, delta: number | null = null, days = 30) => ({ value, delta, days });
const summary = (over: Partial<Summary> = {}): Summary => ({
  reach: metric(17693),
  views: metric(37278),
  profileViews: metric(239),
  linkTaps: metric(0),
  followers: 1000,
  newFollowers: 43,
  newFollowersDelta: null,
  ...over,
});

const post = (id: string, content_type: string, reach: number): MediaInsight => ({
  ig_media_id: id, content_type, reach, posted_at: "2026-12-01T18:00:00Z", permalink: null, thumbnail_url: null,
  caption: "Clareamento dental", likes: 0, comments: 0, saves: 0, shares: 0, total_interactions: 0,
});

const run = (s: Summary, media: MediaInsight[] = []) => buildInsights({ range, summary: s, periodMedia: media, allMedia: media });

describe("buildInsights", () => {
  it("marca o link como travado quando há visitas e nenhum clique", () => {
    const out = run(summary());
    expect(out.steps.map((s) => s.status)).toEqual(["ok", "atencao", "travado"]);
    expect(out.actions[0]).toMatchObject({ id: "link-zero", priority: "alta" });
    expect(out.headline).toContain("não está levando ninguém");
  });

  it("não acusa o link quando a métrica não chegou", () => {
    const out = run(summary({ linkTaps: metric(0, null, 0) }));
    expect(out.steps[2]).toMatchObject({ value: null, status: "semdado" });
    expect(out.actions.some((a) => a.id.startsWith("link"))).toBe(false);
  });

  it("coloca a queda de alcance como prioridade alta", () => {
    const out = run(summary({ reach: metric(5000, -40), profileViews: metric(300), linkTaps: metric(30) }));
    expect(out.actions.find((a) => a.id === "alcance-caiu")?.priority).toBe("alta");
    expect(out.steps[0].status).toBe("atencao");
  });

  it("só compara formatos com pelo menos dois posts cada", () => {
    const out = run(summary(), [post("1", "reel", 900), post("2", "reel", 1100), post("3", "carrossel", 9000)]);
    expect(out.actions.some((a) => a.id === "formato")).toBe(false);
    const withTwo = run(summary(), [post("1", "reel", 900), post("2", "reel", 1100), post("3", "carrossel", 200), post("4", "carrossel", 300)]);
    expect(withTwo.actions.find((a) => a.id === "formato")?.title).toBe("Fazer mais Reels");
  });

  it("separa melhores e mais fracos, sem julgar post recém-publicado nem story", () => {
    const fresh = { ...post("novo", "reel", 7), posted_at: "2026-12-18T12:00:00Z" };
    const out = run(summary(), [post("a", "reel", 7000), post("b", "reel", 1500), post("c", "carrossel", 300), post("d", "carrossel", 90), post("s", "story", 1), fresh]);
    expect(out.highlights.best.map((p) => p.id)).toEqual(["a", "b"]);
    expect(out.highlights.weak.map((p) => p.id)).toEqual(["d", "c"]);
  });

  it("ordena por prioridade e avisa quando não há dados", () => {
    const out = run(summary(), [post("1", "reel", 900), post("2", "reel", 800)]);
    const order = out.actions.map((a) => a.priority);
    expect(order).toEqual([...order].sort((a, b) => ["alta", "media", "testar"].indexOf(a) - ["alta", "media", "testar"].indexOf(b)));
    const empty = run(summary({ reach: metric(0, null, 0), profileViews: metric(0, null, 0), linkTaps: metric(0, null, 0), newFollowers: null }));
    expect(empty.hasData).toBe(false);
    expect(empty.actions).toEqual([]);
  });
});
