import { describe, expect, it } from "vitest";
import { planFeedCrops, renderUrl } from "../../../../supabase/functions/instagram-publish/feed-fit";

const ratio = (c: { width: number; height: number } | null) => (c ? c.width / c.height : 0);

describe("enquadramento automático do feed", () => {
  it("recorta a foto 2:3 que cancelava a publicação para 4:5", () => {
    expect(planFeedCrops("foto", [{ w: 1365, h: 2048 }])).toEqual([{ width: 1080, height: 1350 }]);
  });

  it("não mexe no que o feed já aceita", () => {
    expect(planFeedCrops("post", [{ w: 1080, h: 1350 }])).toEqual([null]);
    expect(planFeedCrops("foto", [{ w: 1000, h: 1000 }])).toEqual([null]);
    expect(planFeedCrops("foto", [{ w: 1920, h: 1005 }])).toEqual([null]);
  });

  it("foto larga demais vai só até 1.91:1", () => {
    const [crop] = planFeedCrops("foto", [{ w: 3000, h: 1000 }]);
    expect(ratio(crop)).toBeCloseTo(1.91, 2);
  });

  it("nunca pede uma imagem maior que a original", () => {
    const [crop] = planFeedCrops("foto", [{ w: 389, h: 700 }]);
    expect(crop).toEqual({ width: 389, height: 486 });
  });

  it("no carrossel, iguala as páginas à primeira", () => {
    const crops = planFeedCrops("carrossel", [{ w: 1080, h: 1350 }, { w: 1080, h: 1350 }, { w: 1200, h: 1600 }, null]);
    expect(crops).toEqual([null, null, { width: 1080, height: 1350 }, null]);
  });

  it("primeira página fora do limite leva o carrossel para 4:5", () => {
    const crops = planFeedCrops("carrossel", [{ w: 1200, h: 1600 }, { w: 1080, h: 1350 }]);
    expect(crops).toEqual([{ width: 1080, height: 1350 }, null]);
  });

  it("story e reel ficam como estão", () => {
    expect(planFeedCrops("story", [{ w: 100, h: 900 }])).toEqual([null]);
    expect(planFeedCrops("reel", [{ w: 100, h: 900 }])).toEqual([null]);
  });

  it("monta o endereço recortado só para arquivo do Storage", () => {
    const crop = { width: 1080, height: 1350 };
    expect(renderUrl("https://x.supabase.co", "https://x.supabase.co/storage/v1/object/public/pm-attachments/a/b.webp?v=1", crop)).toBe(
      "https://x.supabase.co/storage/v1/render/image/public/pm-attachments/a/b.webp?width=1080&height=1350&resize=cover&quality=92",
    );
    expect(renderUrl("https://x.supabase.co", "https://x.supabase.co/functions/v1/drive-file-proxy/abc.webp?t=1", crop)).toBeNull();
  });
});
