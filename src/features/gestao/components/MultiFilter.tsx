import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface MultiFilterOption {
  id: string;
  name: string;
  icon?: ReactNode;
}

interface MultiFilterProps {
  options: MultiFilterOption[];
  /** Vazio = todos. */
  selected: string[];
  onChange: (next: string[]) => void;
  allLabel: string;
  /** Nome no plural, para o botão com mais de um marcado ("3 clientes"). */
  countLabel: string;
  searchPlaceholder: string;
  /** Para telas que só mostram um por vez: marcar outro troca a escolha. */
  single?: boolean;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Box({ checked }: { checked: boolean }) {
  return (
    <span className={cn("mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border", checked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
      {checked && <Check className="h-3 w-3" />}
    </span>
  );
}

export function MultiFilter({ options, selected, onChange, allLabel, countLabel, searchPlaceholder, single }: MultiFilterProps) {
  const chosen = options.filter((o) => selected.includes(o.id));
  const label = chosen.length === 0 ? allLabel : chosen.length === 1 ? chosen[0].name : `${chosen.length} ${countLabel}`;

  const toggle = (id: string) => {
    const isOn = selected.includes(id);
    if (single) onChange(isOn ? [] : [id]);
    else onChange(isOn ? selected.filter((s) => s !== id) : [...selected, id]);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 w-auto min-w-[140px] max-w-[240px] items-center justify-between gap-2 rounded-full border border-border/30 bg-background/60 px-3 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
            chosen.length > 0 && "border-primary/60",
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="w-64 p-0">
        <Command filter={(_value, search, keywords) => (normalize((keywords ?? []).join(" ")).includes(normalize(search)) ? 1 : 0)}>
          <CommandInput placeholder={searchPlaceholder} className="h-9" />
          <CommandList>
            <CommandEmpty>Nada encontrado.</CommandEmpty>
            <CommandGroup>
              <CommandItem value="__all__" keywords={[allLabel]} onSelect={() => onChange([])}>
                <Box checked={chosen.length === 0} />
                {allLabel}
              </CommandItem>
              {options.map((o) => (
                <CommandItem key={o.id} value={o.id} keywords={[o.name]} onSelect={() => toggle(o.id)}>
                  <Box checked={selected.includes(o.id)} />
                  {o.icon && <span className="mr-2 shrink-0">{o.icon}</span>}
                  <span className="truncate">{o.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
