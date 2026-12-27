import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useViewedUser } from "@/features/meu-painel/view-as";
import { isFilled } from "@/features/plano-mes/lib/month-plan";
import type { AgencyData, ContractData } from "../lib/contract";
import {
  deleteOnboarding, moveContractToClient, removeContract, saveContractFields, splitContractRow, uploadContract, type ContractFileRef,
} from "./contract-storage";
import { DEFAULT_STEPS, buildTrail, shiftDate, type StepAction, type StepRow, type TemplateStep } from "../lib/onboarding";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

export const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const KEY = ["onboardings"];
const TEMPLATE_KEY = ["onboarding_template"];

export type Onboarding = { id: string; name: string; startedOn: string; clientId: string | null; contract: ContractData | null; attached: ContractFileRef | null; documented?: boolean; trail: ReturnType<typeof buildTrail> };

/** Todos os onboardings da agência, já com o que o Fluxo consegue marcar sozinho. */
export function useOnboardings() {
  const query = useQuery({
    queryKey: KEY,
    // um contrato anexado ou um plano salvo em outra tela tem de aparecer ao voltar
    staleTime: 0,
    queryFn: async (): Promise<Onboarding[]> => {
      const [onboardings, steps, contracts] = await Promise.all([
        sb.from("onboardings").select("id, name, started_on, client_id").order("started_on"),
        sb.from("onboarding_steps").select("id, onboarding_id, position, title, who, due_on, action, done_at, assignee_id"),
        // só quem pode ver contratos enxerga; para os outros vem vazio
        sb.from("onboarding_contracts").select("onboarding_id, data"),
      ]);
      if (onboardings.error) throw onboardings.error;
      if (steps.error) throw steps.error;
      if (contracts.error) throw contracts.error;

      const clientIds = onboardings.data.map((o: { client_id: string | null }) => o.client_id).filter(Boolean);
      let documents: { client_id: string; kind: string }[] = [];
      let plans: { client_id: string; month: string }[] = [];
      let instagram: { client_id: string; status: string }[] = [];
      if (clientIds.length) {
        const [d, p, ig] = await Promise.all([
          sb.from("client_documents").select("client_id, kind").in("client_id", clientIds),
          sb.from("client_month_plans").select("*").in("client_id", clientIds),
          // se a consulta ao Instagram falhar, a lista abre mesmo assim; a etapa só não se marca sozinha
          supabase.functions.invoke("instagram-connect", { body: { action: "status" } }),
        ]);
        if (d.error) throw d.error;
        if (p.error) throw p.error;
        documents = d.data;
        plans = p.data;
        instagram = ig.data?.connections ?? [];
      }

      return onboardings.data.map((o: { id: string; name: string; started_on: string; client_id: string | null }) => {
        const has = (kind: string) => documents.some((d) => d.client_id === o.client_id && d.kind === kind);
        const found: Partial<Record<StepAction, boolean>> = {
          cadastrar: !!o.client_id,
          briefing: has("briefing"),
          acessos: instagram.some((c) => c.client_id === o.client_id && c.status === "active"),
          planejamento: plans.some((p) => p.client_id === o.client_id && p.month >= `${o.started_on.slice(0, 7)}-01` && isFilled(p as never)),
        };
        const own: StepRow[] = steps.data.filter((s: { onboarding_id: string }) => s.onboarding_id === o.id);
        const { contract, attached } = splitContractRow(contracts.data.find((c: { onboarding_id: string }) => c.onboarding_id === o.id)?.data);
        return { id: o.id, name: o.name, startedOn: o.started_on, clientId: o.client_id, contract, attached, documented: has("contrato"), trail: buildTrail(own, found, o.started_on, todayKey()) };
      });
    },
  });
  return { onboardings: query.data ?? [], isLoading: query.isLoading, error: query.error };
}

/** As etapas que valem para os próximos onboardings. */
export function useTemplate() {
  return useQuery({
    queryKey: TEMPLATE_KEY,
    queryFn: async (): Promise<TemplateStep[]> => {
      const { data, error } = await sb.from("onboarding_templates").select("steps").maybeSingle();
      if (error) throw error;
      return data?.steps ?? DEFAULT_STEPS;
    },
  });
}

function useWrite<T, R = unknown>(run: (input: T) => PromiseLike<{ data?: R; error: { message: string } | null }>, failure: string, queryKey = KEY) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: T) => {
      const { data, error } = await run(input);
      if (error) throw error;
      return data as R;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (e: Error) => toast.error(`${failure}: ${e.message}`),
  });
}

export const useSaveTemplate = () =>
  useWrite<TemplateStep[]>((steps) => sb.from("onboarding_templates").upsert({ steps, updated_at: new Date().toISOString() }, { onConflict: "agency_id" }), "Não deu para salvar as etapas", TEMPLATE_KEY);

