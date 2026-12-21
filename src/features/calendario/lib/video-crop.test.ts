import { describe, expect, it } from "vitest";

import { cropAxis, cropRect, cropWindow, needsCrop, positionFromPointer } from "./video-crop";

const REELS = 9 / 16;
const horizontal = { width: 1920, height: 1080 };

describe("corte do vídeo para o Reels", () => {
  it("vídeo horizontal precisa de corte; o vertical, não", () => {
    expect(needsCrop(horizontal, REELS)).toBe(true);
    expect(needsCrop({ width: 1080, height: 1920 }, REELS)).toBe(false);
  });

  it("sem escolha, a moldura fica no centro", () => {
    expect(cropRect(horizontal, REELS)).toEqual({ left: 656, top: 0, width: 606, height: 1080 });
  });

  it("a moldura encosta nas pontas e nunca sai do vídeo", () => {
    expect(cropRect(horizontal, REELS, { x: 0, y: 0.5 }).left).toBe(0);
    const end = cropRect(horizontal, REELS, { x: 1, y: 0.5 });
    expect(end.left + end.width).toBeLessThanOrEqual(horizontal.width);
    expect(cropRect(horizontal, REELS, { x: 9, y: 0.5 }).left).toBe(end.left);
    expect(cropRect(horizontal, REELS, { x: Number.NaN, y: 0.5 }).left).toBe(656);
  });

  it("as medidas e o ponto de partida são pares", () => {
    const r = cropRect({ width: 1921, height: 1081 }, REELS, { x: 0.37, y: 0.5 });
    expect([r.left, r.top, r.width, r.height].every((n) => n % 2 === 0)).toBe(true);
  });

  it("vídeo mais alto que 9:16 corta em cima e embaixo", () => {
    const tall = { width: 1000, height: 2000 };
    expect(cropAxis(tall, REELS)).toBe("y");
    expect(cropAxis(horizontal, REELS)).toBe("x");
    const r = cropRect(tall, REELS, { x: 0.5, y: 0 });
    expect(r.top).toBe(0);
    expect(r.width).toBe(1000);
    expect(r.height).toBe(1776);
  });

  it("a moldura desenhada vai de 0 a 1 do vídeo", () => {
    const w = cropWindow(horizontal, REELS, { x: 1, y: 0.5 });
    expect(w.left + w.width).toBeCloseTo(1, 1);
    expect(w.height).toBe(1);
  });

  it("arrastar centra a moldura no ponteiro, sem passar das pontas", () => {
    const size = 606 / 1920;
    expect(positionFromPointer(0.5, size)).toBeCloseTo(0.5, 5);
    expect(positionFromPointer(0, size)).toBe(0);
    expect(positionFromPointer(1, size)).toBe(1);
    expect(positionFromPointer(0.3, 1)).toBe(0.5);
  });
});
