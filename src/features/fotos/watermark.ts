// Gera, no navegador, as cópias que vão para a galeria: reduzidas e, se `label` vier, com a marca d'água grande
// no centro, gravada na própria imagem (salvar ou tirar print leva só a versão carimbada).
function stamp(ctx: CanvasRenderingContext2D, width: number, height: number, label: string) {
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = "700 100px Arial, sans-serif";
  const size = (100 * width * 0.95) / ctx.measureText(label).width;
  ctx.font = `700 ${size}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(1, size * 0.03);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillText(label, 0, 0);
}

function render(bitmap: ImageBitmap, maxSide: number, label: string | null): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, width, height);
  if (label) stamp(ctx, width, height, label);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Não consegui processar a foto"))), "image/jpeg", 0.82),
  );
}

export async function makeGalleryImages(source: Blob, label: string | null) {
  const bitmap = await createImageBitmap(source, { imageOrientation: "from-image" });
  try {
    return { preview: await render(bitmap, 1600, label), thumb: await render(bitmap, 480, label) };
  } finally {
    bitmap.close();
  }
}
