import { jsPDF } from "jspdf";

import type { Block } from "./contract";

const MARGIN = 22;
const WIDTH = 210;
const HEIGHT = 297;
const SIZE = 11;
const LINE = 5.6;

type Word = { text: string; bold: boolean };

/** Quebra o parágrafo em palavras, lembrando quais estão entre ** **. */
function words(text: string, bold: boolean): Word[] {
  return text.split("**").flatMap((chunk, i) => chunk.split(/\s+/).filter(Boolean).map((w) => ({ text: w, bold: bold || i % 2 === 1 })));
}

/** PDF A4 do contrato, com texto justificado. */
export function contractPdf(blocks: Block[]): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFontSize(SIZE);
  let y = MARGIN;

  // o texto é desenhado sem kerning; medir com kerning dava menos que o real e engolia os espaços
  const measure = (text: string) => (doc.getStringUnitWidth(text, { kerning: {} } as never) * SIZE) / doc.internal.scaleFactor;
  const widthOf = (w: Word) => { doc.setFont("helvetica", w.bold ? "bold" : "normal"); return measure(w.text); };
  const space = () => { doc.setFont("helvetica", "normal"); return measure(" "); };
  const room = (height: number) => {
    if (y + height <= HEIGHT - MARGIN) return;
    doc.addPage();
    y = MARGIN;
  };

  const paragraph = (list: Word[], x: number, width: number, align: "justify" | "center") => {
    const lines: Word[][] = [[]];
    let used = 0;
    for (const word of list) {
      const w = widthOf(word);
      const line = lines[lines.length - 1];
      if (line.length && used + space() + w > width) {
        lines.push([word]);
        used = w;
      } else {
        used += (line.length ? space() : 0) + w;
        line.push(word);
      }
    }
    lines.forEach((line, i) => {
      room(LINE);
      const content = line.reduce((sum, w) => sum + widthOf(w), 0);
      const last = i === lines.length - 1;
      const gap = align === "justify" && !last && line.length > 1 ? (width - content) / (line.length - 1) : space();
      let cursor = align === "center" ? x + (width - content - gap * (line.length - 1)) / 2 : x;
      for (const word of line) {
        const w = widthOf(word);
        doc.text(word.text, cursor, y);
        cursor += w + gap;
      }
      y += LINE;
    });
  };

  const full = WIDTH - MARGIN * 2;
  blocks.forEach((block, index) => {
    if (block.kind === "title") { paragraph(words(block.text, true), MARGIN, full, "center"); y += 4; }
    else if (block.kind === "heading") {
      y += 2;
      room(LINE * 3); // o título da cláusula não fica sozinho no pé da página
      paragraph(words(block.text, true), MARGIN, full, "justify");
      y += 1;
    }
    else if (block.kind === "item") { paragraph(words(block.text, false), MARGIN + 10, full - 10, "justify"); y += 1; }
    else if (block.kind === "center") { paragraph(words(block.text, false), MARGIN, full, "center"); }
    else if (block.kind === "line") {
      // a linha de assinatura e as identificações embaixo dela ficam na mesma página
      const below = blocks.slice(index + 1).findIndex((b) => b.kind !== "center");
      room(14 + LINE * (below === -1 ? blocks.length - index - 1 : below));
      y += 12;
      doc.line(WIDTH / 2 - 45, y - 3, WIDTH / 2 + 45, y - 3);
      y += 2;
    }
    else { paragraph(words(block.text, false), MARGIN, full, "justify"); y += 2.2; }
  });
  return doc;
}
