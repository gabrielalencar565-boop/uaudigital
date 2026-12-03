import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { IgAutomation } from "../lib/types";
import type { IgFunnel } from "../hooks/use-ig-automations";

type MapData = Pick<IgAutomation,
  "media_id" | "media_label" | "keywords" | "match_mode" | "public_replies" | "dm_text" | "dm_button_label" |
  "require_follow" | "not_following_text" | "not_following_button_label" | "final_text" | "final_link" | "final_link_label">;

type NodeKey = "trigger" | "reply" | "dm" | "cond" | "link" | "miss";
type Pos = Record<NodeKey, { x: number; y: number }>;

const SIZE: Record<NodeKey, { w: number; h: number }> = {
  trigger: { w: 250, h: 190 }, reply: { w: 250, h: 140 }, dm: { w: 290, h: 240 },
  cond: { w: 260, h: 140 }, link: { w: 280, h: 240 }, miss: { w: 280, h: 240 },
};
const BTN_TOP = 150;
const BTN_OUT = BTN_TOP + 16;

const defaultPos = (follow: boolean): Pos => ({
  trigger: { x: 30, y: 130 }, reply: { x: 30, y: 350 }, dm: { x: 350, y: 130 }, cond: { x: 720, y: 150 },
  link: follow ? { x: 1060, y: 30 } : { x: 720, y: 130 }, miss: { x: 1060, y: 330 },
});

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = Math.max(40, (x2 - x1) / 2);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
};

const clamp = (lines: number): CSSProperties => ({
  display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden",
});

const storageKey = (id: string, follow: boolean) => `ig-map-pos:${id}:${follow ? "f" : "n"}`;
function loadPos(id: string, follow: boolean): Pos {
  try {
    const raw = localStorage.getItem(storageKey(id, follow));
    if (raw) return { ...defaultPos(follow), ...JSON.parse(raw) };
  } catch { /* sem storage: usa o padrão */ }
  return defaultPos(follow);
}

