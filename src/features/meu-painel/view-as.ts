import { createContext, useContext } from "react";

import { useSession } from "@/hooks/use-session";

/** Pessoa cujo Meu Painel um admin está olhando. Só leitura: nada é salvo em nome dela. */
export type ViewedPerson = { id: string; name: string; cargos: string[]; avatarUrl: string | null };

type ViewAs = {
  viewing: ViewedPerson | null;
  /** Pessoas que podem ser escolhidas; vazio para quem não é admin. */
  people: { id: string; name: string }[];
  setViewAsId: (id: string | null) => void;
};

export const ViewAsContext = createContext<ViewAs>({ viewing: null, people: [], setViewAsId: () => {} });

export const useViewAs = () => useContext(ViewAsContext);

/** De quem são os dados do painel: da pessoa escolhida no "Ver como" ou de quem está logado. */
export function useViewedUser() {
  const { user } = useSession();
  const { viewing } = useViewAs();
  return { userId: viewing?.id ?? user?.id, viewing };
}
