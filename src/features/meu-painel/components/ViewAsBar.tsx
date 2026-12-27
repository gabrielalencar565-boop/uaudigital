import { Eye, X } from "lucide-react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useViewAs } from "../view-as";

const MINE = "eu";

export function ViewAsBar() {
  const { viewing, people, setViewAsId } = useViewAs();
  if (people.length === 0) return null;
  return (
    <div className="flex items-center gap-2">
      <Select value={viewing?.id ?? MINE} onValueChange={(v) => setViewAsId(v === MINE ? null : v)}>
        <SelectTrigger aria-label="Ver como" className={cn("h-8 w-auto gap-2 rounded-full bg-card px-3 text-xs", viewing && "border-amber-400/60")}>
          <Eye className={cn("h-3.5 w-3.5", viewing ? "text-amber-500" : "text-muted-foreground")} aria-hidden />
          <span className="text-muted-foreground">Ver como</span>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={MINE}>Eu</SelectItem>
          {people.map((p) => (
            <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {viewing && (
        <button type="button" onClick={() => setViewAsId(null)} className="flex h-8 items-center gap-1 rounded-full bg-amber-500/15 px-3 text-[11px] font-medium text-amber-600 hover:bg-amber-500/25 dark:text-amber-300">
          Voltar pro meu
          <X className="h-3 w-3" aria-hidden />
        </button>
      )}
    </div>
  );
}
