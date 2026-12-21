import { describe, expect, it } from "vitest";

import { containRect, coverRect, safeBackground } from "./video-layout";

describe("vídeo horizontal dentro do quadro vertical", () => {
  it("inteiro: cabe na largura e sobra faixa em cima e embaixo", () => {
    const r = containRect(1920, 1080, 1080, 1920);
    expect(r.width).toBe(1080);
    expect(r.height).toBe(607.5);
    expect(r.x).toBe(0);
    expect(r.y).toBeCloseTo((1920 - 607.5) / 2, 5);
  });

  it("fundo: preenche o quadro todo e passa dele dos lados", () => {
    const r = coverRect(1920, 1080, 1080, 1920);
    expect(r.height).toBe(1920);
    expect(r.width).toBeGreaterThan(1080);
    expect(r.x).toBeLessThan(0);
  });

  it("vídeo já vertical preenche o quadro nos dois modos", () => {
    expect(containRect(1080, 1920, 1080, 1920)).toEqual({ x: 0, y: 0, width: 1080, height: 1920 });
    expect(coverRect(1080, 1920, 1080, 1920)).toEqual({ x: 0, y: 0, width: 1080, height: 1920 });
  });
});

describe("fundo do vídeo inteiro", () => {
  it("aceita desfocado ou cor #rrggbb; o resto vira preto", () => {
    expect(safeBackground("blur")).toBe("blur");
    expect(safeBackground("#FFAA00")).toBe("#ffaa00");
    expect(safeBackground("red; drop")).toBe("#000000");
    expect(safeBackground("#fff")).toBe("#000000");
    expect(safeBackground(undefined)).toBe("#000000");
  });
});
