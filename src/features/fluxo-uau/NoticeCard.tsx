import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, CalendarDays, CalendarOff, CalendarX2, Camera, ChevronRight, Clapperboard, Clock, FileSignature, Instagram, ListTodo, Palette, RotateCcw, Send, Target, Users, type LucideIcon } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import type { Notice, NoticeIcon, NoticeLevel } from "./notices";
import { useNotices } from "./use-notices";

const ROTATE_MS = 6000;

const LEVEL: Record<NoticeLevel, { label: string; icon: string; hex: string; ink: string }> = {
  grave: { label: "Grave", icon: "bg-red-400 text-red-950", hex: "#f87171", ink: "text-red-600 dark:text-red-300" },
  atrasado: { label: "Atrasado", icon: "bg-orange-400 text-orange-950", hex: "#fb923c", ink: "text-orange-700 dark:text-orange-300" },
  atencao: { label: "Atenção", icon: "bg-amber-300 text-amber-950", hex: "#fcd34d", ink: "text-amber-700 dark:text-amber-300" },
};

const ICON: Record<NoticeIcon, LucideIcon> = {
  planejamento: CalendarDays, aprovacao: Clock, falha: AlertTriangle, buraco: CalendarX2, agendar: Send, captacao: Camera, edicao: Clapperboard, design: Palette,
  magic: Target, tarefa: ListTodo, ajuste: RotateCcw, pessoa: Users, instagram: Instagram, contrato: FileSignature, feriado: CalendarOff,
};

// o que o botão do cartão abre, conforme a rota do aviso
const ACTION: Record<string, string> = { "/calendario-editorial": "Abrir calendário", "/pauta": "Ver tarefas", "/magic-number": "Ver Magic Number", "/onboarding-clientes": "Ver contrato" };

