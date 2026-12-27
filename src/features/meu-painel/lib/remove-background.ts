/**
 * Tira o fundo de uma foto de pessoa dentro do próprio navegador, com o MODNet (licença Apache 2.0).
 * A foto não sai do computador; só a biblioteca e o modelo são baixados na primeira vez (e ficam em cache).
 */
const MODEL = "Xenova/modnet";

async function loadModel() {
  const { AutoModel, AutoProcessor, RawImage } = await import("@huggingface/transformers");
  const [model, processor] = await Promise.all([AutoModel.from_pretrained(MODEL, { dtype: "fp32" }), AutoProcessor.from_pretrained(MODEL)]);
  return { model, processor, RawImage };
}

let loading: ReturnType<typeof loadModel> | null = null;

export async function removeBackground(file: Blob): Promise<Blob> {
  // se o download falhar, a próxima tentativa começa de novo
  loading ??= loadModel().catch((error) => {
    loading = null;
    throw error;
  });
  const { model, processor, RawImage } = await loading;

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const image = new RawImage(new Uint8ClampedArray(frame.data), canvas.width, canvas.height, 4).rgb();
  const { pixel_values } = await processor(image);
  const { output } = await model({ input: pixel_values });
  const mask = await RawImage.fromTensor(output[0].mul(255).to("uint8")).resize(canvas.width, canvas.height);

  // a máscara vira a transparência (respeitando o que já era transparente)
  for (let i = 0; i < canvas.width * canvas.height; i++) frame.data[i * 4 + 3] = Math.round((frame.data[i * 4 + 3]! * mask.data[i]!) / 255);
  ctx.putImageData(frame, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("não gerou a imagem"))), "image/png"));
}
