import { readContainerDimensions, readDimensions } from "@/lib/fast-video-transcode";
import type { FitBackground } from "@/lib/video-layout";

export type VideoDims = { width: number; height: number };
/** Onde a moldura fica dentro do espaço livre do vídeo: 0 = encostada no início, 1 = no fim, 0.5 = no centro. */
export type CropPosition = { x: number; y: number };
export type CropRect = { left: number; top: number; width: number; height: number };

/** Como o vídeo entra no quadro vertical: cortado (na posição escolhida) ou inteiro sobre um fundo desfocado. */
export type Framing = { position?: CropPosition; fit?: { background: FitBackground } };

export const CENTER: CropPosition = { x: 0.5, y: 0.5 };

const evenDown = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);

/** O vídeo precisa de corte quando a proporção dele não é a do formato. */
export const needsCrop = (dims: VideoDims, aspect: number) => Math.abs(dims.width / dims.height - aspect) > 0.01;

/** A maior área com a proporção do formato (medidas pares, como o H.264 pede), no centro ou onde `position` mandar. */
export function cropRect(dims: VideoDims, aspect: number, position: CropPosition = CENTER): CropRect {
  const wider = dims.width / dims.height > aspect;
  const width = wider ? evenDown(dims.height * aspect) : evenDown(dims.width);
  const height = wider ? evenDown(dims.height) : evenDown(dims.width / aspect);
  const left = Math.floor(((dims.width - width) * clamp01(position.x)) / 2) * 2;
  const top = Math.floor(((dims.height - height) * clamp01(position.y)) / 2) * 2;
  return { left: Math.max(0, left), top: Math.max(0, top), width, height };
}

/** Lado em que a moldura anda: horizontal quando o vídeo é mais largo que o formato, vertical quando é mais alto. */
export const cropAxis = (dims: VideoDims, aspect: number): "x" | "y" => (dims.width / dims.height > aspect ? "x" : "y");

/** A moldura como fração do vídeo inteiro, para desenhar por cima da prévia. */
export function cropWindow(dims: VideoDims, aspect: number, position: CropPosition = CENTER) {
  const r = cropRect(dims, aspect, position);
  return { left: r.left / dims.width, top: r.top / dims.height, width: r.width / dims.width, height: r.height / dims.height };
}

/** Posição da moldura quando o ponteiro está em `pointer` (0 a 1 ao longo do vídeo): a moldura fica centrada nele. */
export function positionFromPointer(pointer: number, windowSize: number): number {
  const free = 1 - windowSize;
  return free <= 0 ? 0.5 : clamp01((pointer - windowSize / 2) / free);
}

/** Tamanho do vídeo como o navegador o vê; se ele não abre (HEVC de iPhone), lê direto do arquivo. */
export async function readVideoDimensions(file: Blob): Promise<VideoDims | null> {
  return (await readDimensions(file)) ?? (await readContainerDimensions(file));
}
