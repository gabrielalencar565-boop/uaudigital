// Gera, no navegador, as cópias que vão para a galeria: reduzidas e, se `label` vier, com a marca d'água repetida
// três vezes e semitransparente, gravada na própria imagem (salvar ou tirar print leva só a versão carimbada).
// Centros em fração da foto. A deitada tem posições próprias (em diagonal) para os textos não se sobreporem.
const PORTRAIT = { textWidth: 0.6, marks: [[0.36, 0.2], [0.62, 0.5], [0.38, 0.8]] };
const LANDSCAPE = { textWidth: 0.42, marks: [[0.24, 0.27], [0.5, 0.5], [0.76, 0.73]] };

function stamp(ctx: CanvasRenderingContext2D, width: number, height: number, label: string) {
  const { textWidth, marks } = width > height ? LANDSCAPE : PORTRAIT;
  ctx.font = "700 100px Arial, sans-serif";
  const size = (100 * width * textWidth) / ctx.measureText(label).width;
  ctx.font = `700 ${size}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(1, size * 0.03);
  ctx.strokeStyle = "rgba(0,0,0,0.11)";
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  for (const [x, y] of marks) {
    ctx.save();
    ctx.translate(width * x, height * y);
    ctx.rotate(-Math.PI / 6);
    ctx.strokeText(label, 0, 0);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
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
