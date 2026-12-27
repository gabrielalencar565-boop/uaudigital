import { useEffect, useState, type CSSProperties } from "react";
import { Camera } from "lucide-react";

import { cn } from "@/lib/utils";
import { ProgressRing } from "@/components/metrics/ProgressRing";
import { useMagicNumberConfig } from "@/features/data/queries";
import { useMagic2Dashboard } from "@/features/magic2/hooks/use-magic2-dashboard";
import { getCycleMonthYear } from "@/features/magic2/Magic2Panel";
import { NoticeCard } from "@/features/fluxo-uau/NoticeCard";
import { useViewAs, useViewedUser } from "../view-as";
import { usePainelPhoto } from "../hooks/use-painel-photo";
import { ViewAsBar } from "./ViewAsBar";
import { OtherPhotoDialog } from "./OtherPhotoDialog";

type MetricKey = "total" | "done" | "pending" | "overdue";

interface Props {
  greeting: string;
  line: string;
  summary: Record<MetricKey, number>;
  onMetric: (key: MetricKey) => void;
}

const PURPLE = {
  background:
    "linear-gradient(135deg, hsl(var(--brand-glow-1)) 0%, hsl(var(--brand-glow-3)) 60%, hsl(var(--brand-glow-4)) 100%)",
};

// mesmo número do anel de Magic Number do banner atual
function useMonthProgress() {
  const { dayFor } = useMagicNumberConfig();
  const cycle = getCycleMonthYear(new Date(), dayFor);
  const { dashboard } = useMagic2Dashboard(cycle.year, cycle.month);
  return { pct: dashboard.overallPct };
}