function IgBadge() {
  return <span className="h-3.5 w-3.5 shrink-0 rounded-[4px]" style={{ background: "linear-gradient(135deg,#f9ce34,#ee2a7b 50%,#6228d7)" }} />;
}
function MsgButton({ children }: { children: ReactNode }) {
  return (
    <div className="absolute left-3 right-3 flex h-8 items-center justify-center rounded-md bg-slate-100 text-xs font-medium dark:bg-zinc-700" style={{ top: BTN_TOP }}>
      {children}
    </div>
  );
}
function Next() {
  return <div className="absolute bottom-2 right-3 text-[10px] text-slate-400">Próximo passo</div>;
}
function Dot({ x, y, color }: { x: number; y: number; color?: string }) {
  return (
    <span className="pointer-events-none absolute z-10 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-zinc-800"
      style={{ left: x - 5, top: y - 5, background: color ?? "#94a3b8" }} />
  );
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");

function Metric({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="absolute bottom-2 left-3 leading-tight">
      <div className="text-sm font-semibold">{value}</div>
      <div className="text-[10px] text-slate-500 dark:text-zinc-400">{label}</div>
    </div>
  );
}

export function IgFlowMap({ automationId, data, funnel, onOpen }: { automationId: string; data: MapData; funnel?: IgFunnel; onOpen: (section: number) => void }) {
  const f: IgFunnel = funnel ?? { comments: 0, replies: 0, dm: 0, clicked: 0, following: 0, notFollowing: 0, links: 0 };
  const follow = data.require_follow;
  const [pos, setPos] = useState<Pos>(() => loadPos(automationId, follow));
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: "pan" | "node"; key?: NodeKey; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  useEffect(() => { setPos(loadPos(automationId, follow)); }, [automationId, follow]);
  useEffect(() => {
    try { localStorage.setItem(storageKey(automationId, follow), JSON.stringify(pos)); } catch { /* ignora */ }
  }, [pos, automationId, follow]);

  const keys: NodeKey[] = follow ? ["trigger", "reply", "dm", "cond", "link", "miss"] : ["trigger", "reply", "dm", "link"];

  const fit = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    const xs = keys.map((k) => pos[k].x), ys = keys.map((k) => pos[k].y);
    const minX = Math.min(...xs) - 40, minY = Math.min(...ys) - 40;
    const maxX = Math.max(...keys.map((k) => pos[k].x + SIZE[k].w)) + 40;
    const maxY = Math.max(...keys.map((k) => pos[k].y + SIZE[k].h)) + (follow ? 90 : 40);
    const z = Math.max(0.3, Math.min(1.2, Math.min(el.clientWidth / (maxX - minX), el.clientHeight / (maxY - minY))));
    setView({ z, x: (el.clientWidth - (maxX - minX) * z) / 2 - minX * z, y: (el.clientHeight - (maxY - minY) * z) / 2 - minY * z });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, pos]);

  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !boxRef.current || boxRef.current.clientWidth === 0) return;
    fitted.current = true;
    fit();
  }, [fit]);

  // zoom com a rodinha (ou pinça no trackpad), em volta do cursor
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const v = viewRef.current;
      const z = Math.max(0.25, Math.min(1.6, v.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
      const k = z / v.z;
      setView({ z, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (f: number) => {
    const el = boxRef.current;
    if (!el) return;
    const px = el.clientWidth / 2, py = el.clientHeight / 2;
    setView((v) => {
      const z = Math.max(0.25, Math.min(1.6, v.z * f));
      const k = z / v.z;
      return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  const onDown = (e: RPointerEvent, kind: "pan" | "node", key?: NodeKey) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, key, sx: e.clientX, sy: e.clientY, ox: kind === "node" && key ? pos[key].x : view.x, oy: kind === "node" && key ? pos[key].y : view.y, moved: false };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    if (d.kind === "pan") setView((v) => ({ ...v, x: d.ox + dx, y: d.oy + dy }));
    else if (d.key) { const k = d.key, z = viewRef.current.z; setPos((p) => ({ ...p, [k]: { x: d.ox + dx / z, y: d.oy + dy / z } })); }
  };
  const onUp = (section?: number) => {
    const d = drag.current;
    drag.current = null;
    if (d && d.kind === "node" && !d.moved && section) onOpen(section);
  };

  const replies = data.public_replies.filter((r) => r.trim());
  const post = data.media_id !== null ? (data.media_label || data.media_id || "Post específico") : "Qualquer publicação ou reel";

  const P = (k: NodeKey) => pos[k];
  const tOut: [number, number] = [P("trigger").x + SIZE.trigger.w, P("trigger").y + 140];
  const dmIn: [number, number] = [P("dm").x, P("dm").y + 40];
  const dmOut: [number, number] = [P("dm").x + SIZE.dm.w, P("dm").y + BTN_OUT];
  const condIn: [number, number] = [P("cond").x, P("cond").y + 40];
  const okOut: [number, number] = [P("cond").x + SIZE.cond.w, P("cond").y + 55];
  const noOut: [number, number] = [P("cond").x + SIZE.cond.w, P("cond").y + 98];
  const linkIn: [number, number] = [P("link").x, P("link").y + 40];
  const missIn: [number, number] = [P("miss").x, P("miss").y + 40];
  const missOut: [number, number] = [P("miss").x + SIZE.miss.w, P("miss").y + BTN_OUT];
  const loopY = Math.max(P("miss").y + SIZE.miss.h, P("cond").y + SIZE.cond.h) + 40;

  const paths: { d: string; color: string; dashed?: boolean }[] = [
    { d: curve(...tOut, ...dmIn), color: "#94a3b8" },
    { d: `M ${P("trigger").x + SIZE.trigger.w / 2} ${P("trigger").y + SIZE.trigger.h} L ${P("reply").x + SIZE.reply.w / 2} ${P("reply").y}`, color: "#94a3b8" },
  ];
  if (follow) {
    paths.push(
      { d: curve(...dmOut, ...condIn), color: "#94a3b8" },
      { d: curve(...okOut, ...linkIn), color: "#34d399" },
      { d: curve(...noOut, ...missIn), color: "#f87171" },
      { d: `M ${missOut[0]} ${missOut[1]} C ${missOut[0] + 55} ${missOut[1]}, ${missOut[0] + 55} ${loopY}, ${missOut[0] - 40} ${loopY} L ${condIn[0] - 70} ${loopY} C ${condIn[0] - 130} ${loopY}, ${condIn[0] - 70} ${condIn[1]}, ${condIn[0]} ${condIn[1]}`, color: "#94a3b8", dashed: true },
    );
  } else {
    paths.push({ d: curve(...dmOut, ...linkIn), color: "#94a3b8" });
  }

  const card = (key: NodeKey, section: number, children: ReactNode, className?: string) => (
    <div key={key} role="button" tabIndex={0}
      onPointerDown={(e) => onDown(e, "node", key)} onPointerMove={onMove} onPointerUp={() => onUp(section)} onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(section); }}
      className={cn("absolute cursor-grab touch-none select-none overflow-hidden rounded-xl bg-white text-slate-800 shadow-md ring-1 ring-black/5 hover:ring-2 hover:ring-primary active:cursor-grabbing dark:bg-zinc-800 dark:text-zinc-100 dark:ring-white/10", className)}
      style={{ left: P(key).x, top: P(key).y, width: SIZE[key].w, height: SIZE[key].h }}>
      {children}
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>👆 Toque num passo para editar · arraste o fundo para mover · role para dar zoom · arraste os cartões</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Diminuir zoom" className="flex h-7 w-7 items-center justify-center rounded-md border bg-card" onClick={() => zoomBy(1 / 1.2)}><Minus className="h-3.5 w-3.5" /></button>
          <span className="w-10 text-center">{Math.round(view.z * 100)}%</span>
          <button type="button" aria-label="Aumentar zoom" className="flex h-7 w-7 items-center justify-center rounded-md border bg-card" onClick={() => zoomBy(1.2)}><Plus className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Ajustar à tela" title="Ajustar à tela" className="flex h-7 w-7 items-center justify-center rounded-md border bg-card" onClick={fit}><Maximize2 className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Reorganizar cartões" title="Reorganizar cartões" className="flex h-7 w-7 items-center justify-center rounded-md border bg-card"
            onClick={() => { setPos(defaultPos(follow)); setTimeout(fit, 0); }}><RotateCcw className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      <div ref={boxRef}
        onPointerDown={(e) => onDown(e, "pan")} onPointerMove={onMove} onPointerUp={() => onUp()} onPointerCancel={() => { drag.current = null; }}
        className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-xl border bg-slate-100 active:cursor-grabbing dark:bg-zinc-900"
        style={{ height: "calc(100vh - 230px)", minHeight: 460 }}>
        <div className="absolute left-0 top-0" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`, transformOrigin: "0 0" }}>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
            <defs>
              {["#94a3b8", "#34d399", "#f87171"].map((c) => (
                <marker key={c} id={`ig-arrow-${c.slice(1)}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
                </marker>
              ))}
            </defs>
            {paths.map((p, i) => (
              <path key={i} d={p.d} fill="none" stroke={p.color} strokeWidth={2} strokeDasharray={p.dashed ? "6 5" : undefined} markerEnd={`url(#ig-arrow-${p.color.slice(1)})`} />
            ))}
          </svg>

          {card("trigger", 1, <>
            <div className="flex items-center gap-1.5 px-3 pt-3 text-xs font-semibold">⚡ Quando...</div>
            <div className="mx-3 mt-2 rounded-lg bg-emerald-100 p-2 text-[11px] text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100">
              <div className="flex items-center gap-1.5 font-semibold"><IgBadge /> O usuário comenta</div>
              <div className="mt-1 text-[10px]" style={clamp(1)}>{post}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {data.keywords.length === 0 ? <i className="text-[10px]">Sem palavra-chave ainda</i> : data.keywords.slice(0, 4).map((k) => (
                  <span key={k} className="rounded-full bg-white/70 px-1.5 text-[10px] dark:bg-black/30">{k}</span>
                ))}
                {data.keywords.length > 4 && <span className="text-[10px]">+{data.keywords.length - 4}</span>}
              </div>
            </div>
            <Metric value={f.comments} label="comentários" />
            <div className="absolute bottom-2 right-3 text-[10px] text-slate-400">Então</div>
          </>)}

          {card("reply", 2, <>
            <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[10px] text-slate-500 dark:text-zinc-400"><IgBadge /> Instagram</div>
            <div className="px-3 text-xs font-semibold">Responder comentário</div>
            <div className="mx-3 mt-2 rounded-md bg-slate-50 p-2 text-[11px] dark:bg-zinc-900/50">
              <div style={clamp(2)}>{replies.length ? `“${replies[0]}”${replies.length > 1 ? ` (+${replies.length - 1})` : ""}` : <i>Não responde em público</i>}</div>
            </div>
            {replies.length > 0 && <Metric value={f.replies} label="respostas" />}
          </>)}

          {card("dm", 3, <>
            <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[10px] text-slate-500 dark:text-zinc-400"><IgBadge /> Instagram</div>
            <div className="px-3 text-xs font-semibold">Enviar mensagem</div>
            <div className="mx-3 mt-2 rounded-md bg-slate-50 p-2 text-[11px] dark:bg-zinc-900/50" style={{ height: 82, overflow: "hidden" }}>
              <div style={clamp(4)}>{data.dm_text || <i>Sem texto ainda</i>}</div>
            </div>
            <MsgButton>{data.dm_button_label || "Botão"}</MsgButton>
            <Metric value={<>{f.dm} <span className="text-[10px] font-normal text-slate-500 dark:text-zinc-400">· {pct(f.clicked, f.dm)} tocaram</span></>} label="enviadas" />
            <Next />
          </>)}

          {follow && card("cond", 4, <>
            <div className="bg-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-900">▽ Condição</div>
            <div className="px-3 pt-2 text-[11px]" style={{ height: 44 }}><span className="mr-1">📷</span>Está seguindo sua conta <b>é verdadeiro</b></div>
            <div className="px-3 text-[10px] text-slate-500 dark:text-zinc-400">O contato não corresponde a nenhuma dessas condições</div>
            <Metric value={<><span className="text-emerald-500">{f.following}</span> <span className="font-normal text-slate-400">/</span> <span className="text-rose-400">{f.notFollowing}</span></>} label="seguem / não seguem" />
          </>)}

          {card("link", 5, <>
            <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[10px] text-slate-500 dark:text-zinc-400"><IgBadge /> Instagram</div>
            <div className="px-3 text-xs font-semibold">Enviar mensagem{follow ? " #1" : " #2"}</div>
            <div className="mx-3 mt-2 rounded-md bg-slate-50 p-2 text-[11px] dark:bg-zinc-900/50" style={{ height: 78, overflow: "hidden" }}>
              <div style={clamp(3)}>{data.final_text || <i>Sem texto ainda</i>}</div>
            </div>
            <MsgButton>{data.final_link_label || "Acessar"} <span className="ml-2 truncate text-[10px] text-sky-500">{data.final_link ? "🔗" : "sem link"}</span></MsgButton>
            <Metric value={<>{f.links} <span className="text-[10px] font-normal text-slate-500 dark:text-zinc-400">· {pct(f.links, f.comments)} dos comentários</span></>} label="links enviados" />
            <Next />
          </>)}

          {follow && card("miss", 4, <>
            <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[10px] text-slate-500 dark:text-zinc-400"><IgBadge /> Instagram</div>
            <div className="px-3 text-xs font-semibold">Enviar mensagem #2</div>
            <div className="mx-3 mt-2 rounded-md bg-slate-50 p-2 text-[11px] dark:bg-zinc-900/50" style={{ height: 78, overflow: "hidden" }}>
              <div style={clamp(3)}>{data.not_following_text}</div>
            </div>
            <MsgButton>{data.not_following_button_label}</MsgButton>
            <Metric value={f.notFollowing} label="convites enviados" />
            <Next />
          </>)}

          <Dot x={tOut[0]} y={tOut[1]} color="#6366f1" />
          <Dot x={dmIn[0]} y={dmIn[1]} />
          <Dot x={dmOut[0]} y={dmOut[1]} />
          {follow ? (
            <>
              <Dot x={condIn[0]} y={condIn[1]} />
              <Dot x={okOut[0]} y={okOut[1]} color="#34d399" />
              <Dot x={noOut[0]} y={noOut[1]} color="#f87171" />
              <Dot x={linkIn[0]} y={linkIn[1]} />
              <Dot x={missIn[0]} y={missIn[1]} />
              <Dot x={missOut[0]} y={missOut[1]} />
              <span className="pointer-events-none absolute whitespace-nowrap rounded bg-white/80 px-1.5 text-[10px] text-slate-500 dark:bg-zinc-800/80" style={{ left: condIn[0] - 70, top: loopY + 4 }}>quem toca de novo volta pra checagem</span>
            </>
          ) : (
            <Dot x={linkIn[0]} y={linkIn[1]} />
          )}
        </div>
      </div>
    </div>
  );
}
