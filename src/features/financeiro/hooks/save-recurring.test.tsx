import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useSaveRecurringExpense, type FinExpense } from "./use-financial-data";

let rowsThisMonth: { id: string }[] = [];
const writes: string[] = [];
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const chain: any = {
        select: () => chain, eq: () => chain, or: () => chain,
        insert: () => { writes.push("insert"); return chain; },
        update: () => { writes.push("update"); return chain; },
        then: (done: (v: unknown) => unknown) => done({ data: rowsThisMonth, error: null }),
      };
      return chain;
    },
  },
}));

const original = { id: "v1", series_id: "v1", year: 2026, month: 11, amount: 100, description: "Canva" } as unknown as FinExpense;
const pay = async () => {
  const client = new QueryClient();
  const { result } = renderHook(() => useSaveRecurringExpense(), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await result.current.mutateAsync({ original, year: 2026, month: 12, changes: { status: "pago" } });
};

describe("marcar recorrente como paga", () => {
  beforeEach(() => { writes.length = 0; rowsThisMonth = []; });

  it("cria a versão do mês na primeira vez", async () => {
    await pay();
    expect(writes).toEqual(["insert"]);
  });

  it("se a versão do mês já existe, muda ela em vez de criar outra", async () => {
    rowsThisMonth = [{ id: "v2" }];
    await pay();
    expect(writes).toEqual(["update"]);
  });
});
