import { describe, expect, it } from "vitest";
import { weekPlan } from "./week-plan";
import type { Goal } from "./month-plan";
import type { MediaInsight, MetricSnapshot } from "@/features/resultados/lib/report-metrics";

const post = (content_type: string, reach: number, day: string, caption = "Creme dental") =>
  ({ ig_media_id: `${content_type}-${day}`, content_type, reach, caption, posted_at: `2026-12-${day}T15:00:00Z` }) as MediaInsight;
const goal = (key: Goal["key"], target: number, current: number, status: Goal["status"] = "atras"): Goal =>
  ({ key, role: null, label: key, target, current, status, pace: 0.7 });
const media = [post("reel", 1500, "02"), post("reel", 400, "05"), post("carrossel", 200, "08"), post("carrossel", 100, "10")];
const base = { month: "2026-12-01", todayKey: "2026-12-23", cut: 1000, media, snapshots: [] as MetricSnapshot[] };

describe("weekPlan", () => {
  it("dá três dicas e avisa quando a meta não cabe no prazo", () => {
    const { summary, tips } = weekPlan({ ...base, goals: [goal("posts_fortes", 5, 1)] });
    expect(summary).toBe("Ainda não saiu nada nos últimos 7 dias.");
    expect(tips).toHaveLength(3);
    expect(tips[0].ask).toBe("Vale soltar 3 Reels essa semana");
    expect(tips[0].why).toContain("Pra bater os 4 que faltam seriam uns 8, e não dá tempo em 8 dias.");
    expect(tips[1].ask).toBe("Dá pra gravar outro nessa pegada: “Creme dental”");
  });

  it("usa o destaque da semana como assunto", () => {
    const { summary, tips } = weekPlan({ ...base, goals: [], media: [...media, post("reel", 900, "20", "Aparelho invisível")] });
    expect(summary).toBe("Semana boa: saiu 1 post e ele chegou a 900 contas, acima do normal do perfil (400).");
    expect(tips[1].ask).toBe("“Aparelho invisível” foi bem: dá pra fazer uma continuação");
  });

  it("pede stories quando faltam cliques, com o assunto do melhor dia", () => {
    const snapshots = [{ snapshot_date: "2026-12-03", profile_link_taps: 9 }] as MetricSnapshot[];
    const { tips } = weekPlan({ ...base, snapshots, goals: [goal("cliques", 30, 10)] });
    expect(tips[2].ask).toBe("Coloca o link da bio em 3 stories essa semana");
    expect(tips[2].why).toBe("Ainda faltam 20 cliques, uns 2,5 por dia. Puxa o assunto de “Creme dental”, que saiu no dia em que mais gente clicou.");
  });

  it("continua dando dicas sem nenhum post", () => {
    const { tips } = weekPlan({ ...base, media: [], goals: [] });
    expect(tips.map((t) => t.ask)).toEqual(["Vale soltar 3 Reels essa semana", "Coloca um story com o link da bio"]);
  });
});
