import { describe, expect, it } from "vitest";
import { topContent, type GalleryPost } from "./success-gallery";

const post = (id: string, views: number, posted_at: string, content_type = "reel", views_prev: number | null = null) =>
  ({ ig_media_id: id, views, views_prev, posted_at, content_type }) as GalleryPost;

describe("topContent", () => {
  it("traz os maiores do mês, no horário de São Paulo, sem stories", () => {
    const posts = [
      post("menor", 100, "2026-12-10T15:00:00Z"),
      post("maior", 900, "2026-12-05T15:00:00Z"),
      post("story", 5000, "2026-12-05T15:00:00Z", "story"),
      post("novembro", 7000, "2026-12-01T01:00:00Z"),
    ];
    expect(topContent(posts, "2026-12").map((p) => p.ig_media_id)).toEqual(["maior", "menor"]);
  });

  it("marca quem subiu, desceu, entrou ou ficou no lugar", () => {
    const day = "2026-12-05T15:00:00Z";
    const posts = [
      post("subiu", 900, day, "reel", 100),
      post("desceu", 800, day, "reel", 500),
      post("novo", 700, day),
      post("igual", 50, day, "reel", 40),
      post("fora", 10, day, "reel", 60),
    ];
    expect(topContent(posts, "2026-12").map((p) => [p.ig_media_id, p.was, p.move])).toEqual([
      ["subiu", 2, "up"], ["desceu", 1, "down"], ["novo", null, "up"], ["igual", 4, null], ["fora", 3, "down"],
    ]);
  });
});
