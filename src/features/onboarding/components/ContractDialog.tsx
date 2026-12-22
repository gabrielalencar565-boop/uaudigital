import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { todayKey, useContractSettings, useDeleteContract, useSaveContract, type Onboarding } from "../hooks/use-onboarding";
import { blankContract, brDate, contractEnd, contractProblems, contractTotal, dueDates, looksLikeCnpj, looksLikeCpf, money, type AgencyData, type ContractData } from "../lib/contract";
import { contractFile, downloadFile } from "../lib/contract-file";
import { readContract, readCount, readMissing } from "../lib/contract-read";
import { pdfText } from "../lib/pdf-text";
import { downloadContract } from "../hooks/contract-storage";
import { AttachButton, AttachedContract, ClientFiles } from "./ContractAttachment";
import { SignatureBox } from "./SignatureBox";
import { useClientDocuments } from "@/features/clientes/hooks/use-client-data";

type TextKey = "company" | "cnpj" | "address" | "cep" | "city" | "uf" | "repName" | "repCpf" | "repAddress" | "email" | "phone" | "planName";
type NumberKey = "postsMin" | "postsMax" | "recordings" | "months" | "dueDay";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-border/40 p-3">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div className="grid gap-3 sm:grid-cols-6">{children}</div>
    </fieldset>
  );
}

function Field({ label, id, className = "sm:col-span-3", warning, children }: { label: string; id?: string; className?: string; warning?: string | false; children: ReactNode }) {
  return (
    <div className={`space-y-1 ${className}`}>
      <Label htmlFor={id} className="text-xs">{label}</Label>
      {children}
      {warning && <p className="text-xs text-amber-500">{warning}</p>}
    </div>
  );
}