export const useStartOnboarding = () =>
  useWrite<{ name: string; startedOn: string; steps: TemplateStep[] }, string>(({ name, startedOn, steps }) => sb.rpc("start_onboarding", { p_name: name, p_started_on: startedOn, p_steps: steps }), "Não deu para iniciar o onboarding");

export const useSetDueDate = () =>
  useWrite<{ stepId: string; dueOn: string }>(({ stepId, dueOn }) => sb.from("onboarding_steps").update({ due_on: dueOn }).eq("id", stepId), "Não deu para mudar o prazo");

export function useSetStartDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ onboarding, startedOn }: { onboarding: Onboarding; startedOn: string }) => {
      const steps = (to: string) => onboarding.trail.steps.map((s) => ({
        id: s.id, onboarding_id: onboarding.id, position: s.position, title: s.title, due_on: shiftDate(s.due_on, onboarding.startedOn, to),
      }));
      // uma chamada só para todos os prazos: ou andam juntos ou nenhum anda
      const moved = await sb.from("onboarding_steps").upsert(steps(startedOn));
      if (moved.error) throw moved.error;
      const saved = await sb.from("onboardings").update({ started_on: startedOn }).eq("id", onboarding.id);
      if (saved.error) {
        // volta os prazos para não ficarem descasados da data de início
        await sb.from("onboarding_steps").upsert(steps(onboarding.startedOn));
        throw saved.error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e: Error) => toast.error(`Não deu para mudar a data: ${e.message}`),
  });
}

export const useSetStepDone = () =>
  useWrite<{ stepId: string; done: boolean; doneOn?: string }>(({ stepId, done, doneOn }) => sb.from("onboarding_steps")
    .update({ done_at: !done ? null : doneOn ? `${doneOn}T12:00:00-03:00` : new Date().toISOString() }).eq("id", stepId), "Não deu para salvar a etapa");

export const useSetAssignee = () =>
  useWrite<{ stepId: string; assigneeId: string | null }>(({ stepId, assigneeId }) => sb.from("onboarding_steps").update({ assignee_id: assigneeId }).eq("id", stepId), "Não deu para salvar o responsável");

/** Etapas em aberto que estão no nome da pessoa, para Minhas tarefas. */
export function useMyOnboardingSteps() {
  // no Meu Painel, um admin pode estar vendo as etapas de outra pessoa
  const { userId } = useViewedUser();
  const { onboardings } = useOnboardings();
  return onboardings
    .flatMap((o) => o.trail.steps.filter((s) => !s.done && s.assignee_id === userId && s.dueOn).map((step) => ({ step, onboarding: o })))
    .sort((a, b) => a.step.dueOn!.localeCompare(b.step.dueOn!));
}

export const useLinkClient = () =>
  useWrite<{ onboardingId: string; clientId: string }>(({ onboardingId, clientId }) => sb.from("onboardings").update({ client_id: clientId }).eq("id", onboardingId), "O cliente foi cadastrado, mas não ligou ao onboarding");

export const useCancelOnboarding = () =>
  useWrite<string>((id) => deleteOnboarding(id), "Não deu para cancelar");

/** Dados da UAU e o texto do contrato, guardados no banco (só administradores). */
export function useContractSettings() {
  return useQuery({
    queryKey: ["agency_contract_settings"],
    queryFn: async (): Promise<AgencyData | null> => {
      const { data, error } = await sb.from("agency_contract_settings").select("data").maybeSingle();
      if (error) throw error;
      return data?.data ?? null;
    },
  });
}

// as funções do contrato avisam a falha lançando; o useWrite espera `{ error }`
const wrapped = (run: Promise<void>) => run.then(() => ({ error: null }));

export const useSaveContract = () =>
  useWrite<{ onboardingId: string; data: ContractData }>(({ onboardingId, data }) => wrapped(saveContractFields(onboardingId, data)), "Não deu para salvar o contrato");

export const useDeleteContract = () =>
  useWrite<string>((onboardingId) => wrapped(saveContractFields(onboardingId, null)), "Não deu para apagar o contrato");

export const useAttachContract = () =>
  useWrite<{ onboardingId: string; file: File }>(({ onboardingId, file }) => wrapped(uploadContract(onboardingId, file)), "Não deu para anexar o contrato");

export const useRemoveAttached = () =>
  useWrite<string>((onboardingId) => wrapped(removeContract(onboardingId)), "Não deu para remover o contrato");

export function useMoveContract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ onboardingId, clientId, attached }: { onboardingId: string; clientId: string; attached: ContractFileRef }) =>
      moveContractToClient(onboardingId, clientId, attached),
    onSettled: (_data, _error, { clientId }) => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["client_documents", clientId] });
    },
  });
}
