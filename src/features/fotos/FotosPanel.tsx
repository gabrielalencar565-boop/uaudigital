import { useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { ArrowLeft, ChevronDown, Copy, Download, ExternalLink, Heart, HardDrive, Images, Pencil, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAppSettings } from "@/features/data/queries";
import { cn } from "@/lib/utils";
import {
  addPhoto, downloadDrivePhoto, listDriveFolder, saveDriveFolder, useCreateGallery, useDriveStatus,
  useGalleries, useGalleryActions, useGalleryPhotos, hasWatermark, restampPhoto, downloadPhotos, type Gallery, type GalleryFields,
} from "./use-photo-galleries";
import { PhotoViewer } from "./PhotoViewer";

const galleryLink = (token: string) => `${window.location.origin}/galeria/${token}`;
const copy = (text: string, done: string) =>
  navigator.clipboard.writeText(text).then(() => toast.success(done), () => toast.error("Não consegui copiar"));
const message = (err: unknown) => (err instanceof Error ? err.message : "Algo deu errado");

export function FotosPanel() {
  const galleries = useGalleries();
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const open = galleries.data?.find((g) => g.id === openId);

  if (open) return <GalleryDetail key={open.id} gallery={open} onBack={() => setOpenId(null)} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Seletor de fotos</h1>
          <p className="text-sm text-muted-foreground">Mande o link, o cliente marca as fotos preferidas.</p>
        </div>
        <Button onClick={() => setCreating(true)}><Plus className="mr-1.5 h-4 w-4" /> Nova galeria</Button>
      </div>

      {galleries.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {galleries.isError && <p className="text-sm text-destructive">Não consegui carregar as galerias.</p>}
      {galleries.data?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <Images className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">Nenhuma galeria ainda. Crie a primeira depois do próximo ensaio.</p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {galleries.data?.map((g) => (
          <button key={g.id} type="button" onClick={() => setOpenId(g.id)}
            className="rounded-2xl border border-border/50 bg-card/40 p-4 text-left transition hover:border-primary/50">
            <p className="truncate font-semibold">{g.client_name}</p>
            <p className="truncate text-xs text-muted-foreground">{g.title || "Ensaio"} · {format(parseISO(g.created_at), "dd/MM/yyyy")}</p>
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{g.total} fotos</span>
              {g.submitted_at
                ? <span className="rounded-full bg-success px-2 py-0.5 font-medium text-success-foreground">Escolheu {g.picked}</span>
                : <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Aguardando cliente</span>}
            </div>
          </button>
        ))}
      </div>

      <CreateDialog open={creating} onOpenChange={setCreating} onCreated={setOpenId} />
    </div>
  );
}

function CreateDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (id: string) => void }) {
  const create = useCreateGallery();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Nova galeria</DialogTitle></DialogHeader>
        <GalleryForm action="Criar galeria" onSubmit={async (fields) => {
          const id = await create.mutateAsync(fields);
          onOpenChange(false);
          onCreated(id);
        }} />
      </DialogContent>
    </Dialog>
  );
}

