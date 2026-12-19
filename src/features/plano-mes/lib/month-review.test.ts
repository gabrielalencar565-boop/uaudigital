import { describe, expect, it } from "vitest";

import { dayKey, type MediaInsight } from "@/features/resultados/lib/report-metrics";
import { reviewLastPeriod } from "./month-review";

const post = (daysAgo: number, type: string, reach: number, saves = 0) =>
  ({ ig_media_id: `${daysAgo}-${reach}`, content_type: type, posted_at: `${dayKey(daysAgo)}T15:00:00Z`, reach, saves, shares: 0, caption: `post ${reach}` }) as MediaInsight;

describe("apoio do plano", () => {
  it("compara com os 30 dias anteriores e tira ideias dos posts", () => {
    const media = [post(2, "reel", 900), post(5, "reel", 700), post(8, "carrossel", 200, 9), post(35, "reel", 500), post(40, "reel", 400), post(45, "reel", 300)];
    const review = reviewLastPeriod(media);

    expect(review).toMatchObject({ posts: 3, typical: 700, change: 75 });
    expect(review.ideas.map((i) => i.id)).toEqual(["formato", "continuar", "salvar", "frequencia"]);
    expect(review.ideas[0]).toMatchObject({ delivery: "Reels", quantity: 4 });
  });

  it("sem posts não compara nem inventa ideia", () => {
    expect(reviewLastPeriod([])).toEqual({ posts: 0, typical: null, change: null, ideas: [] });
  });
});