/** Personagem de exemplo, enquanto não há uma foto sem fundo. */
function ExamplePerson({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 230" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Personagem de exemplo" className={className} style={style}>
      <path d="M14 230c2-46 20-66 52-74l18-8h32l18 8c32 8 50 28 52 74z" fill="#17151f" />
      <path d="M82 120h36v34c-6 14-30 14-36 0z" fill="#d99a73" />
      <path d="M78 148l22 24 22-24 10 6-18 30-14-12-14 12-18-30z" fill="#2b2834" />
      <ellipse cx="100" cy="86" rx="42" ry="52" fill="#e8b08a" />
      <circle cx="57" cy="92" r="8" fill="#e8b08a" />
      <circle cx="143" cy="92" r="8" fill="#e8b08a" />
      <path d="M56 86c-8-42 12-68 46-68 30 0 48 20 42 66-4-18-8-28-16-36-18 14-46 16-62 8-5 7-8 17-10 30z" fill="#2a1d18" />
      <path d="M62 96c2 30 18 46 38 46s36-16 38-46c-6 18-12 22-20 22-6-6-30-6-36 0-8 0-14-4-20-22z" fill="#2a1d18" opacity="0.85" />
      <path d="M72 76q10-6 20 0M108 76q10-6 20 0" stroke="#2a1d18" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="82" cy="88" r="4" fill="#2a1d18" />
      <circle cx="118" cy="88" r="4" fill="#2a1d18" />
      <path d="M100 90v14q-4 4-8 2" stroke="#c4845c" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M88 122q12 8 24 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const STATS: { key: MetricKey; label: string; bar: string }[] = [
  { key: "total", label: "Tarefas", bar: "bg-sky-300" },
  { key: "done", label: "Concluídas", bar: "bg-emerald-300" },
  { key: "pending", label: "Pendentes", bar: "bg-amber-300" },
  { key: "overdue", label: "Atrasadas", bar: "bg-red-400" },
];

function Stat({ st, value, onClick }: { st: (typeof STATS)[number]; value: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-w-0 rounded-xl px-1 py-1.5 text-left transition hover:bg-white/10 xl:px-2.5">
      <span className="block text-xl font-bold leading-none tabular-nums">{value}</span>
      <span className="mt-1 block truncate text-[10px] text-white/80 xl:text-[11px]">{st.label}</span>
      <span className={cn("mt-1 block h-0.5 w-5 rounded-full", st.bar)} />
    </button>
  );
}

/** Topo do Meu Painel: bloco grande (frase e tarefas num vidro à esquerda, foto à direita saindo por cima) + notícias e metas ao lado. */
// ☀️ de manhã, 🌤️ à tarde, 🌙 à noite
const greetingEmoji = (greeting: string) => (greeting.startsWith("Bom dia") ? "☀️" : greeting.startsWith("Boa tarde") ? "🌤️" : "🌙");

const GLASS = "border border-white/20 bg-white/10 backdrop-blur-xl";

export function PainelTopBanner(p: Props) {
  const month = useMonthProgress();
  const { viewing, people } = useViewAs();
  const { userId } = useViewedUser();
  const photoOf = usePainelPhoto(userId);
  const { adjust } = photoOf;
  const [editing, setEditing] = useState(false);
  // a foto sempre vai até a base do bloco; texto e vidro podem passar por cima dela
  const photo = "absolute bottom-0 -right-[18%] h-[calc(100%+2rem)] w-auto max-w-none sm:right-0 sm:h-[calc(100%+var(--photo-size))] sm:[transform:translate(var(--photo-x),var(--photo-y))]";
  const photoStyle = { "--photo-size": `${adjust.size}px`, "--photo-x": `${adjust.side}px`, "--photo-y": `${adjust.down}px` } as CSSProperties;
  // com o "Ver como" sobra uma faixa acima do bloco para o seletor
  const headroom = { "--headroom": `${Math.max(people.length ? 44 : 0, !photoOf.url && (photoOf.avatar || viewing) ? 0 : adjust.size - adjust.down + 8)}px` } as CSSProperties;

  return (
    <div className="relative space-y-3">
      <div className="absolute left-0 top-0 z-30">
        <ViewAsBar />
      </div>
      <div className="grid gap-4 pt-12 sm:pt-[var(--headroom)] lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" style={headroom}>
        <div className="relative flex min-w-0 flex-col justify-between rounded-[28px] text-white sm:min-h-[240px]" style={PURPLE}>
          {/* a foto passa por cima do bloco; só a base e a direita são cortadas, no formato dele */}
          <div className="pointer-events-none absolute inset-0" style={{ clipPath: "inset(-300px 0 0 -300px round 0 0 28px 28px)" }}>
            {photoOf.url ? (
              <img src={photoOf.url} alt="" className={photo} style={photoStyle} />
            ) : photoOf.avatar || viewing ? (
              <span className="absolute right-8 top-14 grid h-20 w-20 place-items-center overflow-hidden rounded-full border-4 border-white/25 bg-white/15 text-xl font-semibold">
                {photoOf.avatar ? <img src={photoOf.avatar} alt="" className="h-full w-full object-cover" /> : viewing!.name.slice(0, 2).toUpperCase()}
              </span>
            ) : (
              <ExamplePerson className={photo} style={photoStyle} />
            )}
          </div>

          <div className="relative z-10 min-w-0 max-w-[68%] p-5 pb-4 sm:max-w-[62%] sm:p-6 lg:p-8 lg:pb-6">
            <h2 className="break-words text-2xl font-semibold leading-tight tracking-tight xl:text-3xl">
              {p.greeting}{"\u00A0"}<span aria-hidden>{greetingEmoji(p.greeting)}</span>
            </h2>
            <p className="mt-2 text-[13px] text-white/75 sm:text-sm">{p.line}</p>
          </div>

          {/* dois vidros de ponta a ponta, por cima da foto; os números numa linha só (no celular, o Magic Number vai em cima) */}
          <div className="relative z-20 m-4 mt-0 flex min-w-0 flex-col gap-2 sm:m-6 sm:mt-0 sm:flex-row sm:items-stretch lg:m-8 lg:mt-0">
            <div className={cn("flex shrink-0 items-center gap-2.5 rounded-2xl px-3 py-1.5 sm:w-[5.75rem] sm:flex-col sm:justify-center sm:gap-1 sm:px-1", GLASS)}>
              <ProgressRing value={month.pct} size={40} stroke={4} trackColor="rgba(255,255,255,0.25)" label={<span className="text-[10px] font-bold text-white">{month.pct}%</span>} />
              <span className="whitespace-nowrap text-xs text-white/80 sm:text-[10px]">Magic Number</span>
            </div>
            <div className={cn("grid min-w-0 flex-1 grid-cols-4 rounded-2xl p-1 pl-2", GLASS)}>
              {STATS.map((st) => (
                <Stat key={st.key} st={st} value={p.summary[st.key]} onClick={() => p.onMetric(st.key)} />
              ))}
            </div>
          </div>

          {/* cada pessoa troca a própria foto só em "Editar perfil"; aqui é só o admin mexendo na de outra, em "Ver como" */}
          {viewing && (
            <button type="button" onClick={() => setEditing(true)} className="absolute right-3 top-3 z-30 flex h-8 items-center gap-1.5 rounded-full bg-black/45 px-3 text-xs font-medium hover:bg-black/65">
              <Camera className="h-3.5 w-3.5" aria-hidden /> Editar foto
            </button>
          )}
        </div>

        <div className="flex min-w-0 flex-col">
          <NoticeCard />
        </div>
      </div>
      {viewing && editing && <OtherPhotoDialog photo={photoOf} name={viewing.name} onClose={() => setEditing(false)} />}
    </div>
  );
}