const initials = (name: string) => {
  const words = name.split(" ").filter((w) => w.length > 2);
  return ((words[0]?.[0] ?? name[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
};

function Thumb({ name, logo, className }: { name: string; logo: string | null | undefined; className?: string }) {
  return (
    <span title={name} className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-card bg-muted text-[10px] font-semibold", className)}>
      {logo ? <img src={logo} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

/** Linha da lista completa: um traço na cor da gravidade, o assunto e os clientes envolvidos. */
function Row({ notice, logos, onOpen }: { notice: Notice; logos: Map<string, string | null>; onOpen?: () => void }) {
  const level = LEVEL[notice.level];
  const who = notice.who ?? [];
  const Tag = onOpen ? "button" : "div";
  return (
    <li className="border-b border-border/60 last:border-b-0">
      <Tag type={onOpen ? "button" : undefined} onClick={onOpen} className={cn("flex w-full gap-3 py-3 text-left", onOpen && "rounded-lg transition hover:bg-muted/40")}>
        <span aria-hidden className="w-[3px] shrink-0 self-stretch rounded-full" style={{ backgroundColor: level.hex }} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug">
            <span className="sr-only">{level.label}: </span>
            {notice.title}
          </span>
          <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{notice.message}</span>
          {notice.previews?.map((p) => (
            <span key={`${p.who}-${p.post}`} className="mt-2 block rounded-xl rounded-bl-[4px] bg-muted px-3 py-2 text-xs">
              <span className="block truncate text-[10px] text-muted-foreground">{p.who} · {p.post}</span>
              <span className="block whitespace-pre-wrap">“{p.text}”</span>
            </span>
          ))}
        </span>
        {!notice.previews && who.length > 1 && (
          <span aria-hidden className="flex shrink-0 -space-x-2 self-center">
            {who.slice(0, 3).map((name) => (
              <Thumb key={name} name={name} logo={logos.get(name)} className="h-7 w-7" />
            ))}
            {who.length > 3 && <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-card bg-muted text-[10px] font-semibold">+{who.length - 3}</span>}
          </span>
        )}
        {onOpen && <ChevronRight className="h-4 w-4 shrink-0 self-center text-muted-foreground" aria-hidden />}
      </Tag>
    </li>
  );
}

/** Um aviso por vez, com o número em destaque e um brilho na cor da gravidade. */
export function NoticeCard() {
  const { loading, notices, logos, recess, backOn } = useNotices();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [held, setHeld] = useState(false);
  const [open, setOpen] = useState(false);
  const count = notices.length;
  const index = count ? step % count : 0;
  const current = notices[index];

  useEffect(() => {
    if (held || open || count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setStep((n) => n + 1), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [held, open, step, count]);

  const resting = recess ? `Sem cobrança de metas no recesso. Voltam em ${format(backOn, "d 'de' MMMM", { locale: ptBR })}.` : "";
  const Icon = current ? ICON[current.icon] : null;
  const who = current?.who ?? [];

  return (
    <section aria-label="Avisos" className="relative flex min-h-[200px] min-w-0 flex-1 flex-col overflow-hidden rounded-[24px] border border-border bg-card px-5 py-4" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
      {!current || !Icon ? (
        <>
          <span className="text-[11px] text-muted-foreground">Avisos</span>
          <p className="mt-2 text-base font-semibold leading-snug">{loading ? "Carregando os avisos…" : resting || "Tudo em dia por aqui."}</p>
        </>
      ) : (
        <>
          <span aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full opacity-20 blur-3xl transition-colors duration-700 dark:opacity-30" style={{ backgroundColor: LEVEL[current.level].hex }} />

          <div className="relative flex items-center justify-between gap-2">
            <span className={cn("text-[11px] font-semibold", LEVEL[current.level].ink)}>{LEVEL[current.level].label}</span>
            <button type="button" onClick={() => setOpen(true)} className="text-[11px] text-muted-foreground hover:text-foreground">Ver todos ›</button>
          </div>

          <div key={current.id} className="relative animate-in fade-in slide-in-from-bottom-2 duration-500 motion-reduce:animate-none">
            <button type="button" onClick={() => setOpen(true)} className="mt-3 flex w-full items-center gap-4 text-left">
              {current.figure ? (
                <span className={cn("shrink-0 font-semibold leading-none tabular-nums", current.previews?.length ? "text-5xl" : "text-6xl xl:text-7xl")}>{current.figure.value}</span>
              ) : (
                <span className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-2xl", LEVEL[current.level].icon)}>
                  <Icon className="h-7 w-7" aria-hidden />
                </span>
              )}
              <span className="line-clamp-3 min-w-0 text-base font-semibold leading-snug">{current.figure?.label ?? current.message}</span>
            </button>
            {current.previews?.length ? (
              <ul className="mt-2.5 space-y-1.5">
                {current.previews.slice(0, 2).map((p) => (
                  <li key={`${p.who}-${p.post}`}>
                    <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 rounded-xl bg-muted/60 px-2 py-1 text-left hover:bg-muted">
                      <Thumb name={p.who} logo={logos.get(p.who)} className="h-7 w-7" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[10px] text-muted-foreground">{p.who} · {p.post}</span>
                        <span className="block truncate text-xs">“{p.text}”</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              who.length > 0 && (
                <div className="mt-3 flex items-center gap-3">
                  <span aria-hidden className="flex shrink-0 -space-x-2">
                    {who.slice(0, 3).map((name) => (
                      <Thumb key={name} name={name} logo={logos.get(name)} className="h-8 w-8" />
                    ))}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">{who.length > 2 ? `${who.slice(0, 2).join(", ")} e mais ${who.length - 2}` : who.join(" e ")}</span>
                </div>
              )
            )}
          </div>

          <div className="relative mt-auto flex items-center justify-between gap-2 pt-3">
            <button type="button" onClick={() => (current.to ? navigate(current.to) : setOpen(true))} className="rounded-full bg-foreground px-3.5 py-1.5 text-[11px] font-semibold text-background transition hover:opacity-90">
              {(current.to && ACTION[current.to]) || "Ver detalhes"}
            </button>
            {count > 1 && (
              <button type="button" onClick={() => setStep(index + 1)} aria-label="Próximo aviso" className="text-[11px] tabular-nums text-muted-foreground hover:text-foreground">
                {index + 1} de {count}
              </button>
            )}
          </div>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[80vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Seus avisos</DialogTitle>
            <DialogDescription>{resting || "Do mais grave ao mais leve."}</DialogDescription>
          </DialogHeader>
          <ul className="min-w-0">
            {notices.map((n) => (
              <Row key={n.id} notice={n} logos={logos} onOpen={n.to ? () => { setOpen(false); navigate(n.to!); } : undefined} />
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </section>
  );
}
