import { toast } from "sonner";

import { removeBackground } from "./remove-background";

const BACKGROUND = "#c6c6c6";

/** Foto redonda padrão da agência: a pessoa recortada em cima do fundo cinza. Se o recorte falhar, fica a original. */
export async function onBrandBackground(round: Blob): Promise<Blob> {
  try {
    const person = await createImageBitmap(await removeBackground(round));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(person, 0, 0, 512, 512);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas vazio"))), "image/webp", 0.92));
  } catch (error) {
    console.error("Não foi possível colocar o fundo na foto", error);
    toast.warning("Não consegui tirar o fundo dessa foto: ela ficou com o fundo original.");
    return round;
  }
}
