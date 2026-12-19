import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { ClientFormDialog, clientSchema, emptyDefaults, useRegisterClient, type ClientFormValues } from "@/features/admin/components/ClientForm";
import { addClientDocument } from "@/features/clientes/hooks/use-client-data";
import { downloadContract, type ContractFileRef } from "../hooks/contract-storage";
import { todayKey, useContractSettings, useLinkClient, useMoveContract } from "../hooks/use-onboarding";
import { blankContract, contractProblems, type ContractData, type PlanFields } from "../lib/contract";
import { contractFile } from "../lib/contract-file";
import { readContract, readCount } from "../lib/contract-read";
import { pdfText } from "../lib/pdf-text";

/** Os serviços que o texto do contrato cobre; dá para desmarcar. */
const CONTRACT_SERVICES = ["Social Media", "Design", "Vídeo", "Copywriting"];

/** O plano do contrato já vem marcado no cadastro. */
function planValues(base: ClientFormValues, plan: PlanFields): ClientFormValues {
  return {
    ...base,
    plan_name: plan.planName,
    monthly_value: plan.tiers[0]?.value || 0,
    contract_months: plan.months || base.contract_months,
    due_day: plan.dueDay || base.due_day,
    services: CONTRACT_SERVICES,
  };
}

/** Com contrato salvo, vem o que foi preenchido nele; sem contrato, o plano padrão do modelo. */
function defaults(name: string, contract?: ContractData | null, standard?: PlanFields): ClientFormValues {
  const base = { ...emptyDefaults, name, contract_start: todayKey() };
  if (!contract) return standard ? planValues(base, standard) : base;
  // o CPF fica só no contrato: as observações do cliente são vistas pela equipe
  const notes = [
    ["Razão social", contract.company], ["CNPJ", contract.cnpj], ["Responsável", contract.repName], ["E-mail", contract.email], ["Telefone", contract.phone],
  ].filter(([, value]) => value.trim()).map(([label, value]) => `${label}: ${value.trim()}`);
  if (contract.tiers.length > 1) notes.push(`Parcelas: ${contract.tiers.map((t) => `${t.installments}x R$ ${t.value}`).join(", depois ")}`);
  return { ...planValues(base, contract), contract_start: contract.startDate || base.contract_start, notes: notes.join("\n").slice(0, 500) };
}

/** A etapa "Cadastrar no Fluxo": o mesmo cadastro da tela de Clientes, ligado ao onboarding. */
export function RegisterClientDialog({ onboardingId, defaultName, contract, attached, onClose }: {
  onboardingId: string; defaultName: string; contract?: ContractData | null; attached?: ContractFileRef | null; onClose: () => void;
}) {
  const client = useRegisterClient();
  const link = useLinkClient();
  const move = useMoveContract();
  const { data: agency } = useContractSettings();
  const ready = contract && !contractProblems(contract).length ? contract : null;
  // sem campos salvos, mas com o contrato anexado: o cadastro sai do próprio arquivo
  const [fromFile, setFromFile] = useState<Partial<ContractData> | null>(null);
  const path = contract ? null : attached?.path ?? null;
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void (async () => {
      try {
        const found = readContract(await pdfText(await downloadContract(path)));
        if (!cancelled && readCount(found) >= 3) setFromFile(found);
      } catch {
        // foto, Word ou PDF ilegível: fica o plano padrão, para conferir
      }
    })();
    return () => { cancelled = true; };
  }, [path]);

  // o modelo e o arquivo chegam depois de abrir: preenchem o que ninguém mexeu
  const values = useMemo(() => {
    const read = !contract && fromFile && agency ? { ...blankContract(agency.plan, todayKey()), ...fromFile } : null;
    return defaults(defaultName, contract ?? read, agency?.plan);
  }, [defaultName, contract, fromFile, agency]);
  const form = useForm<ClientFormValues>({ resolver: zodResolver(clientSchema), defaultValues: values, values, resetOptions: { keepDirtyValues: true } });
  // se a ligação falhar, tentar de novo não pode cadastrar o mesmo cliente duas vezes
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (values: ClientFormValues) => {
    setSaving(true);
    try {
      let clientId = createdId;
      if (!clientId) {
        try {
          clientId = await client.register(values);
        } catch (error) {
          toast.error((error as Error).message);
          return;
        }
        setCreatedId(clientId);
      }
      try {
        await link.mutateAsync({ onboardingId, clientId });
      } catch {
        return; // o aviso da falha já aparece sozinho; o botão vira "tentar de novo"
      }
      // o contrato anexado é o que vale; sem anexo, vai o gerado aqui
      if (attached || (ready && agency)) {
        try {
          if (attached) await move.mutateAsync({ onboardingId, clientId, attached });
          else await addClientDocument(clientId, { title: "Contrato", kind: "contrato", note: "Gerado no onboarding (sem assinatura)", file: await contractFile(ready!, agency!) });
          toast.success("Contrato anexado em Documentos.");
        } catch {
          toast.error("Cliente cadastrado, mas o contrato não foi para os Documentos. Anexe o PDF por lá.");
        }
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ClientFormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Cadastrar no Fluxo"
      description={[
        ready ? "Já vem preenchido pelo contrato."
          : fromFile ? "Preenchido com o que está no contrato anexado. Confira antes de cadastrar."
          : !contract && agency ? "Sem contrato preenchido aqui: veio o plano padrão. Confira antes de cadastrar."
          : "O cliente passa a aparecer em Clientes, no Financeiro e no Magic Number.",
        attached ? "O PDF anexado vai junto para os Documentos." : ready ? "O PDF vai junto para os Documentos." : "",
      ].join(" ").trim()}
      form={form}
      onSubmit={submit}
      showPlan
      submitting={saving}
      submitLabel={createdId ? "Tentar ligar de novo" : "Cadastrar"}
    />
  );
}
