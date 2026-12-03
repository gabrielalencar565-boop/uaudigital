import { useState, type ReactNode } from "react";
import { Battery, Bookmark, ChevronLeft, Clapperboard, Heart, Home, Image as ImageIcon, MessageCircle, MoreHorizontal, Phone, PlusSquare, Search, Send, Video, Wifi } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { IgAutomation } from "../lib/types";

type PreviewData = Pick<IgAutomation,
  "media_id" | "media_label" | "keywords" | "public_replies" | "dm_text" | "dm_button_label" | "require_follow" | "not_following_text" |
  "not_following_button_label" | "final_text" | "final_link_label">;

type Tab = "post" | "comments" | "dm";
const TABS: { key: Tab; label: string }[] = [{ key: "post", label: "Publicar" }, { key: "comments", label: "Comentários" }, { key: "dm", label: "DM" }];

function Bot({ children, button }: { children: ReactNode; button?: string }) {
  return (
    <div className="max-w-[85%] rounded-2xl bg-zinc-800 p-2 text-[11px] leading-snug text-zinc-100">
      <div className="whitespace-pre-wrap px-1 pb-1">{children}</div>
      {button && <div className="mt-1 rounded-lg bg-zinc-700 px-2 py-1.5 text-center text-[11px] font-medium">{button}</div>}
    </div>
  );
}
function Me({ children }: { children: ReactNode }) {
  return <div className="flex justify-end"><div className="max-w-[80%] rounded-2xl bg-violet-600 px-3 py-1.5 text-[11px] text-white">{children}</div></div>;
}

export function IgPhonePreview({ data, name, username, logoUrl }: { data: PreviewData; name: string; username: string | null; logoUrl: string | null }) {
  const [tab, setTab] = useState<Tab>("post");
  const handle = username ?? name.toLowerCase().replace(/\s+/g, "");
  const kw = data.keywords[0] ?? "quero";
  const reply = data.public_replies.find((r) => r.trim());
  const mkAvatar = (cls: string) => (
    <Avatar className={cn("shrink-0", cls)}>
      <AvatarImage src={logoUrl ?? undefined} alt={name} className="object-cover" />
      <AvatarFallback className="bg-zinc-700 text-[9px] text-zinc-200">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
  const avatar = mkAvatar("h-6 w-6");

  return (
    <aside className="flex w-full flex-col items-center">
      <div className="aspect-[1/2.05] h-[min(720px,calc(100vh-340px))] min-h-[480px] rounded-[2.8rem] border-[9px] border-[#1b2335] bg-black shadow-xl">
        <div className="flex h-full flex-col overflow-hidden rounded-[2.1rem] bg-[#121212] text-zinc-100">
          <div className="flex items-center justify-between px-6 pb-1 pt-3.5 text-[11px] font-semibold">
            <span>3:55</span>
            <span className="h-2 w-16 rounded-full bg-zinc-800" />
            <span className="flex items-center gap-1"><Wifi className="h-3.5 w-3.5" /><Battery className="h-4 w-4" /></span>
          </div>

          {tab === "post" && (
            <>
              <div className="relative flex items-center justify-center border-b border-zinc-800 px-3 pb-2 pt-1">
                <ChevronLeft className="absolute left-3 h-5 w-5" />
                <div className="text-center leading-tight"><p className="text-[10px] font-medium uppercase text-zinc-400">{handle}</p><p className="text-sm font-semibold">Publicação</p></div>
              </div>
              <div className="flex items-center gap-2 px-3 py-2">{mkAvatar("h-8 w-8")}<span className="flex-1 truncate text-xs font-medium">{handle}</span><MoreHorizontal className="h-4 w-4" /></div>
              <div className="flex flex-1 items-center justify-center bg-zinc-800 px-8 text-center text-sm leading-snug">
                <span>
                  {data.media_id ? "Sua automação funcionará na publicação selecionada" : "Sua automação funcionará em qualquer postagem ou vídeo"}
                  {data.media_id && data.media_label && <span className="mt-2 block text-[11px] text-zinc-400">{data.media_label}</span>}
                </span>
              </div>
              <div className="flex items-center gap-3 px-3 pb-1 pt-2.5">
                <Heart className="h-5 w-5" /><span className="flex items-center gap-1 text-xs"><MessageCircle className="h-5 w-5" />2</span><Send className="h-5 w-5" />
                <Bookmark className="ml-auto h-5 w-5" />
              </div>
              <p className="px-3 text-[11px] text-zinc-400">Ver todos os comentários</p>
              <p className="px-3 pb-2 text-[10px] text-zinc-500">Agora</p>
              <div className="flex items-center justify-around border-t border-zinc-900 px-2 py-3">
                <Home className="h-5 w-5" /><Search className="h-5 w-5" /><PlusSquare className="h-5 w-5" /><Clapperboard className="h-5 w-5" />{mkAvatar("h-5 w-5")}
              </div>
            </>
          )}

          {tab === "dm" && (
            <>
              <div className="flex items-center gap-2 border-b border-zinc-800 px-3 pb-2 pt-1">
                <ChevronLeft className="h-4 w-4" />
                {avatar}
                <span className="flex-1 truncate text-xs font-semibold">{handle}</span>
                <Phone className="h-3.5 w-3.5" /><Video className="h-3.5 w-3.5" />
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                <div className="flex items-end gap-1.5">{avatar}<Bot button={data.dm_button_label || "Botão"}>{data.dm_text || "Sua mensagem aparece aqui."}</Bot></div>
                <Me>{data.dm_button_label || "Botão"}</Me>
                {data.require_follow && (
                  <>
                    <div className="flex items-end gap-1.5">{avatar}<Bot button={data.not_following_button_label}>{data.not_following_text}</Bot></div>
                    <Me>{data.not_following_button_label}</Me>
                  </>
                )}
                <div className="flex items-end gap-1.5">{avatar}<Bot button={data.final_link_label || "Acessar"}>{data.final_text || "A mensagem com o link aparece aqui."}</Bot></div>
              </div>
              <div className="mx-3 mb-4 flex items-center gap-2 rounded-full border border-zinc-800 px-3 py-1.5 text-[11px] text-zinc-500"><span className="flex-1">Mensagem...</span><ImageIcon className="h-3.5 w-3.5" /></div>
            </>
          )}

          {tab === "comments" && (
            <div className="flex-1 overflow-y-auto">
              <div className="border-b border-zinc-800 px-4 py-2 text-center text-xs font-semibold">Comentários</div>
              <div className="space-y-4 p-4 text-[11px]">
                <div className="flex gap-2"><span className="h-6 w-6 shrink-0 rounded-full bg-zinc-700" /><div><p><b className="font-semibold">cliente</b> <span className="text-zinc-500">agora</span></p><p>{kw}</p></div></div>
                {reply ? (
                  <div className="ml-8 flex gap-2">{avatar}<div><p><b className="font-semibold">{handle}</b> <span className="text-zinc-500">agora</span></p><p>{reply}</p></div></div>
                ) : <p className="ml-8 text-zinc-500">Sem resposta pública.</p>}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="mt-4 flex w-fit rounded-full bg-muted p-1 text-sm">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)}
            className={cn("rounded-full px-4 py-1.5 transition", tab === t.key ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>{t.label}</button>
        ))}
      </div>
    </aside>
  );
}
