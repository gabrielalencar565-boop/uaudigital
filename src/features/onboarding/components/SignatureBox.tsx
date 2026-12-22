import { useEffect, useRef, useState, type ReactNode } from "react";
import { Clock, Copy, MessageCircle, PenLine, RefreshCw, Send, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSignature, useSignatureAction, useSignatureSetup, type Signature, type Signer } from "../hooks/use-signature";

type Props = {
  onboardingId: string;
  clientId: string | null;
  /** nome de quem assina pelo cliente, como está nos campos */
  signerName: string;
  phone: string;
  /** o que vai ser enviado; vazio quando ainda não há arquivo nem campos completos */
  fileLabel: string | null;
  getFile: () => Promise<File>;
};

/** Número brasileiro com DDI, como o link do WhatsApp pede. */
const whatsappLink = (phone: string, message: string) => {
  const digits = phone.replace(/\D/g, "");
  const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// sem link é a conta da agência: se a assinatura automática falhar, ela assina pelo e-mail da Autentique
const waiting = (s: Signer) => (!s.link ? "Assine pelo e-mail da Autentique" : s.viewedAt ? "Abriu e ainda não assinou" : "Ainda não abriu");

/** Um passo da linha do tempo; o traço liga ao passo seguinte. */
function Step({ icon, title, detail, last, children }: { icon: ReactNode; title: string; detail: string; last?: boolean; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <div className="flex flex-col items-center">
        {icon}
        {!last && <span className="my-1 w-px flex-1 bg-border" />}
      </div>
      <div className={`flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 ${last ? "" : "pb-3"}`}>
        <div className="min-w-0">
          <p className="text-sm">{title}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
        {children}
      </div>
    </li>
  );
}

/** Enviado, depois quem já assinou (na ordem em que assinou) e por fim quem falta. */
function Timeline({ sent, phone, onCopy }: { sent: Signature; phone: string; onCopy: (link: string) => void }) {
  const signed = sent.signers.filter((s) => s.signedAt).sort((a, b) => a.signedAt!.localeCompare(b.signedAt!));
  const steps = [...signed, ...sent.signers.filter((s) => !s.signedAt)];
  return (
    <ol>
      <Step icon={<Send className="h-4 w-4 text-emerald-500" />} title="Contrato enviado" detail={when(sent.created_at)} last={!steps.length} />
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        if (s.signedAt) {
          return <Step key={s.publicId} last={last} icon={<PenLine className="h-4 w-4 text-emerald-500" />} title={`${s.name} assinou`}
            detail={`${when(s.signedAt)}${last && sent.signed_path ? " · PDF assinado guardado" : ""}`} />;
        }
        if (s.rejectedAt) return <Step key={s.publicId} last={last} icon={<X className="h-4 w-4 text-destructive" />} title={`${s.name} recusou`} detail={when(s.rejectedAt)} />;
        return (
          <Step key={s.publicId} last={last} icon={<Clock className="h-4 w-4 text-amber-500" />} title={`Falta ${s.name}`} detail={waiting(s)}>
            {s.link && (
              <div className="flex gap-1.5">
                <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" aria-label={`Copiar link de ${s.name}`} onClick={() => onCopy(s.link!)}>
                  <Copy className="h-3.5 w-3.5" /> Copiar link
                </Button>
                {s.role === "cliente" && (
                  <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                    <a href={whatsappLink(phone, `Segue o link para assinar o contrato: ${s.link}`)} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
                  </Button>
                )}
              </div>
            )}
          </Step>
        );
      })}
    </ol>
  );
}

export function SignatureBox({ onboardingId, clientId, signerName, phone, fileLabel, getFile }: Props) {
  const setup = useSignatureSetup();
  const configured = !!setup.data?.configured;
  const signature = useSignature(onboardingId, configured);
  const run = useSignatureAction(onboardingId, clientId);
  const [name, setName] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const sent = signature.data;

  // ao abrir, busca o andamento uma vez: o aviso automático pode não ter chegado
  const checked = useRef(false);
  const pending = !!sent && !sent.signers.every((s) => s.signedAt);
  useEffect(() => {
    if (checked.current || !pending) return;
    checked.current = true;
    run.mutate({ action: "refresh" });
  });

  if (setup.isLoading) return null;
  if (!configured) return <p className="text-xs text-muted-foreground">Assinatura online ainda não configurada.</p>;

  const clientSigner = (name ?? signerName).trim();
  const send = async () => {
    setPreparing(true);
    try {
      run.mutate({ action: "send", clientSigner, file: await getFile() });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setPreparing(false);
    }
  };
  const copy = (link: string) => navigator.clipboard.writeText(link).then(() => toast.success("Link copiado."), () => toast.error("Não deu para copiar."));

  return (
    <section className="space-y-2 rounded-xl border border-border/40 p-3" aria-label="Assinatura online">
      <p className="text-sm font-medium">
        Assinatura online
        {(sent?.sandbox ?? setup.data?.sandbox) && <span className="ml-2 text-xs font-normal text-amber-500">modo teste, sem valor legal</span>}
      </p>

      {!sent ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1 space-y-1">
              <Label htmlFor="assinante-cliente" className="text-xs">Quem assina pelo cliente</Label>
              <Input id="assinante-cliente" value={name ?? signerName} onChange={(e) => setName(e.target.value)} />
            </div>
            <Button type="button" className="gap-1.5" disabled={!fileLabel || !clientSigner || preparing || run.isPending} onClick={() => void send()}>
              <Send className="h-4 w-4" /> {preparing || run.isPending ? "Enviando…" : "Enviar para assinatura"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{fileLabel ? `Vai ${fileLabel}, já com a assinatura da agência.` : "Preencha os campos ou anexe o PDF para enviar."}</p>
        </>
      ) : (
        <>
          <Timeline sent={sent} phone={phone} onCopy={(link) => void copy(link)} />
          {(pending || sent.sandbox) && (
            <div className="flex justify-end gap-1.5">
              {pending && (
                <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" disabled={run.isPending} onClick={() => run.mutate({ action: "refresh" })}>
                  <RefreshCw className="h-3.5 w-3.5" /> Atualizar
                </Button>
              )}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" disabled={run.isPending}>Cancelar envio</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancelar o envio para assinatura?</AlertDialogTitle>
                    <AlertDialogDescription>O documento é apagado na Autentique e você pode enviar outro. Se alguém já assinou, confira também no painel da Autentique.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Voltar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => run.mutate({ action: "cancel" })}>Cancelar envio</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}
        </>
      )}
    </section>
  );
}
