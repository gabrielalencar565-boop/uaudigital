// Enquadramento automático das fotos do feed: em vez de cancelar a publicação quando uma foto está fora do formato,
// o publicador manda para o Instagram uma versão recortada ao centro (o anexo original não é alterado).

export type Size = { w: number; h: number };
export type Crop = { width: number; height: number };

const MIN_RATIO = 4 / 5;
const MAX_RATIO = 1.91;
const MAX_WIDTH = 1080;
// mesma margem de 1,5% usada na tela
const TOLERANCE = 0.015;

const clampRatio = (r: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));

// O redimensionador do Supabase não amplia imagem: o recorte precisa caber dentro da original.
function cropTo(size: Size, ratio: number): Crop {
  const width = Math.min(MAX_WIDTH, size.w, Math.floor(size.h * ratio));
  return { width, height: Math.round(width / ratio) };
}

/**
 * Um item por mídia: null = vai como está. Vídeo e imagem sem tamanho conhecido entram como null.
 * Post/Foto: só recorta fora de 4:5 a 1.91:1, até o limite mais próximo (perde o mínimo possível).
 * Carrossel: todas seguem a proporção da primeira (trazida para dentro do que o feed aceita).
 */
export function planFeedCrops(contentType: string, sizes: (Size | null)[]): (Crop | null)[] {
  if (contentType === "carrossel") {
    const first = sizes.find((s) => s);
    if (!first) return sizes.map(() => null);
    const base = clampRatio(first.w / first.h);
    return sizes.map((s) => (s && Math.abs(s.w / s.h - base) / base > TOLERANCE ? cropTo(s, base) : null));
  }
  if (contentType !== "post" && contentType !== "foto") return sizes.map(() => null);
  // Post/Foto publica só a primeira mídia
  return sizes.map((s, i) => (i === 0 && s && (s.w / s.h < 0.79 || s.w / s.h > 1.92) ? cropTo(s, clampRatio(s.w / s.h)) : null));
}

/** Endereço recortado para um arquivo público do Storage deste projeto; null se o arquivo está em outro lugar (ex.: Drive). */
export function renderUrl(supabaseUrl: string, url: string, crop: Crop): string | null {
  const prefix = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/`;
  if (!url.startsWith(prefix)) return null;
  const path = url.slice(prefix.length).split("?")[0];
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/render/image/public/${path}?width=${crop.width}&height=${crop.height}&resize=cover&quality=92`;
}
