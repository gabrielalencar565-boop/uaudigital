// Gera o PDF da apresentação no próprio navegador, sem a janela de impressão: o Safari ignora o
// tamanho de folha pedido pelo CSS e cortava as páginas.

export async function urlToDataUrl(url: string) {
  const response = await fetch(url, { referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`imagem indisponível (${response.status})`);
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function saveDeckPdf(pages: HTMLElement[], filename: string, width: number, height: number) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  await document.fonts?.ready;
  const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [width, height], hotfixes: ["px_scaling"], compress: true });

  // O html2canvas mede a fonte com uma imagem no documento principal; o reset do Tailwind
  // (img como bloco) faz todos os textos saírem alguns pontos abaixo do lugar.
  const fix = document.createElement("style");
  fix.textContent = "body > div > img { display: inline-block; }";
  document.head.appendChild(fix);

  try {
    for (const [index, page] of pages.entries()) {
      const canvas = await html2canvas(page, {
        scale: 2,
        width,
        height,
        windowWidth: width + 80,
        useCORS: true,
        logging: false,
        // Fora da área com rolagem e sem a redução usada na tela, a página é desenhada em tamanho real.
        onclone: (doc, clone) => {
          doc.body.appendChild(clone);
          Object.assign(clone.style, { position: "relative", transform: "none", margin: "0" });
        },
      });
      if (index > 0) pdf.addPage([width, height], "landscape");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, width, height);
    }
  } finally {
    fix.remove();
  }

  pdf.save(filename);
}
