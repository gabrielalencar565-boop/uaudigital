/** Envio do contrato para assinatura pela Autentique, através da função `contract-signature`. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Signer } from "../../../../supabase/functions/_shared/autentique";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

export type { Signer };
export type Signature = { sandbox: boolean; signers: Signer[]; created_at: string; signed_path: string | null };

export async function callSignature<T>(body: FormData | Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("contract-signature", { body });
  if (!error) return data as T;
  // o motivo vem no corpo da resposta
  const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
  throw new Error(reason?.error ?? error.message);
}

export function useSignatureSetup() {
  return useQuery({
    queryKey: ["contract_signature_setup"],
    retry: false,
    queryFn: () => callSignature<{ configured: boolean; sandbox: boolean }>({ action: "status" }),
  });
}

export function useSignature(onboardingId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["contract_signature", onboardingId],
    enabled,
    queryFn: async (): Promise<Signature | null> => {
      const { data, error } = await sb.from("contract_signatures").select("sandbox, signers, created_at, signed_path").eq("onboarding_id", onboardingId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSignatureAction(onboardingId: string, clientId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { action: "refresh" | "cancel" } | { action: "send"; clientSigner: string; file: File }) => {
      if (input.action !== "send") return callSignature({ action: input.action, onboardingId });
      const form = new FormData();
      form.append("onboardingId", onboardingId);
      form.append("clientSigner", input.clientSigner);
      form.append("file", input.file);
      return callSignature(form);
    },
    onSuccess: (data) => {
      const { warning } = (data ?? {}) as { warning?: string };
      if (warning) toast.warning(warning);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["contract_signature", onboardingId] });
      qc.invalidateQueries({ queryKey: ["onboardings"] });
      if (clientId) qc.invalidateQueries({ queryKey: ["client_documents", clientId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
