// Palpite do nicho pelo nome do cliente e pelas legendas, para montar os links de referência.
const NICHES: [string, RegExp][] = [
  ["odontologia", /\b(dente|dentes|dentista|dental|odonto|sorriso|ortodont|clareamento)/g],
  ["psicologia", /\b(psi|psicolog|terapia|terapeut|ansiedade|emocoes|emocional)/g],
  ["ótica", /\b(otica|oculos|lentes|armacao|armacoes)/g],
  ["construção civil", /\b(construc|construtora|obra|obras|reforma|cimento)/g],
  ["laboratório de exames", /\b(laborator|exame|exames|analises clinicas)/g],
  ["supermercado", /\b(atacarejo|supermercado|mercado|hortifruti|acougue)/g],
  ["estética", /\b(estetica|botox|skincare|harmonizacao|depilacao)/g],
  ["academia", /\b(academia|treino|musculacao|pilates|crossfit)/g],
  ["doceria", /\b(doce|doces|doceria|bolo|bolos|sorvete|acai|confeitaria)/g],
  ["amamentação", /\b(amament|lactante|leite materno|puerperio|pega correta)/g],
  ["tratamento de feridas", /\b(ferida|feridas|curativo|estomaterap|lesao por pressao)/g],
  ["marketing digital", /\b(marketing|social media|trafego pago|agencia)/g],
];

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Devolve "" quando não dá para saber; o nome do cliente pesa mais que uma legenda solta. */
export function guessNiche(name: string, captions: (string | null)[]): string {
  const title = plain(name);
  const texts = captions.filter(Boolean).map((c) => plain(c!));
  const scored = NICHES.map(([niche, words]) => {
    const inName = title.match(words) ? 1000 : 0;
    // conta em quantas legendas o assunto aparece, para um post repetitivo não decidir sozinho
    const posts = texts.filter((t) => t.match(words)).length;
    return { niche, score: inName + posts, sure: inName > 0 || posts >= 3 };
  }).filter((n) => n.sure);
  return scored.sort((a, b) => b.score - a.score)[0]?.niche ?? "";
}

/** Onde ver referências do assunto. */
export function referenceLinks(niche: string) {
  const tag = plain(niche).replace(/[^a-z0-9]/g, "");
  const q = encodeURIComponent(niche.trim());
  return [
    { label: "Instagram", url: `https://www.instagram.com/explore/tags/${tag}/` },
    { label: "TikTok", url: `https://www.tiktok.com/search?q=${q}` },
    { label: "Google Trends", url: `https://trends.google.com.br/trends/explore?date=now%207-d&geo=BR&q=${q}` },
  ];
}
