import { UserPlus } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useTeamMembers } from "@/features/data/queries";
import { PmAssigneeSelector } from "@/features/gestao/components/PmAssigneeSelector";

/** Um responsável por etapa; tocar de novo na mesma pessoa tira. */
export function StepAssignee({ value, onChange, label }: { value: string | null; onChange: (id: string | null) => void; label: string }) {
  const team = useTeamMembers().data ?? [];
  const members = team.map((m) => ({ id: m.user_id, name: m.display_name ?? "Sem nome" }));
  const membersMap = Object.fromEntries(team.map((m) => [m.user_id, { name: m.display_name ?? "Sem nome", avatar: m.avatar_url ?? undefined }]));
  const person = value ? membersMap[value] : undefined;

  return (
    <PmAssigneeSelector selectedIds={value ? [value] : []} members={members} membersMap={membersMap} onToggle={(id) => onChange(id === value ? null : id)}>
      <button type="button" aria-label={label} className="flex h-8 w-40 items-center gap-2 rounded-lg border border-dashed border-border/60 px-2 text-xs text-muted-foreground transition hover:bg-accent/40">
        {person ? (
          <>
            <Avatar className="h-5 w-5">
              <AvatarImage src={person.avatar} />
              <AvatarFallback className="bg-primary/20 text-[8px] text-primary">{person.name.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="truncate text-foreground">{person.name}</span>
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" /> Responsável
          </>
        )}
      </button>
    </PmAssigneeSelector>
  );
}