// o conteúdo do diálogo é desmontado ao fechar, então cada abertura parte dos valores atuais
function GalleryForm({ initial, action, onSubmit }: { initial?: GalleryFields; action: string; onSubmit: (fields: GalleryFields) => Promise<void> }) {
  const [name, setName] = useState(initial?.client_name ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [limit, setLimit] = useState(initial?.package_limit ? String(initial.package_limit) : "");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({ client_name: name.trim(), title: title.trim(), package_limit: Number(limit) > 0 ? Math.floor(Number(limit)) : null });
    } catch (err) {
      toast.error(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1"><Label htmlFor="g-name">Nome do cliente</Label><Input id="g-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus required /></div>
      <div className="space-y-1"><Label htmlFor="g-title">Ensaio (opcional)</Label><Input id="g-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Gestante, 15 anos…" /></div>
      <div className="space-y-1"><Label htmlFor="g-limit">Fotos do pacote (opcional)</Label><Input id="g-limit" type="number" min={1} inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Sem limite" /></div>
      <Button type="submit" className="w-full" disabled={busy}>{action}</Button>
    </form>
  );
}

function GalleryDetail({ gallery, onBack }: { gallery: Gallery; onBack: () => void }) {
  const photos = useGalleryPhotos(gallery.id);
  const actions = useGalleryActions(gallery.id);
  const drive = useDriveStatus();
  const settings = useAppSettings();
  const [wantsMark, setWantsMark] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [folder, setFolder] = useState(gallery.drive_folder_id ? `https://drive.google.com/drive/folders/${gallery.drive_folder_id}` : "");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [onlyChosen, setOnlyChosen] = useState(!!gallery.submitted_at);
  const [downloaded, setDownloaded] = useState<number | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const list = useMemo(() => photos.data ?? [], [photos.data]);
  const chosen = useMemo(() => list.filter((p) => p.selected), [list]);
  const shown = onlyChosen ? chosen : list;
  const marked = wantsMark ?? (list.length ? list.every(hasWatermark) : true);
  const pending = list.filter((p) => hasWatermark(p) !== marked);
  // sem o original no Drive não dá para tirar a marca
  const fixable = pending.filter((p) => marked || (p.drive_file_id && gallery.drive_folder_id));
  const stuck = pending.length - fixable.length;
  const label = marked ? settings.data?.workspace_name?.trim() || "Uau Digital" : null;
  // depois que o cliente envia, importação e marca d'água ficam recolhidas para dar destaque à escolha
  const showTools = !gallery.submitted_at || toolsOpen || !!progress;

  // três fotos por vez: rápido sem travar o navegador
  const processAll = async <T,>(items: T[], task: (item: T) => Promise<void>) => {
    const queue = [...items];
    let done = 0;
    let failed = 0;
    setProgress({ done, total: items.length });
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          await task(next);
        } catch (err) {
          console.error(err);
          failed += 1;
        }
        done += 1;
        setProgress({ done, total: items.length });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setProgress(null);
    await actions.refresh();
    return failed;
  };

  const applyMark = async () => {
    const failed = await processAll(fixable, (p) => restampPhoto(gallery, p, label));
    if (failed) toast.error(`${failed} de ${fixable.length} fotos não mudaram. Tente de novo.`);
    else toast.success(marked ? "Marca d'água colocada" : "Marca d'água retirada");
  };

  const importAll = async (items: { name: string; driveFileId?: string; load: () => Promise<Blob> }[]) => {
    const existing = new Set(list.map((p) => p.file_name));
    const queue = items.filter((i) => !existing.has(i.name)).map((item, i) => ({ item, position: list.length + i }));
    if (!queue.length) { toast.info("Essas fotos já estão na galeria"); return; }
    const failed = await processAll(queue, async ({ item, position }) =>
      addPhoto(gallery, { name: item.name, driveFileId: item.driveFileId, blob: await item.load(), position }, label));
    if (failed) toast.error(`${failed} de ${queue.length} fotos não entraram. Tente importar de novo.`);
    else toast.success(`${queue.length} fotos adicionadas`);
  };

  const importDrive = async () => {
    try {
      setProgress({ done: 0, total: 0 });
      const { folderId, files } = await listDriveFolder(folder);
      if (!files.length) { toast.error("Não encontrei fotos nessa pasta"); setProgress(null); return; }
      await saveDriveFolder(gallery.id, folderId);
      await importAll(files.map((f) => ({ name: f.name, driveFileId: f.id, load: () => downloadDrivePhoto(folderId, f.id) })));
    } catch (err) {
      setProgress(null);
      toast.error(message(err));
    }
  };

  const downloadChosen = async () => {
    setDownloaded(0);
    try {
      const { failed, reduced } = await downloadPhotos(gallery, chosen, setDownloaded);
      if (failed) toast.error(`${failed} de ${chosen.length} fotos não baixaram. Tente de novo.`);
      if (reduced) toast.warning(`${reduced} foto(s) enviadas do computador saíram em tamanho reduzido. O original está no seu computador.`);
      if (!failed && !reduced) toast.success("Fotos baixadas");
    } catch (err) {
      toast.error(message(err));
    } finally {
      setDownloaded(null);
    }
  };

  const run = (task: () => Promise<unknown>, ok: string) => task().then(() => toast.success(ok), (err) => toast.error(message(err)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Voltar"><ArrowLeft className="h-4 w-4" /></Button>
        <div className="mr-auto min-w-0">
          <div className="flex items-center gap-1">
            <h1 className="truncate text-xl font-bold">{gallery.client_name}</h1>
            <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setEditing(true)} aria-label="Editar nome"><Pencil className="h-3.5 w-3.5" /></Button>
          </div>
          <p className="text-xs text-muted-foreground">{gallery.title || "Ensaio"}{gallery.package_limit ? ` · pacote de ${gallery.package_limit} fotos` : ""}</p>
        </div>
        <Button onClick={() => copy(galleryLink(gallery.token), "Link copiado")} disabled={!list.length}><Copy className="mr-1.5 h-4 w-4" /> Copiar link</Button>
        <Button variant="outline" size="icon" asChild><a href={galleryLink(gallery.token)} target="_blank" rel="noreferrer" aria-label="Ver como o cliente"><ExternalLink className="h-4 w-4" /></a></Button>
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="outline" size="icon" aria-label="Excluir galeria"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir a galeria de {gallery.client_name}?</AlertDialogTitle>
              <AlertDialogDescription>As cópias e a escolha do cliente são apagadas e o link deixa de funcionar. Os originais no Drive não mudam.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(async () => { await actions.removeGallery(); onBack(); }, "Galeria excluída")}>Excluir</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Editar galeria</DialogTitle></DialogHeader>
          <GalleryForm action="Salvar" initial={gallery} onSubmit={async (fields) => {
            await actions.update(fields);
            setEditing(false);
            toast.success("Galeria atualizada");
          }} />
        </DialogContent>
      </Dialog>

      {gallery.submitted_at && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-sidebar/25 bg-sidebar/10 p-5">
            <span className="text-5xl font-bold leading-none tabular-nums">{chosen.length}</span>
            <div className="mr-auto min-w-0">
              <p className="font-semibold">fotos escolhidas</p>
              <p className="text-xs text-muted-foreground">
                Enviadas em {format(parseISO(gallery.submitted_at), "dd/MM 'às' HH:mm")}
                {gallery.package_limit && chosen.length > gallery.package_limit ? ` · ${chosen.length - gallery.package_limit} extra` : ""}
              </p>
            </div>
            <Button size="lg" className="w-full sm:w-auto" onClick={downloadChosen} disabled={downloaded !== null || !chosen.length}>
              <Download className="mr-2 h-5 w-5" />
              {downloaded === null ? "Baixar todas" : `Baixando ${downloaded} de ${chosen.length}…`}
            </Button>
            {gallery.client_note && <p className="w-full whitespace-pre-wrap text-sm">“{gallery.client_note}”</p>}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => copy(chosen.map((p) => p.file_name).join("\n"), "Nomes copiados")}><Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar nomes</Button>
            <Button size="sm" variant="ghost" onClick={() => run(actions.reopen, "O cliente já pode escolher de novo")}><RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reabrir escolha</Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setToolsOpen((v) => !v)} aria-expanded={showTools}>
              Fotos e marca d'água <ChevronDown className={cn("ml-1.5 h-3.5 w-3.5 transition-transform", showTools && "rotate-180")} />
            </Button>
          </div>
        </>
      )}

      <div hidden={!showTools} className="space-y-2 rounded-2xl border border-border/50 bg-muted/20 p-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex items-center gap-2">
            <Switch id="g-mark" checked={marked} onCheckedChange={setWantsMark} disabled={!!progress || !photos.data} />
            <Label htmlFor="g-mark">Marca d'água</Label>
          </div>
          <span className="text-xs text-muted-foreground">
            {!list.length
              ? marked ? "O nome da agência vai gravado em cada foto." : "O cliente vai poder salvar as fotos sem a marca."
              : !pending.length
                ? `Todas as fotos estão ${marked ? "com" : "sem"} marca d'água.`
                : [
                    fixable.length && `${fixable.length} fotos ainda estão ${marked ? "sem" : "com"} a marca. A escolha do cliente é mantida.`,
                    stuck && `${stuck} vieram do computador: para tirar a marca delas, remova e envie de novo.`,
                  ].filter(Boolean).join(" ")}
          </span>
          {!!fixable.length && !progress && (
            <Button type="button" size="sm" className="h-8" onClick={applyMark}>{marked ? "Colocar a marca" : "Tirar a marca"}</Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input className="min-w-[220px] flex-1" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Cole o link da pasta do Drive" aria-label="Link da pasta do Drive" />
          <Button onClick={importDrive} disabled={!!progress || !photos.data || !folder.trim() || !drive.data?.configured}><HardDrive className="mr-1.5 h-4 w-4" /> Importar do Drive</Button>
          <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={!!progress || !photos.data}><Upload className="mr-1.5 h-4 w-4" /> Do computador</Button>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
              e.target.value = "";
              void importAll(files.map((f) => ({ name: f.name, load: async () => f })));
            }} />
        </div>
        <p className="text-xs text-muted-foreground">
          {drive.data?.configured
            ? `A pasta precisa estar compartilhada com ${drive.data.email}.`
            : "A importação do Drive ainda não foi configurada. Por enquanto, envie do computador."}
        </p>
        {progress && (
          <div className="space-y-1">
            <p className="text-xs font-medium">{progress.total ? `Preparando ${progress.done} de ${progress.total}. Deixe esta tela aberta.` : "Lendo a pasta…"}</p>
            <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} /></div>
          </div>
        )}
      </div>

      <div className="flex gap-1.5 text-xs">
        {[{ only: false, text: `Todas (${list.length})` }, { only: true, text: `Escolhidas (${chosen.length})` }].map((f) => (
          <button key={f.text} type="button" onClick={() => setOnlyChosen(f.only)}
            className={cn("rounded-full px-3 py-1.5 font-medium", onlyChosen === f.only ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
            {f.text}
          </button>
        ))}
      </div>

      {photos.isLoading && <p className="text-sm text-muted-foreground">Carregando fotos…</p>}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 xl:grid-cols-7">
        {shown.map((p) => (
          <div key={p.id} className={cn("group relative aspect-[3/4] overflow-hidden rounded-lg bg-muted", p.selected && "ring-2 ring-primary")}>
            <button type="button" aria-label={`Abrir ${p.file_name}`} onClick={() => setViewingId(p.id)} className="block h-full w-full cursor-pointer">
              <img src={p.thumbUrl} alt={p.file_name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.09] motion-reduce:transition-none" />
            </button>
            {p.selected && <span className="pointer-events-none absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground"><Heart className="h-3 w-3 fill-current" /></span>}
            <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-[10px] text-white">{p.file_name}</span>
            <button type="button" aria-label={`Remover ${p.file_name}`} onClick={() => run(() => actions.removePhoto(p), "Foto removida")}
              className="absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-md bg-black/55 text-white opacity-0 transition focus:opacity-100 group-hover:opacity-100">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>

      <PhotoViewer gallery={gallery} photos={shown} openId={viewingId} onOpen={setViewingId} />
    </div>
  );
}
