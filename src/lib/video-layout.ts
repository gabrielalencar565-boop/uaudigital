/** Onde o vídeo cai dentro do quadro de saída: inteiro e centralizado (contain), sem cortar nada. */
export function containRect(srcW: number, srcH: number, outW: number, outH: number) {
  const scale = Math.min(outW / srcW, outH / srcH);
  const width = srcW * scale;
  const height = srcH * scale;
  return { x: (outW - width) / 2, y: (outH - height) / 2, width, height };
}

/** O mesmo vídeo preenchendo o quadro todo (cover): é o fundo que depois é desfocado. */
export function coverRect(srcW: number, srcH: number, outW: number, outH: number) {
  const scale = Math.max(outW / srcW, outH / srcH);
  const width = srcW * scale;
  const height = srcH * scale;
  return { x: (outW - width) / 2, y: (outH - height) / 2, width, height };
}

/** Fundo do vídeo inteiro: "blur" (cópia desfocada) ou uma cor #rrggbb; qualquer outra coisa vira preto. */
export type FitBackground = "blur" | string;
export const isHexColor = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);
export const safeBackground = (value: FitBackground | undefined): FitBackground => (value === "blur" ? "blur" : value && isHexColor(value) ? value.toLowerCase() : "#000000");
