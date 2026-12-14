import { Gift } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useNow } from "@/hooks/use-now";
import { countdownParts, LOCKED_YEAR } from "../lib/annual-reveal";

export function AnnualRankingLock({ isAdmin, onReveal }: { isAdmin: boolean; onReveal: () => void }) {
  const left = countdownParts(useNow({ intervalMs: 1000 }));
  const blocks = [
    { value: left.days, label: "dias" },
    { value: left.hours, label: "horas" },
    { value: left.minutes, label: "min" },
    { value: left.seconds, label: "seg" },
  ];

  return (
    <Card className="border-sidebar/25 bg-sidebar/10">
      <CardContent className="flex flex-col items-center gap-4 px-4 py-10 text-center">
        <Gift className="h-8 w-8" aria-hidden="true" />
        <h3 className="text-2xl font-semibold tracking-tight">A grande revelação vem aí</h3>
        <div className="flex gap-2 sm:gap-3">
          {blocks.map((b) => (
            <div key={b.label} className="w-16 rounded-xl bg-sidebar py-3 text-sidebar-foreground sm:w-20">
              <p className="text-2xl font-bold leading-none tabular-nums sm:text-3xl">{String(b.value).padStart(2, "0")}</p>
              <p className="mt-1.5 text-xs">{b.label}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Ranking anual {LOCKED_YEAR} liberado na noite da confra, 04/01.
        </p>

        {isAdmin ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm">Revelar agora (só admin)</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Revelar o ranking nesta tela?</AlertDialogTitle>
                <AlertDialogDescription>
                  Os nomes e pontos aparecem só neste aparelho. Ao recarregar a página, ele tranca de novo.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={onReveal}>Revelar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </CardContent>
    </Card>
  );
}