function ContractForm({ onboarding, agency, onClose }: { onboarding: Onboarding; agency: AgencyData; onClose: () => void }) {
  const save = useSaveContract();
  const remove = useDeleteContract();
  const [data, setData] = useState<ContractData>(() => onboarding.contract ?? blankContract(agency.plan, todayKey()));
  const [making, setMaking] = useState(false);
  const [reading, setReading] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const set = <K extends keyof ContractData>(key: K, value: ContractData[K]) => setData((d) => ({ ...d, [key]: value }));
  const setTier = (index: number, patch: Partial<ContractData["tiers"][number]>) => set("tiers", data.tiers.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  const problems = contractProblems(data);
  const busy = save.isPending || remove.isPending || making || reading;

  const text = (key: TextKey, label: string, className?: string, warning?: string | false) => (
    <Field label={label} id={`contrato-${key}`} className={className} warning={warning}>
      <Input id={`contrato-${key}`} value={data[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const number = (key: NumberKey, label: string, className = "sm:col-span-2") => (
    <Field label={label} id={`contrato-${key}`} className={className}>
      <Input id={`contrato-${key}`} type="number" min={0} value={data[key] || ""} onChange={(e) => set(key, Number(e.target.value))} />
    </Field>
  );

  const submit = async (download: boolean) => {
    if (download && problems.length) return toast.error(problems[0]);
    setMaking(true);
    try {
      await save.mutateAsync({ onboardingId: onboarding.id, data });
    } catch {
      setMaking(false);
      return; // o aviso da falha já aparece sozinho
    }
    try {
      if (download) downloadFile(await contractFile(data, agency));
      else toast.success("Contrato salvo.");
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setMaking(false);
    }
  };

  /** Lê o PDF, preenche o que reconhecer e já salva. */
  const fill = async (source: () => Promise<Blob>) => {
    setReading(true);
    try {
      const found = readContract(await pdfText(await source()));
      if (readCount(found) < 3) return toast.info("Não consegui ler os dados deste arquivo. Funciona com PDF de texto no modelo da UAU; foto ou escaneado não.");
      const next = { ...data, ...found };
      setData(next);
      setMissing(readMissing(found));
      await save.mutateAsync({ onboardingId: onboarding.id, data: next });
      toast.success("Preenchi e salvei com o que está no contrato. Confira os campos.");
    } catch {
      toast.error("Não deu para ler o arquivo.");
    } finally {
      setReading(false);
    }
  };
  const fromPath = (path: string) => void fill(() => downloadContract(path));
  const attached = (file: File) => {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) void fill(async () => file);
  };

  // anexado e ainda sem campos: lê sozinho, uma vez, ao abrir
  const autoRead = useRef(false);
  useEffect(() => {
    if (autoRead.current || onboarding.contract || !onboarding.attached) return;
    autoRead.current = true;
    fromPath(onboarding.attached.path);
  });

  const erase = async () => {
    try {
      await remove.mutateAsync(onboarding.id);
    } catch {
      return; // o aviso da falha já aparece sozinho
    }
    toast.success("Contrato apagado.");
    onClose();
  };

  // para assinar vale o PDF feito por fora; sem ele, o gerado com os campos
  const documents = useClientDocuments(onboarding.clientId ?? "");
  const outside = onboarding.clientId
    ? documents.data?.find((doc) => doc.kind === "contrato" && doc.storage_path && /\.pdf$/i.test(doc.file_name ?? ""))
    : null;
  const toSign = outside ? { path: outside.storage_path!, name: outside.file_name! }
    : !onboarding.clientId && onboarding.attached && /\.pdf$/i.test(onboarding.attached.name) ? onboarding.attached
    : null;
  const signFile = async () => {
    if (toSign) return new File([await downloadContract(toSign.path)], toSign.name, { type: "application/pdf" });
    await save.mutateAsync({ onboardingId: onboarding.id, data });
    return contractFile(data, agency);
  };

  const summary = !problems.length
    ? `Total ${money(contractTotal(data.tiers))} · 1º vencimento ${brDate(dueDates(data)[0])} · vai até ${brDate(contractEnd(data.startDate, data.months))}`
    : null;

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(true); }}>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border/60 p-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Já fez o contrato por fora?</p>
          {onboarding.clientId ? <ClientFiles clientId={onboarding.clientId} kind="contrato" onRead={fromPath} emptyText="O arquivo vai para os Documentos do cliente." />
            : onboarding.attached ? <AttachedContract onboardingId={onboarding.id} file={onboarding.attached} onRead={() => fromPath(onboarding.attached!.path)} />
            : <p className="text-xs text-muted-foreground">Anexe o PDF que eu preencho os campos com o que está nele.</p>}
          {reading && <p className="mt-1 text-xs text-violet-400">Lendo o contrato…</p>}
          {!reading && !!missing.length && <p className="mt-1 text-xs text-amber-500">O arquivo não traz: {missing.join(", ")}. O que aparece nesses campos não veio dele; confira.</p>}
        </div>
        {(onboarding.clientId || !onboarding.attached) && <AttachButton onboardingId={onboarding.id} clientId={onboarding.clientId} onAttached={attached} />}
      </div>

      <SignatureBox onboardingId={onboarding.id} clientId={onboarding.clientId} signerName={data.repName} phone={data.phone} getFile={signFile}
        fileLabel={toSign ? `o arquivo ${toSign.name}` : problems.length ? null : "o PDF gerado com os campos abaixo"} />

      <Block title="Empresa do cliente">
        {text("company", "Razão social", "sm:col-span-4")}
        {text("cnpj", "CNPJ", "sm:col-span-2", !!data.cnpj && !looksLikeCnpj(data.cnpj) && "Confira o CNPJ: os dígitos não batem.")}
        {text("address", "Endereço (rua, número, bairro)", "sm:col-span-6")}
        {text("cep", "CEP", "sm:col-span-2")}
        {text("city", "Cidade", "sm:col-span-3")}
        {text("uf", "UF", "sm:col-span-1")}
      </Block>

      <Block title="Quem assina pelo cliente">
        {text("repName", "Nome completo", "sm:col-span-4")}
        {text("repCpf", "CPF", "sm:col-span-2", !!data.repCpf && !looksLikeCpf(data.repCpf) && "Confira o CPF: os dígitos não batem.")}
        <Field label="No texto, tratar como" id="contrato-genero" className="sm:col-span-2">
          <select id="contrato-genero" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={data.repFemale ? "f" : "m"} onChange={(e) => set("repFemale", e.target.value === "f")}>
            <option value="m">inscrito (masculino)</option>
            <option value="f">inscrita (feminino)</option>
          </select>
        </Field>
        {text("repAddress", "Endereço de quem assina (vazio = o da empresa)", "sm:col-span-4")}
        {text("email", "E-mail", "sm:col-span-3")}
        {text("phone", "Telefone / WhatsApp", "sm:col-span-3")}
      </Block>

      <Block title="Plano">
        {text("planName", "Nome do plano", "sm:col-span-6")}
        {number("postsMin", "Publicações (mínimo)")}
        {number("postsMax", "Publicações (máximo)")}
        {number("recordings", "Diárias de gravação / mês")}
      </Block>

      <Block title="Valor e prazo">
        <Field label="Começa em" className="sm:col-span-2">
          <DatePicker value={data.startDate} onChange={(v) => set("startDate", v)} className="h-10 w-full" />
        </Field>
        {number("months", "Vigência (meses)")}
        {number("dueDay", "Vence todo dia")}
        {data.tiers.map((tier, i) => (
          <div key={i} className="flex items-end gap-2 sm:col-span-6">
            <Field label="Parcelas" id={`contrato-parcelas-${i}`} className="w-24">
              <Input id={`contrato-parcelas-${i}`} type="number" min={1} value={tier.installments || ""} onChange={(e) => setTier(i, { installments: Number(e.target.value) })} />
            </Field>
            <Field label="Valor de cada uma (R$)" id={`contrato-valor-${i}`} className="flex-1">
              <Input id={`contrato-valor-${i}`} type="number" min={0} step="0.01" value={tier.value || ""} onChange={(e) => setTier(i, { value: Number(e.target.value) })} />
            </Field>
            {data.tiers.length > 1 && (
              <Button type="button" variant="ghost" size="icon" aria-label={`Remover faixa ${i + 1}`} onClick={() => set("tiers", data.tiers.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
        {data.tiers.length < 4 && (
          <Button type="button" variant="ghost" size="sm" className="gap-1 sm:col-span-3 sm:justify-self-start" onClick={() => set("tiers", [...data.tiers, { installments: 1, value: 0 }])}>
            <Plus className="h-4 w-4" /> Outro valor em parte das parcelas
          </Button>
        )}
        <Field label="Data no rodapé (vazio = a de início)" className="sm:col-span-3 sm:col-start-4">
          <DatePicker value={data.signDate} onChange={(v) => set("signDate", v)} className="h-10 w-full" />
        </Field>
      </Block>

      <p className="text-xs text-muted-foreground" role="status">{summary ?? problems[0]}</p>

      <DialogFooter className="gap-2">
        {onboarding.contract && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" className="gap-1.5 text-destructive sm:mr-auto" disabled={busy}><Trash2 className="h-4 w-4" /> Apagar contrato</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Apagar o contrato de {onboarding.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Os dados preenchidos são apagados e não voltam. O onboarding continua.
                  {onboarding.attached && " O PDF que você anexou continua."}
                  {onboarding.clientId && " O PDF que já está nos Documentos do cliente é apagado por lá."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction onClick={() => void erase()}>Apagar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Fechar</Button>
        <Button type="button" variant="outline" onClick={() => void submit(false)} disabled={busy}>Salvar rascunho</Button>
        <Button type="submit" className="gap-1.5" disabled={busy || !!problems.length}><Download className="h-4 w-4" /> Salvar e baixar PDF</Button>
      </DialogFooter>
    </form>
  );
}

/** A etapa "Contrato": preencher os blocos e baixar o PDF para enviar à assinatura. */
export function ContractDialog({ onboarding, onClose }: { onboarding: Onboarding; onClose: () => void }) {
  const { data: agency, isLoading, error } = useContractSettings();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Contrato de {onboarding.name}</DialogTitle>
          <DialogDescription>Preencha os dados; o texto das cláusulas é o do contrato da UAU.</DialogDescription>
        </DialogHeader>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p>
          : error || !agency ? <p className="text-sm text-destructive">Não deu para carregar o modelo do contrato.</p>
          : <ContractForm onboarding={onboarding} agency={agency} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
