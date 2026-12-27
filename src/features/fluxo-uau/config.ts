/** Valores do Fluxo UAU que podem mudar sem mexer na lógica. */
export const FLUXO_CONFIG = {
  /** Faixas fixas de dias do mês (a última vai até o fim). */
  faixas: [[1, 6], [7, 12], [13, 18], [19, 24], [25, 31]] as [number, number][],
  prazos: { p01: 18, p02Minimo: 24, edicaoEDesign: 24, agendamentos: [25, 26], relatorio: [28, 29] },
  /** Mínimo de clientes em P02 por social media. */
  p02Minimo: 2,
  /** Metas de planejamento por número de clientes: [sem1, sem2, sem3, sem4, sem5]. */
  metasPlanejamento: {
    4: [2, 1, 1, 1, 1],
    5: [2, 2, 1, 1, 1],
    6: [3, 2, 1, 1, 1],
    7: [3, 2, 2, 1, 1],
    8: [4, 3, 1, 1, 1],
    9: [4, 3, 2, 1, 1],
    10: [5, 3, 2, 2, 1],
  } as Record<number, number[]>,
  /** Dias sem expediente (só os feriados nacionais; acrescente os locais aqui). */
  feriados: [
    "2026-12-25",
    "2027-01-01", "2027-03-26", "2027-04-21", "2027-05-01", "2027-09-07",
    "2027-10-12", "2027-11-02", "2027-11-15", "2027-11-20", "2027-12-25",
  ],
  /** A partir de quantas entregas no mesmo dia a pessoa é avisada. */
  diaCheio: 5,
  /** Em dezembro, depois do Magic (antecipado pelo recesso), não há cobrança. */
  semCobrancaAposMagicDeDezembro: true,
  /** Quem vê os avisos de todo o setor de social media (user_id). */
  lideresSocial: ["afb3735f-41ee-46bf-8b44-52ef6c2d2fbd"],
  /** Gestão: vê tudo (user_id). */
  gestao: ["e674c34f-b268-4dfd-82c5-9aea9cba853e", "132c71a9-846b-48ec-abcb-10f50286fdd1"],
};
