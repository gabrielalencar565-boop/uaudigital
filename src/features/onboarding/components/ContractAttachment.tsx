import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Paperclip } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  openClientDocument, useAddClientDocument, useClientDocuments, useDeleteClientDocument, type ClientDocument,
} from "@/features/clientes/hooks/use-client-data";
import { MAX_CONTRACT_BYTES, type ContractFileRef } from "../hooks/contract-storage";
import { useAttachContract, useRemoveAttached } from "../hooks/use-onboarding";

/** Para o contrato feito por fora. Antes do cadastro fica no onboarding; depois, vai direto aos Documentos do cliente. */
export function AttachButton({ onboardingId, clientId, onAttached }: { onboardingId: string; clientId: string | null; onAttached?: (file: File) => void }) {
  const qc = useQueryClient();
  const attach = useAttachContract();
  const addDocument = useAddClientDocument(clientId ?? "");
  const busy = attach.isPending || addDocument.isPending;
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" accept=".pdf,.doc,.docx,image/*" className="hidden" aria-label="Arquivo do contrato"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // permite escolher o mesmo arquivo de novo
          if (!file) return;
          if (file.size > MAX_CONTRACT_BYTES) return toast.error("O arquivo passa de 50 MB.");
          // a leitura só começa depois de gravar: as duas mexem na mesma linha
          const done = () => { void qc.invalidateQueries({ queryKey: ["onboardings"] }); onAttached?.(file); };
          if (clientId) addDocument.mutate({ title: "Contrato", kind: "contrato", note: "Anexado no onboarding", file }, { onSuccess: done });
          else attach.mutate({ onboardingId, file }, { onSuccess: done });
        }} />
      <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" disabled={busy} onClick={() => input.current?.click()}>
        <Paperclip className="h-3.5 w-3.5" /> {busy ? "Anexando…" : "Anexar arquivo"}
      </Button>
    </>
  );
}

export function AttachedContract({ onboardingId, file, onRead }: { onboardingId: string; file: ContractFileRef; onRead?: () => void }) {
  const remove = useRemoveAttached();
  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
      <button type="button" className="max-w-[220px] truncate underline underline-offset-2" onClick={() => void openClientDocument({ url: null, storage_path: file.path } as ClientDocument)}>
        {file.name}
      </button>
      {onRead && <button type="button" className="font-medium text-violet-400 hover:underline" onClick={onRead}>Preencher campos</button>}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button type="button" className="text-muted-foreground hover:text-destructive" disabled={remove.isPending}>Remover</button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover "{file.name}"?</AlertDialogTitle>
            <AlertDialogDescription>O arquivo é apagado deste onboarding.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate(onboardingId)}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </p>
  );
}

/** Arquivos (ou links) de um tipo que já estão nos Documentos do cliente: contratos ou briefing. */
export function ClientFiles({ clientId, kind, onRead, emptyText }: { clientId: string; kind: "contrato" | "briefing"; onRead?: (path: string) => void; emptyText?: string }) {
  const qc = useQueryClient();
  const documents = useClientDocuments(clientId);
  const remove = useDeleteClientDocument(clientId);
  const files = (documents.data ?? []).filter((d) => d.kind === kind);
  if (!files.length) return emptyText ? <p className="text-xs text-muted-foreground">{emptyText}</p> : null;
  return (
    <ul className="mt-1 space-y-1">
      {files.map((doc) => (
        <li key={doc.id} className="flex flex-wrap items-center gap-2 text-xs">
          <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
          <button type="button" className="max-w-[220px] truncate underline underline-offset-2" onClick={() => void openClientDocument(doc)}>
            {doc.file_name ?? doc.title}
          </button>
          {onRead && doc.storage_path && <button type="button" className="font-medium text-violet-400 hover:underline" onClick={() => onRead(doc.storage_path!)}>Preencher campos</button>}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button type="button" className="text-muted-foreground hover:text-destructive" disabled={remove.isPending}>Remover</button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover "{doc.file_name ?? doc.title}"?</AlertDialogTitle>
                <AlertDialogDescription>O arquivo sai dos Documentos do cliente.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.mutate(doc, { onSuccess: () => void qc.invalidateQueries({ queryKey: ["onboardings"] }) })}>Remover</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </li>
      ))}
    </ul>
  );
}
