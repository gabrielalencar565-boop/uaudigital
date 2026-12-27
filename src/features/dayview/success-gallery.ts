// Galeria do Sucesso: os 5 conteúdos do mês com mais visualizações, entre todos os clientes.
export type GalleryPost = {
  client_id: string;
  ig_media_id: string;
  content_type: string | null;
  posted_at: string | null;
  permalink: string | null;
  thumbnail_url: string | null;
  caption: string | null;
  views: number | null;
  /** Visualizações de ontem, para saber quem subiu ou desceu. */
  views_prev: number | null;
};

const spDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export type RankedPost = GalleryPost & { was: number | null; move: "up" | "down" | null };

/** `month` é "yyyy-MM". `was` é a posição de ontem; quem não tinha posição entra subindo. */
export function topContent(posts: GalleryPost[], month: string, max = 5): RankedPost[] {
  const inMonth = posts.filter((p) => p.content_type !== "story" && !!p.posted_at && spDay.format(new Date(p.posted_at)).startsWith(month));
  const rank = (value: (p: GalleryPost) => number | null) =>
    inMonth.filter((p) => (value(p) ?? 0) > 0).sort((a, b) => value(b)! - value(a)!);
  const before = new Map(rank((p) => p.views_prev).map((p, i) => [p.ig_media_id, i + 1]));
  return rank((p) => p.views).slice(0, max).map((p, i) => {
    const was = before.get(p.ig_media_id) ?? null;
    const move = before.size === 0 || was === i + 1 ? null : was === null || was > i + 1 ? "up" : "down";
    return { ...p, was, move };
  });
}
