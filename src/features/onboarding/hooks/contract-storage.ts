/**
 * O que o onboarding guarda do contrato: os blocos preenchidos e, se foi feito por fora, o PDF anexado.
 * Os dois dividem a mesma linha (`data.file` é o anexo), então gravar um não pode apagar o outro.
 */
import { supabase } from "@/integrations/supabase/client";
import type { ContractData } from "../lib/contract";
import { callSignature } from "./use-signature";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;
const BUCKET = "client-documents";
export const MAX_CONTRACT_BYTES = 50 * 1024 * 1024;

export type ContractFileRef = { path: string; name: string; size: number };

export function splitContractRow(data: Record<string, unknown> | null | undefined) {
  const { file, ...fields } = data ?? {};
  return {
    contract: Object.keys(fields).length ? (fields as unknown as ContractData) : null,
    attached: (file as ContractFileRef | undefined) ?? null,
  };
}

async function readRow(onboardingId: string) {
  const { data, error } = await sb.from("onboarding_contracts").select("data").eq("onboarding_id", onboardingId).maybeSingle();
  if (error) throw error;
  return splitContractRow(data?.data);
}

async function writeRow(onboardingId: string, contract: ContractData | null, attached: ContractFileRef | null) {
  const table = sb.from("onboarding_contracts");
  const { error } = !contract && !attached
    ? await table.delete().eq("onboarding_id", onboardingId)
    : await table.upsert({ onboarding_id: onboardingId, data: { ...contract, ...(attached && { file: attached }) }, updated_at: new Date().toISOString() }, { onConflict: "onboarding_id" });
  if (error) throw error;
}

/** Só apaga o arquivo se nenhum documento de cliente apontar para ele. */
async function discard(path: string) {
  const { data, error } = await sb.from("client_documents").select("id").eq("storage_path", path);
  if (error || data?.length) return;
  await supabase.storage.from(BUCKET).remove([path]);
}

export async function saveContractFields(onboardingId: string, contract: ContractData | null) {
  const current = await readRow(onboardingId);
  await writeRow(onboardingId, contract, current.attached);
}

export async function uploadContract(onboardingId: string, file: File) {
  if (file.size > MAX_CONTRACT_BYTES) throw new Error("O arquivo passa de 50 MB.");
  const { data: agencyId, error: agencyError } = await sb.rpc("current_agency_id");
  if (agencyError || !agencyId) throw new Error("Não foi possível identificar a agência.");
  const current = await readRow(onboardingId);
  const path = `${agencyId}/onboarding/${onboardingId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  try {
    await writeRow(onboardingId, current.contract, { path, name: file.name, size: file.size });
  } catch (failure) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw failure;
  }
  if (current.attached) await discard(current.attached.path);
}

export async function removeContract(onboardingId: string) {
  const current = await readRow(onboardingId);
  if (!current.attached) return;
  await writeRow(onboardingId, current.contract, null);
  await discard(current.attached.path);
}

/** No cadastro, o PDF anexado passa a morar nos Documentos do cliente. */
export async function moveContractToClient(onboardingId: string, clientId: string, attached: ContractFileRef) {
  const { error } = await sb.from("client_documents").insert({
    client_id: clientId, title: "Contrato", kind: "contrato", note: "Anexado no onboarding", url: null,
    storage_path: attached.path, file_name: attached.name, file_size: attached.size,
  });
  if (error) throw error;
  const current = await readRow(onboardingId);
  await writeRow(onboardingId, current.contract, null);
}

/** Cancelar o onboarding leva junto o PDF que ainda não foi para nenhum cliente. */
export async function deleteOnboarding(onboardingId: string) {
  const current = await readRow(onboardingId).catch(() => null);
  // um envio em aberto na Autentique também sai; sem a assinatura configurada, não há o que apagar
  await callSignature({ action: "cancel", onboardingId }).catch(() => null);
  const { error } = await sb.from("onboardings").delete().eq("id", onboardingId);
  if (error) return { error };
  if (current?.attached) await discard(current.attached.path);
  return { error: null };
}

export async function downloadContract(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  return data;
}
