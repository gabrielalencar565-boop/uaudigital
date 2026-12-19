import { cn } from "@/lib/utils";
import type { Onboarding } from "../hooks/use-onboarding";
import { cardSummary, type Tone } from "../lib/onboarding";

const TONES: Record<Tone, string> = {
  late: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  soon: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  ok: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  next: "border border-border/60 text-muted-foreground",
};

/** Um cliente chegando na lista: prazo, progresso e o que ainda falta. */
export function OnboardingCard({ onboarding, selected, onSelect }: { onboarding: Onboarding; selected: boolean; onSelect: () => void }) {
  const { trail, name } = onboarding;
  const { badge, chips, more } = cardSummary(trail);

  return (
    <button type="button" onClick={onSelect} aria-current={selected}
      className={cn("w-full rounded-2xl border p-3 text-left transition-colors", selected ? "border-violet-500/60 bg-violet-500/10" : "border-border/40 bg-card hover:border-violet-500/30")}>
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium", TONES[badge.tone])}>{badge.label}</span>
      </span>
      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${trail.doneCount} de ${trail.total} etapas feitas`}>
        <span className={cn("block h-full rounded-full", trail.complete ? "bg-emerald-500" : "bg-violet-500")} style={{ width: `${trail.total ? (trail.doneCount / trail.total) * 100 : 0}%` }} />
      </span>
      {chips.length > 0 && (
        <>
          <span className="mt-2 block text-xs text-muted-foreground">Falta:</span>
          <span className="mt-1 flex flex-wrap gap-1">
            {chips.map((chip) => <span key={chip.id} className={cn("max-w-full truncate rounded-md px-2 py-0.5 text-[11px]", TONES[chip.tone])}>{chip.label}</span>)}
            {more > 0 && <span className={cn("rounded-md px-2 py-0.5 text-[11px]", TONES.next)}>+{more}</span>}
          </span>
        </>
      )}
    </button>
  );
}
