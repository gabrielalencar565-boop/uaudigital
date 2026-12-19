/** Texto de um PDF, lido no próprio navegador. PDF de foto ou escaneado volta vazio. */
export async function pdfText(file: Blob): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  let text = "";
  try {
    for (let page = 1; page <= doc.numPages; page++) {
      const { items } = await (await doc.getPage(page)).getTextContent();
      let right: number | null = null;
      let line: number | null = null;
      for (const item of items) {
        if (!("str" in item)) continue;
        const [x, y] = [item.transform[4], item.transform[5]];
        // só separa quando há vão ou mudança de linha, para não partir palavras ao meio
        if (line !== null && (Math.abs(y - line) > 2 || x - right! > 1)) text += " ";
        text += item.str;
        right = x + item.width;
        line = y;
      }
      text += " ";
    }
  } finally {
    await task.destroy();
  }
  return text;
}
