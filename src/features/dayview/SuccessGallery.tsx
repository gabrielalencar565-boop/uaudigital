import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Crown, Eye, Images, Trophy } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { topContent, type GalleryPost, type RankedPost } from "./success-gallery";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas fora dos tipos gerados
const sb = supabase as any;
const int = (n: number) => n.toLocaleString("pt-BR");
const FORMAT: Record<string, string> = { reel: "Reels", carrossel: "Carrossel", foto: "Foto" };
const PAGE = 1000;
// prata, bronze e os demais
const MEDALS = ["bg-slate-300 text-slate-900", "bg-orange-300 text-orange-950", "bg-muted text-foreground", "bg-muted text-foreground"];

/** Os posts do mês escolhido (com folga nas pontas; o corte certo é feito no horário de São Paulo). */
async function fetchPosts(year: number, month: number): Promise<GalleryPost[]> {
  const from = new Date(Date.UTC(year, month - 1, 1)).toISOString();
  const to = new Date(Date.UTC(year, month, 1) + 3 * 36e5).toISOString();
  const all: GalleryPost[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await sb
      .from("instagram_media_insights")
      .select("client_id, ig_media_id, content_type, posted_at, permalink, thumbnail_url, caption, views, views_prev")
      .gte("posted_at", from)
      .lt("posted_at", to)
      .neq("content_type", "story")
      .not("views", "is", null)
      .order("posted_at", { ascending: false })
      .order("ig_media_id")
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

/** A capa vem do Instagram e o endereço vence; sem ela, fica o ícone. */
function Cover({ url, className }: { url: string | null; className: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!url || broken === url) return <span className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}><Images className="h-5 w-5" /></span>;
  return <img src={url} alt="" onError={() => setBroken(url)} className={cn("object-cover", className)} />;
}

type GalleryClient = { id: string; name: string; logo_url?: string | null };

/** Foto do perfil do cliente, com a inicial quando não há foto. */
function Profile({ client, className }: { client?: GalleryClient; className: string }) {
  return (
    <Avatar className={cn("shrink-0", className)}>
      <AvatarImage src={client?.logo_url ?? undefined} alt="" className="object-cover" />
      <AvatarFallback className="text-[10px]">{client?.name.slice(0, 1)}</AvatarFallback>
    </Avatar>
  );
}

/** Selo de quem subiu (verde) ou desceu (vermelho) desde ontem. */
function Move({ move }: { move: RankedPost["move"] }) {
  if (!move) return <span className="w-6 shrink-0" />;
  const Icon = move === "up" ? ArrowUp : ArrowDown;
  return (
    <span role="img" aria-label={move === "up" ? "subiu" : "desceu"} className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white", move === "up" ? "bg-emerald-500" : "bg-red-500")}>
      <Icon className="h-4 w-4" strokeWidth={3} />
    </span>
  );
}

function Was({ post, leader }: { post: RankedPost; leader?: boolean }) {
  if (!post.move) return null;
  const text = post.was === null ? "novo" : leader ? "novo líder" : `era ${post.was}º`;
  return <span className={cn("shrink-0 text-sm font-medium", post.move === "up" ? "text-emerald-500" : "text-red-500")}>{text}</span>;
}

export function SuccessGallery({ year, month, clients, fullscreen }: {
  year: number; month: number; clients: GalleryClient[]; fullscreen: boolean;
}) {
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const postsQ = useQuery({ queryKey: ["success_gallery", monthKey], queryFn: () => fetchPosts(year, month), staleTime: 5 * 60_000, refetchInterval: 10 * 60_000 });
  const byId = new Map(clients.map((c) => [c.id, c]));
  const posts = (postsQ.data ?? []).filter((p) => byId.has(p.client_id));
  const [first, ...rest] = topContent(posts, monthKey);
  return (
    <Card className={cn(fullscreen && "flex min-h-0 flex-1 flex-col")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Trophy className="h-5 w-5" />Galeria do Sucesso</CardTitle>
      </CardHeader>
      <CardContent className={cn(fullscreen && "min-h-0 flex-1")}>
        {postsQ.isLoading && <p className="text-muted-foreground">Carregando…</p>}
        {postsQ.error && <p className="text-destructive">Não foi possível carregar os posts.</p>}
        {!postsQ.isLoading && !postsQ.error && !first && <p className="text-muted-foreground">Ainda não há posts com números neste mês.</p>}
        {first && (
          <div className={cn("grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]", fullscreen && "h-full")}>
            <a href={first.permalink ?? undefined} target="_blank" rel="noreferrer" className={cn("relative block overflow-hidden rounded-2xl border-2 border-amber-500", fullscreen ? "min-h-0" : "h-[30rem]")}>
              <Cover url={first.thumbnail_url} className="absolute inset-0 h-full w-full" />
              <span className="absolute left-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-300 text-amber-950">
                <Crown className="h-5 w-5" aria-label="1º lugar" />
              </span>
              <span className="absolute inset-x-2 bottom-2 rounded-xl bg-black/90 p-3 text-white backdrop-blur-md">
                <span className="flex items-center gap-2">
                  <Profile client={byId.get(first.client_id)} className={fullscreen ? "h-8 w-8" : "h-6 w-6"} />
                  <span className={cn("truncate font-semibold", fullscreen ? "text-2xl" : "text-base")}>{byId.get(first.client_id)?.name}</span>
                </span>
                <span className={cn("mt-1.5 flex items-center gap-2 font-bold tabular-nums text-zinc-300", fullscreen ? "text-5xl" : "text-3xl")}>
                  <Eye aria-hidden="true" className={fullscreen ? "h-9 w-9" : "h-6 w-6"} />
                  {int(first.views!)}
                  <Move move={first.move} />
                </span>
                <span className="flex items-center gap-2 text-xs text-zinc-400">visualizações <Was post={first} leader /></span>
              </span>
            </a>
            <ol className={cn("flex min-h-0 flex-col justify-between gap-3", fullscreen && "h-full")}>
              {rest.map((post, i) => (
                <li key={post.ig_media_id} className={cn(fullscreen && "min-h-0 flex-1")}>
                  <a href={post.permalink ?? undefined} target="_blank" rel="noreferrer" className={cn("flex h-full items-center gap-3 rounded-xl border-l-4 p-2 transition hover:bg-accent/30", post.move === "up" ? "border-l-emerald-500" : post.move === "down" ? "border-l-red-500" : "border-l-transparent")}>
                    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold", MEDALS[i])}>{i + 2}</span>
                    <Cover url={post.thumbnail_url} className="h-20 w-16 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2">
                          <Profile client={byId.get(post.client_id)} className={fullscreen ? "h-7 w-7" : "h-5 w-5"} />
                          <span className={cn("truncate font-semibold", fullscreen && "text-xl")}>{byId.get(post.client_id)?.name}</span>
                          <Was post={post} />
                        </span>
                        <span className={cn("flex shrink-0 items-center gap-1.5 font-semibold tabular-nums text-muted-foreground", fullscreen ? "text-2xl" : "text-lg")}>
                          <Eye aria-hidden="true" className="h-4 w-4" />
                          {int(post.views!)}
                          <Move move={post.move} />
                        </span>
                      </span>
                      <span aria-hidden="true" className="mt-2 block h-2 rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(3, (post.views! / first.views!) * 100)}%` }} />
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
