import { Fragment, useEffect, useRef, useState } from "react";
import { buildCarouselPages } from "../lib/carousel-pages";
import { format, parseISO } from "date-fns";
import { lateDays, lateLabel, manualPostState } from "../lib/manual-post";
import { ptBR } from "date-fns/locale";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ExternalLink, Heart, MessageCircle, Send, Bookmark, Trash2, X, ImagePlus, Loader2, CalendarDays, Clock, Camera, Check, Instagram, AlertTriangle, RefreshCw, Crop, Plus, Film, Play } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { CollaboratorPicker } from "./CollaboratorPicker";
import { CaptionEmojiPicker } from "./CaptionEmojiPicker";
import { useCollaboratorStatus } from "../hooks/use-collaborators";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";
import { toStorageRenderUrl } from "@/lib/storage-image-url";
import { fitImageToFormat } from "@/lib/image-format";
import { supabase } from "@/integrations/supabase/client";
import { CONTENT_TYPE_LABELS, FEED_FORMAT, VERTICAL_FORMAT, getInstagramFormat, PUBLICATION_STATUS_LABELS, type CalendarPublication, type PublicationContentType, type PublicationStatus } from "../calendar-types";
import { AvatarCropDialog } from "@/features/meu-painel/components/AvatarCropDialog";
import { useCoverCandidates, useRemoveCalendarPublication, useRestorePublications, useReorderCarouselImages, useUpdateCalendarPublication, useSetPublicationDate } from "../hooks/use-calendar-data";
import { useUploadPmAttachment, useUploadPmAttachmentResumable } from "@/features/gestao/hooks/use-pm-data";
import { downscaleVideoWithFallback, fitVideoToFormat, renderVideoPoster } from "@/features/gestao/components/PmAttachmentsSection";
import { useVideoCropPrompt } from "./use-video-crop-prompt";
import type { Framing } from "../lib/video-crop";
import { useInstagramConnections, usePublishToInstagram } from "../hooks/use-instagram";
import { useAutoFitFeedImages } from "../hooks/use-auto-fit-feed-images";
import { PmImageViewer } from "@/features/gestao/components/PmImageViewer";
import { stageLabel } from "@/features/gestao/pm-constants";

import { deleteSameFileRows } from "@/features/gestao/lib/attachment-sync";

// Valor da opção "Reels Teste" no seletor de tipo (não é um tipo do banco: vale content_type reel + manual_post)
const REELS_TESTE = "reels_teste";

const sb = supabase as any;

interface Props {
  publication: CalendarPublication | null;
  media: { id: string; url: string; type: string | null; name?: string | null; sourceId?: string | null }[];
  clientId: string | null;
  clientName: string;
  clientLogoUrl?: string | null;
  cycleStart?: string | null;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
  onNavigate?: (direction: "prev" | "next") => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

const CAPTION_LIMIT = 2200;

const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, "0");
  const m = i % 2 === 0 ? "00" : "30";
  return `${h}:${m}`;
});

function nearestTimeSlot() {
  const now = new Date();
  const rounded = (Math.round((now.getHours() * 60 + now.getMinutes()) / 30) * 30) % (24 * 60);
  return `${String(Math.floor(rounded / 60)).padStart(2, "0")}:${rounded % 60 === 0 ? "00" : "30"}`;
}

export function PublicationPreviewPanel({ publication, media, clientId, clientName, clientLogoUrl, cycleStart, onClose, onOpenTask, onNavigate, hasPrev, hasNext }: Props) {
  const qc = useQueryClient();
  const updatePublication = useUpdateCalendarPublication();
  const setPublicationDate = useSetPublicationDate();
  const removePublication = useRemoveCalendarPublication();
  const restorePublication = useRestorePublications();
  const uploadCover = useUploadPmAttachment();
  const uploadVideoResumable = useUploadPmAttachmentResumable();
  const [videoUpload, setVideoUpload] = useState<{ phase: "compressing" | "uploading"; pct: number } | null>(null);
  const reorderCarousel = useReorderCarouselImages();
  const coverCandidatesQ = useCoverCandidates(publication?.task_id ?? null);
  const igConnectionsQ = useInstagramConnections(clientId ?? undefined);
  const igConnection = igConnectionsQ.data?.[0];
  const { pending: pendingCollaborators } = useCollaboratorStatus(publication?.collaborators ?? []);
  const publishToInstagram = usePublishToInstagram();
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [confirmDeletedOpen, setConfirmDeletedOpen] = useState(false);
  const [confirmScheduleOpen, setConfirmScheduleOpen] = useState(false);
  const [confirmManualOpen, setConfirmManualOpen] = useState(false);
  const [confirmUndoManualOpen, setConfirmUndoManualOpen] = useState(false);
  const [coverDragActive, setCoverDragActive] = useState(false);
  const [mediaDragActive, setMediaDragActive] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [frameDialogOpen, setFrameDialogOpen] = useState(false);
  const [capturingFrame, setCapturingFrame] = useState(false);
  const [dragImageIndex, setDragImageIndex] = useState<number | null>(null);
  const [dragOverImageIndex, setDragOverImageIndex] = useState<number | null>(null);
  const [pageToDelete, setPageToDelete] = useState<number | null>(null);
  // ampliação das miniaturas: controlada para fechar quando a confirmação de apagar abre
  const [hoverPageId, setHoverPageId] = useState<string | null>(null);
  const instagramFormat = getInstagramFormat(publication?.content_type);
  const [feedCropSrc, setFeedCropSrc] = useState<string | null>(null);
  const [feedCropFile, setFeedCropFile] = useState<File | null>(null);
  // what to do with the cropped image: add it as media, use it as the Reel cover, or replace a photo that is being re-framed
  type CropIntent = { kind: "media" } | { kind: "cover" } | { kind: "replace"; oldId: string; sourceId: string | null };
  const [cropIntent, setCropIntent] = useState<CropIntent>({ kind: "media" });
  // several photos being added at once ("Enviando 2/5")
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  // real pixel size of the attached video, to warn when it isn't 9:16
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);
  const { chooseCrop, cropDialog } = useVideoCropPrompt();
  // vídeo que este navegador não consegue tocar (ex.: iPhone em HEVC em computador antigo): em vez de tela preta, avisa e deixa baixar
  const [videoErroUrl, setVideoErroUrl] = useState<string | null>(null);
  // foto fora do 4:5 (entrou por importação, por exemplo) é recortada sozinha: o Instagram deixaria faixas pretas
  useAutoFitFeedImages(publication, media, uploadCover.isPending || !!videoUpload || !!batchProgress || !!feedCropSrc);
  const frameVideoRef = useRef<HTMLVideoElement>(null);
  const timeListRef = useRef<HTMLDivElement>(null);
  const timeButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    if (!timeOpen) return;
    const nearestSlot = nearestTimeSlot();
    requestAnimationFrame(() => {
      timeButtonRefs.current.get(nearestSlot)?.scrollIntoView({ block: "start" });
    });
  }, [timeOpen]);

  // Legenda: antes só era salva ao sair do campo (onBlur). Fechar com Esc ou clicando fora, trocar de post ou recarregar a página
  // com o cursor ainda no campo não dispara onBlur, e o texto digitado sumia. Agora salva sozinha 1s depois de parar de digitar,
  // ao sair do campo, ao trocar de post, ao fechar o painel e ao esconder/recarregar a aba.
  const captionRef = useRef("");
  const savedCaptionRef = useRef("");
  const pubIdRef = useRef<string | null>(null);
  const captionTimer = useRef<number | undefined>(undefined);
  const persistCaption = () => {
    window.clearTimeout(captionTimer.current);
    const id = pubIdRef.current;
    if (!id) return;
    const text = captionRef.current;
    if (text === savedCaptionRef.current) return;
    const previous = savedCaptionRef.current;
    savedCaptionRef.current = text;
    updatePublication.mutate(
      { id, caption: text || null },
      { onError: () => { if (pubIdRef.current === id) savedCaptionRef.current = previous; toast.error("Não foi possível salvar a legenda. Tente de novo."); } },
    );
  };
  const persistCaptionRef = useRef(persistCaption);
  persistCaptionRef.current = persistCaption;
  const changeCaption = (text: string) => {
    setCaption(text);
    captionRef.current = text;
    window.clearTimeout(captionTimer.current);
    captionTimer.current = window.setTimeout(() => persistCaptionRef.current(), 1000);
  };
  // Onde o cursor estava na legenda, para o emoji entrar ali. null = o campo ainda não foi tocado (vai para o fim).
  const captionElRef = useRef<HTMLTextAreaElement>(null);
  const captionCursorRef = useRef<{ start: number; end: number } | null>(null);
  const insertEmoji = (emoji: string) => {
    const text = captionRef.current;
    const { start, end } = captionCursorRef.current ?? { start: text.length, end: text.length };
    const next = text.slice(0, start) + emoji + text.slice(end);
    if (next.length > CAPTION_LIMIT) { toast.error("A legenda chegou no limite de caracteres."); return; }
    captionCursorRef.current = { start: start + emoji.length, end: start + emoji.length };
    changeCaption(next);
  };
  const focusCaption = () => {
    const el = captionElRef.current;
    if (!el) return;
    el.focus();
    const cursor = captionCursorRef.current;
    if (cursor) el.setSelectionRange(cursor.start, cursor.end);
  };

  useEffect(() => {
    pubIdRef.current = publication?.id ?? null;
    const initial = publication?.caption ?? "";
    captionRef.current = initial;
    savedCaptionRef.current = initial;
    captionCursorRef.current = null;
    setCaption(initial);
    setCarouselIndex(0);
    setCaptionExpanded(false);
    // ao trocar de post ou fechar: grava o que ficou pendente do post anterior
    return () => persistCaptionRef.current();
  }, [publication?.id]);

  useEffect(() => {
    const flush = () => persistCaptionRef.current();
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", onVisibility); };
  }, []);

  if (!publication) return null;

  const collaborators = publication.collaborators ?? [];

  const save = (updates: Partial<CalendarPublication>) => {
    // The "Agendar" confirmation is tied to a specific date/time — changing either one
    // invalidates it, so the team has to consciously re-confirm for the new slot instead of
    // silently staying "scheduled" for a time nobody actually agreed to.
    const changesDateOrTime = "publish_date" in updates || "publish_time" in updates;
    const shouldResetScheduled = changesDateOrTime && publication.instagram_scheduled && !("instagram_scheduled" in updates);
    updatePublication.mutate({
      id: publication.id,
      ...updates,
      ...(shouldResetScheduled ? { instagram_scheduled: false } : {}),
    });
  };

  const pickDate = (d: Date | undefined) => {
    if (!d || !clientId) return;
    // Goes through setPublicationDate (not save/updatePublication) — a date here may belong
    // to a different cycle than the one this publication's calendar_id currently points at
    // (e.g. picking a date for a "sem data" item), so it needs the same cycle re-filing.
    setPublicationDate.mutate({
      id: publication.id,
      clientId,
      date: format(d, "yyyy-MM-dd"),
      extraUpdates: publication.instagram_scheduled ? { instagram_scheduled: false } : undefined,
    });
    setDateOpen(false);
  };

  const pickTime = (t: string) => {
    save({ publish_time: `${t}:00` });
    setTimeOpen(false);
  };

  // Imagem que vira o formato padrão do Instagram antes de subir: 1080x1350 (feed) ou 1080x1920 (Reels/Stories).
  const startImageCrop = (file: File, intent: CropIntent) => {
    setCropIntent(intent);
    setFeedCropFile(file);
    setFeedCropSrc(URL.createObjectURL(file));
  };

  const uploadAsCover = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    if (instagramFormat) {
      startImageCrop(file, { kind: "cover" });
      return;
    }
    uploadCover.mutate(
      { task_id: publication.task_id, file, category: "final" },
      { onSuccess: (att) => save({ cover_attachment_id: att.id }) },
    );
  };

  // Adds the very first piece of content when the publication has none yet. Video reuses
  // PmAttachmentsSection's own compression + poster pipeline (exported from there) instead of
  // duplicating it — same client-side downscale that fixed the old WhatsApp in-app playback
  // failure on raw 4K exports.
  const uploadAsMedia = async (file: File) => {
    if (file.type.startsWith("image/")) {
      // Ajusta pro tamanho padrão do Instagram antes de subir: Carrossel/Post/Foto 1080x1350,
      // Stories/Reels 1080x1920.
      if (instagramFormat) {
        startImageCrop(file, { kind: "media" });
        return;
      }
      uploadCover.mutate({ task_id: publication.task_id, file, category: "final" });
      return;
    }
    // Anything not sniffed as image is treated as a video attempt — covers both a
    // properly-typed video and files whose type the browser couldn't sniff (some .mov
    // exports report an empty file.type).
    // Reels/Stories: vídeo horizontal precisa de corte, e quem escolhe é a pessoa
    let framing: Framing | undefined;
    if (instagramFormat?.aspect === VERTICAL_FORMAT.aspect) {
      const choice = await chooseCrop(file, instagramFormat);
      if (choice.cancelled) return;
      framing = choice.framing;
    }
    setVideoUpload({ phase: "compressing", pct: 0 });
    try {
      // Reels/Stories: re-frame to 1080x1920 (no bars). Anything else keeps the usual downscale.
      const compressed = instagramFormat?.aspect === VERTICAL_FORMAT.aspect
        ? await fitVideoToFormat(file, instagramFormat, (pct) => setVideoUpload({ phase: "compressing", pct }), framing)
        : await downscaleVideoWithFallback(file, (pct) => setVideoUpload({ phase: "compressing", pct }));
      setVideoUpload({ phase: "uploading", pct: 0 });
      await uploadVideoResumable.mutateAsync({
        task_id: publication.task_id,
        file: compressed,
        category: "final",
        onProgress: (pct) => setVideoUpload({ phase: "uploading", pct }),
      });
      toast.success("Vídeo enviado!");
      try {
        const posterBlob = await renderVideoPoster(compressed);
        const posterName = `${file.name.replace(/\.[^.]+$/, "")}-poster.jpg`;
        const posterFile = new File([posterBlob], posterName, { type: "image/jpeg" });
        await uploadCover.mutateAsync({ task_id: publication.task_id, file: posterFile, category: "final" });
      } catch (posterErr) {
        console.error("[video-poster] falha ao gerar miniatura", posterErr);
        toast.warning('Não consegui gerar uma miniatura automática. Defina uma capa manualmente.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar vídeo");
    } finally {
      setVideoUpload(null);
    }
  };

  // A video attached before this rule (or exported in another shape) is re-framed to 9:16 and replaces the old one.
  const refitCurrentVideo = async () => {
    const current = videos[0];
    if (!current || !instagramFormat) return;
    setVideoUpload({ phase: "compressing", pct: 0 });
    try {
      const res = await fetch(current.url);
      if (!res.ok) throw new Error("Não consegui baixar o vídeo atual para ajustá-lo.");
      const blob = await res.blob();
      const source = new File([blob], `reels-${Date.now()}.mp4`, { type: blob.type || "video/mp4" });
      const choice = await chooseCrop(source, instagramFormat);
      if (choice.cancelled) return;
      const fitted = await fitVideoToFormat(source, instagramFormat, (pct) => setVideoUpload({ phase: "compressing", pct }), choice.framing);
      setVideoUpload({ phase: "uploading", pct: 0 });
      await uploadVideoResumable.mutateAsync({
        task_id: publication.task_id,
        file: fitted,
        category: "final",
        onProgress: (pct) => setVideoUpload({ phase: "uploading", pct }),
      });
      try {
        const posterBlob = await renderVideoPoster(fitted);
        const posterFile = new File([posterBlob], `${source.name.replace(/\.[^.]+$/, "")}-poster.jpg`, { type: "image/jpeg" });
        await uploadCover.mutateAsync({ task_id: publication.task_id, file: posterFile, category: "final" });
      } catch (posterErr) {
        console.error("[video-poster] falha ao gerar miniatura", posterErr);
      }
      await deleteCoverImage(current.id); // the old, unadjusted video
      setVideoDims(null);
      toast.success("Vídeo ajustado para 1080x1920.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao ajustar o vídeo");
    } finally {
      setVideoUpload(null);
    }
  };

  // Adding a second photo to a Post/Foto turns it into a Carrossel (Instagram only has the carousel for several images).
  const isFeedType = !!instagramFormat && instagramFormat.aspect === FEED_FORMAT.aspect;
  const promoteToCarouselIfNeeded = (totalImages: number) => {
    if (isFeedType && totalImages > 1 && publication.content_type !== "carrossel") {
      save({ content_type: "carrossel" });
      toast.success("Com mais de uma foto, a publicação virou Carrossel.");
    }
  };

  const handleFeedCropConfirm = (blob: Blob) => {
    if (feedCropSrc) URL.revokeObjectURL(feedCropSrc);
    const original = feedCropFile;
    const intent = cropIntent;
    setFeedCropSrc(null);
    setFeedCropFile(null);
    if (!original) return;
    const croppedFile = new File([blob], `${original.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp" });

    if (intent.kind === "replace") {
      // keep the original linked: reuse the existing one, or (legacy photo) keep the old file itself as the original
      uploadCover.mutate(
        { task_id: publication.task_id, file: croppedFile, category: "final", ...(intent.sourceId ? { source_attachment_id: intent.sourceId } : { original }) },
        {
          onSuccess: async (att) => {
            const orderedIds = images.map((img) => (img.id === intent.oldId ? att.id : img.id));
            if (orderedIds.length > 1) reorderCarousel.mutate({ orderedIds });
            await deleteCoverImage(intent.oldId, { silent: true });
            toast.success("Foto ajustada.");
          },
        },
      );
      return;
    }

    // keep the uncropped original so "Ajustar" can re-frame from it later
    uploadCover.mutate(
      { task_id: publication.task_id, file: croppedFile, category: "final", original },
      {
        onSuccess: (att) => {
          if (intent.kind === "cover") save({ cover_attachment_id: att.id });
          else promoteToCarouselIfNeeded(images.length + 1);
        },
      },
    );
  };

  // Several photos at once (carousel): each is centered-cropped to 1080x1350 automatically and its original is kept, so
  // nothing has to be cropped one by one — "Ajustar" re-frames any of them afterwards.
  const MAX_CAROUSEL_IMAGES = 20;
  const addMediaFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (files.length === 1) {
      uploadAsMedia(files[0]);
      return;
    }
    if (!isFeedType) {
      toast.error("Só Post, Foto e Carrossel aceitam várias fotos de uma vez.");
      return;
    }
    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length !== files.length) {
      toast.error("Para montar um carrossel envie só imagens (vídeo vai em Reels).");
      return;
    }
    const room = MAX_CAROUSEL_IMAGES - images.length;
    if (room <= 0) {
      toast.error(`O carrossel do Instagram aceita no máximo ${MAX_CAROUSEL_IMAGES} fotos.`);
      return;
    }
    const batch = imageFiles.slice(0, room);
    if (imageFiles.length > room) toast.warning(`Só cabem ${room} foto(s) a mais (máx. ${MAX_CAROUSEL_IMAGES}); as demais foram ignoradas.`);

    setBatchProgress({ done: 0, total: batch.length });
    try {
      for (let i = 0; i < batch.length; i++) {
        const fitted = await fitImageToFormat(batch[i], instagramFormat!);
        await uploadCover.mutateAsync({ task_id: publication.task_id, file: fitted, category: "final", original: batch[i] });
        setBatchProgress({ done: i + 1, total: batch.length });
      }
      promoteToCarouselIfNeeded(images.length + batch.length);
      toast.success(`${batch.length} fotos adicionadas em ${instagramFormat!.width}x${instagramFormat!.height}. Use "Ajustar" para reenquadrar cada uma.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar as fotos");
    } finally {
      setBatchProgress(null);
    }
  };

  // "Ajustar": reopens the crop on the ORIGINAL photo (when there is one) so the framing can be redone freely.
  const reframeImage = async (img: { id: string; url: string }) => {
    if (!instagramFormat) return;
    const current = media.find((m) => m.id === img.id);
    try {
      let sourceUrl = current?.url ?? img.url;
      if (current?.sourceId) {
        const { data } = await sb.from("pm_attachments").select("public_url").eq("id", current.sourceId).maybeSingle();
        if (data?.public_url) sourceUrl = data.public_url;
      }
      const res = await fetch(sourceUrl);
      if (!res.ok) throw new Error("download");
      const blob = await res.blob();
      const file = new File([blob], `foto-${Date.now()}.${(blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")}`, { type: blob.type || "image/jpeg" });
      startImageCrop(file, { kind: "replace", oldId: img.id, sourceId: current?.sourceId ?? null });
    } catch {
      toast.error("Não consegui abrir a foto para ajustar. Tente de novo ou reenvie a imagem.");
    }
  };

  const handleFeedCropCancel = () => {
    if (feedCropSrc) URL.revokeObjectURL(feedCropSrc);
    setFeedCropSrc(null);
    setFeedCropFile(null);
  };

  const deleteCoverImage = async (imgId: string, opts?: { silent?: boolean }) => {
    // RLS only lets the uploader or an admin delete a given attachment — a delete blocked by
    // that returns success with no row back (data stays null) rather than an error, so check
    // for that explicitly or this silently no-ops while still claiming success.
    const { data, error } = await sb.from("pm_attachments").delete().eq("id", imgId).select("id, task_id, category, drive_file_id, storage_path").maybeSingle();
    if (error) {
      toast.error("Erro ao excluir imagem");
      return;
    }
    if (!data) {
      toast.error("Você não tem permissão para excluir esta imagem. Só quem enviou ou um admin pode.");
      return;
    }
    // Conteúdo final: apagar aqui apaga o mesmo arquivo das outras etapas do post
    await deleteSameFileRows(data);
    if (data?.drive_file_id) {
      const { error: driveErr } = await supabase.functions.invoke("drive-delete", { body: { drive_file_id: data.drive_file_id, attachment_id: imgId } });
      if (driveErr) console.warn("Drive delete error:", driveErr);
    }
    if (publication.cover_attachment_id === imgId) save({ cover_attachment_id: null });
    qc.invalidateQueries({ queryKey: ["pm_attachments_for_calendar"] });
    qc.invalidateQueries({ queryKey: ["cover_candidates"] });
    qc.invalidateQueries({ queryKey: ["cover_attachments_by_id"] });
    if (!opts?.silent) toast.success("Imagem excluída");
  };

  // Grabs whatever frame the video is paused on and uploads it as a new cover
  // image attachment — lets picking the cover be "pause where it looks good"
  // instead of relying on the auto-generated poster (which can land on a black
  // or fade-in frame, see renderVideoPoster in PmAttachmentsSection.tsx).
  const captureVideoFrame = async () => {
    const video = frameVideoRef.current;
    if (!video || !video.videoWidth) return;
    setCapturingFrame(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas context indisponível");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) throw new Error("falha ao gerar imagem");
      const file = new File([blob], `capa-video-${Date.now()}.jpg`, { type: "image/jpeg" });
      uploadCover.mutate(
        { task_id: publication.task_id, file, category: "final" },
        {
          onSuccess: (att) => {
            save({ cover_attachment_id: att.id });
            setFrameDialogOpen(false);
            toast.success("Capa atualizada com o quadro escolhido");
          },
          onError: () => toast.error("Erro ao salvar a capa"),
        },
      );
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível capturar esse quadro. Tente pausar em outro ponto.");
    } finally {
      setCapturingFrame(false);
    }
  };

  // Full-resolution view (unlike the grid cards' toGridThumbUrl) — images still need to
  // route through the render endpoint rather than the plain object endpoint, since a batch
  // of Storage objects have their edge cache stuck on the object endpoint (see
  // toStorageRenderUrl's own comment for the full story). Videos are left untouched — the
  // image-transform endpoint can't serve video, and the object-endpoint cache issue only
  // ever affected image content-types.
  // Carrossel: cada página pode ser foto ou vídeo. O vídeo é guardado como video/* + uma miniatura "<nome>-poster.jpg"; as duas viram UMA página
  // (a miniatura é a capa, o vídeo toca no lugar dela). `ids` = todos os arquivos da página (ordenar e apagar valem para todos).
  const images: { id: string; url: string; type: string | null; sourceId?: string | null; videoUrl: string | null; ids: string[] }[] =
    publication.content_type === "carrossel"
      ? buildCarouselPages(media).map((pg) => ({ id: pg.id, url: pg.url ? (toStorageRenderUrl(pg.url) ?? pg.url) : "", type: "image/jpeg", videoUrl: pg.videoUrl, ids: pg.ids }))
      : media
          .filter((m) => m.type?.startsWith("image/"))
          .map((m) => ({ ...m, url: toStorageRenderUrl(m.url) ?? m.url, videoUrl: null, ids: [m.id] }));
  const videos = media.filter((m) => m.type?.startsWith("video/"));
  const isCarousel = publication.content_type === "carrossel" && images.length > 1;
  const deletePage = async (img: { id: string; ids: string[] }) => {
    for (const id of img.ids) await deleteCoverImage(id, { silent: id !== img.ids[0] });
  };

  const handleReorderDrop = (targetIndex: number) => {
    if (dragImageIndex === null || dragImageIndex === targetIndex) {
      setDragImageIndex(null);
      setDragOverImageIndex(null);
      return;
    }
    const reordered = [...images];
    const [moved] = reordered.splice(dragImageIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    reorderCarousel.mutate(
      { groups: reordered.map((img) => img.ids) },
      { onError: (e: any) => toast.error(e?.message ?? "Erro ao reordenar o carrossel") },
    );
    setDragImageIndex(null);
    setDragOverImageIndex(null);
  };
  const isStory = publication.content_type === "story";
  const isFeedVideo = publication.content_type === "video_feed";
  const hasVideo = (publication.content_type === "reel" || isFeedVideo) && videos.length > 0;

  const clientInitial = clientName?.charAt(0)?.toUpperCase() || "C";
  const dateFormatted = publication.publish_date
    ? format(parseISO(publication.publish_date), "dd/MM/yyyy", { locale: ptBR })
    : null;

  const plainCaption = caption.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  const LIMIT = 150;
  const isLong = plainCaption.length > LIMIT;

  const mediaUploadBusy = uploadCover.isPending || !!videoUpload || !!batchProgress;
  const mediaUploadLabel = batchProgress
    ? `Enviando fotos... ${batchProgress.done}/${batchProgress.total}`
    : videoUpload
    ? `${videoUpload.phase === "compressing" ? "Otimizando vídeo" : "Enviando vídeo"}... ${videoUpload.pct}%`
    : uploadCover.isPending
      ? "Enviando..."
      : null;

  return (
    <>
      {cropDialog}
      <Dialog open onOpenChange={(v) => !v && onClose()}>
        <DialogContent hideClose className="w-full max-w-5xl overflow-hidden border-black/10 bg-white/80 p-0 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-white/[0.07] sm:rounded-2xl">
          <DialogTitle className="sr-only">Publicação de {clientName}</DialogTitle>
          <DialogDescription className="sr-only">Pré-visualização e edição da publicação</DialogDescription>

          {/* Nav bar */}
          <div className="flex items-center justify-between border-b px-3 py-2">
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!hasPrev} onClick={() => onNavigate?.("prev")}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!hasNext} onClick={() => onNavigate?.("next")}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div
            className={cn(
              "grid max-h-[80vh] grid-cols-1",
              isStory || (hasVideo && !isFeedVideo) ? "md:grid-cols-[min(38.25vh,420px)_1fr]" : "md:grid-cols-[420px_1fr]",
            )}
          >
            {/* Left: Instagram-style visual simulation */}
            <div className="overflow-y-auto border-b md:border-b-0 md:border-r">
              <div className="flex items-center gap-2.5 px-3 py-2.5">
                <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-purple-500 via-pink-500 to-orange-400">
                  {clientLogoUrl ? (
                    <img src={toStorageRenderUrl(clientLogoUrl)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold text-white">{clientInitial}</span>
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold leading-tight">{clientName}</span>
                </div>
              </div>

              <div className={cn("relative w-full bg-black/5 group px-3", isStory && "flex justify-center")}>
                {isStory ? (
                  images[0] ? (
                    <div className="relative">
                      <button type="button" onClick={() => setViewerOpen(true)} className="block">
                        <img src={images[0].url} alt="" className="aspect-[9/16] max-h-[68vh] cursor-zoom-in rounded-xl object-cover" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCoverImage(images[0].id)}
                        title="Remover mídia"
                        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 hover:bg-black/80"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => reframeImage(images[0])}
                        disabled={mediaUploadBusy || uploadCover.isPending}
                        title="Ajustar o enquadramento (1080x1920)"
                        className="absolute bottom-3 right-2 flex h-7 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[11px] font-medium text-neutral-900 shadow-sm opacity-0 transition group-hover:opacity-100 hover:bg-white disabled:opacity-50"
                      >
                        <Crop className="h-3.5 w-3.5" /> Ajustar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onDragOver={(e) => { e.preventDefault(); setMediaDragActive(true); }}
                      onDragLeave={() => setMediaDragActive(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setMediaDragActive(false);
                        void addMediaFiles(Array.from(e.dataTransfer.files ?? []));
                      }}
                      onClick={() => mediaFileInputRef.current?.click()}
                      disabled={mediaUploadBusy}
                      className={cn(
                        "flex aspect-[9/16] max-h-[68vh] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border bg-muted text-xs text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-60",
                        mediaDragActive && "border-primary bg-primary/5",
                      )}
                    >
                      {mediaUploadBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                      {mediaUploadLabel ?? "Sem mídia — clique ou arraste"}
                    </button>
                  )
                ) : hasVideo ? (
                  <div className="relative">
                    <video
                      key={videos[0].url}
                      src={videos[0].url}
                      controls
                      onLoadedMetadata={(e) => setVideoDims({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })}
                      onError={() => setVideoErroUrl(videos[0].url)}
                      playsInline
                      className="mx-auto block rounded-xl bg-black object-contain"
                      style={isFeedVideo
                        // vídeo de feed: mostra no formato do próprio arquivo (horizontal), sem moldura vertical
                        ? { aspectRatio: videoDims ? `${videoDims.w} / ${videoDims.h}` : "16 / 9", width: "100%", maxHeight: "60vh" }
                        : { aspectRatio: "9 / 16", width: "min(100%, 38.25vh)" }}
                    />
                    {videoErroUrl === videos[0].url && (
                      <div className={cn("mx-auto mt-2 space-y-1.5 rounded-md bg-amber-500/10 px-2 py-1.5 text-center text-[11px] text-amber-600 dark:text-amber-400", isFeedVideo ? "max-w-full" : "max-w-[38.25vh]")}>
                        <p>Este computador não conseguiu tocar o vídeo (vídeos de iPhone em formato HEVC não abrem em alguns computadores mais antigos). O vídeo está certo, é só a reprodução neste aparelho.</p>
                        <a href={videos[0].url} download className="inline-block underline underline-offset-2">Baixar o vídeo</a>
                      </div>
                    )}
                    {!isFeedVideo && videoDims && Math.abs(videoDims.w / videoDims.h - 9 / 16) > 0.02 && (
                      <div className="mx-auto mt-2 max-w-[38.25vh] space-y-1.5 rounded-md bg-amber-500/10 px-2 py-1.5 text-center text-[11px] text-amber-600 dark:text-amber-400">
                        <p>Vídeo em {videoDims.w}x{videoDims.h}: fora do padrão 1080x1920 (9:16) — sairia com tarjas no Instagram.</p>
                        <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={mediaUploadBusy} onClick={refitCurrentVideo}>
                          {mediaUploadBusy ? <Loader2 className="mr-1.5 h-3 w-3 animate-spin" /> : null}
                          {mediaUploadLabel ?? "Ajustar para 9:16 (sem tarjas)"}
                        </Button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteCoverImage(videos[0].id)}
                      title="Remover mídia"
                      className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 hover:bg-black/80"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : images.length > 0 ? (
                  <>
                    {/* sempre no enquadramento padrão do Instagram (4:5 no feed), mesmo que o arquivo tenha outra proporção */}
                    {(images[carouselIndex] ?? images[0]).videoUrl ? (
                      <div className="mx-auto block overflow-hidden rounded-xl bg-black" style={{ aspectRatio: "4 / 5", width: "min(100%, 54.4vh)" }}>
                        <video
                          key={(images[carouselIndex] ?? images[0]).videoUrl!}
                          src={(images[carouselIndex] ?? images[0]).videoUrl!}
                          poster={(images[carouselIndex] ?? images[0]).url || undefined}
                          controls
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setViewerOpen(true)}
                        className="mx-auto block overflow-hidden rounded-xl"
                        style={{ aspectRatio: "4 / 5", width: "min(100%, 54.4vh)" }}
                      >
                        <img src={images[carouselIndex]?.url ?? images[0].url} alt="" className="h-full w-full cursor-zoom-in object-cover" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deletePage(images[carouselIndex] ?? images[0])}
                      title="Remover mídia"
                      className={cn(
                        "absolute top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 hover:bg-black/80",
                        isCarousel ? "left-2" : "right-2",
                      )}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    {instagramFormat && !(images[carouselIndex] ?? images[0]).videoUrl && (
                      <button
                        type="button"
                        onClick={() => reframeImage(images[carouselIndex] ?? images[0])}
                        disabled={mediaUploadBusy || uploadCover.isPending}
                        title={`Ajustar o enquadramento (${instagramFormat.width}x${instagramFormat.height})`}
                        className="absolute bottom-3 right-3 flex h-7 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[11px] font-medium text-neutral-900 shadow-sm opacity-0 transition group-hover:opacity-100 hover:bg-white disabled:opacity-50"
                      >
                        <Crop className="h-3.5 w-3.5" /> Ajustar
                      </button>
                    )}
                    {isCarousel && (
                      <>
                        <div className="absolute top-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-white">
                          {carouselIndex + 1}/{images.length}
                        </div>
                        {carouselIndex > 0 && (
                          <button onClick={() => setCarouselIndex((i) => i - 1)} className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 opacity-0 shadow-sm transition group-hover:opacity-100">
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                        )}
                        {carouselIndex < images.length - 1 && (
                          <button onClick={() => setCarouselIndex((i) => i + 1)} className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 opacity-0 shadow-sm transition group-hover:opacity-100">
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        )}
                        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1">
                          {images.map((_, i) => (
                            <span key={i} className={cn("h-1.5 rounded-full transition-all", i === carouselIndex ? "w-1.5 bg-primary" : "w-1.5 bg-white/60")} />
                          ))}
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onDragOver={(e) => { e.preventDefault(); setMediaDragActive(true); }}
                    onDragLeave={() => setMediaDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setMediaDragActive(false);
                      void addMediaFiles(Array.from(e.dataTransfer.files ?? []));
                    }}
                    onClick={() => mediaFileInputRef.current?.click()}
                    disabled={mediaUploadBusy}
                    className={cn(
                      "flex h-40 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border bg-muted text-xs text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-60",
                      mediaDragActive && "border-primary bg-primary/5",
                    )}
                  >
                    {mediaUploadBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                    {mediaUploadLabel ?? (isFeedType ? "Sem mídia anexada — clique ou arraste uma ou várias fotos (carrossel)" : "Sem mídia anexada — clique ou arraste pra adicionar")}
                  </button>
                )}
                <input
                  ref={mediaFileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void addMediaFiles(files);
                  }}
                />
              </div>

              <div className="flex items-center justify-between px-3 py-2">
                <div className="flex items-center gap-3 text-foreground/70">
                  <Heart className="h-5 w-5" />
                  <MessageCircle className="h-5 w-5" />
                  <Send className="h-5 w-5" />
                </div>
                <Bookmark className="h-5 w-5 text-foreground/70" />
              </div>

              <div className="space-y-1 px-3 pb-3">
                <div>
                  <span className="mr-1 text-sm font-semibold">{clientName}</span>
                  {plainCaption ? (
                    isLong && !captionExpanded ? (
                      <>
                        <span className="text-sm text-foreground/80">{plainCaption.slice(0, LIMIT)}</span>
                        <button onClick={() => setCaptionExpanded(true)} className="ml-0.5 text-sm text-muted-foreground hover:text-primary">... ver mais</button>
                      </>
                    ) : (
                      <span className="whitespace-pre-line text-sm text-foreground/80">{plainCaption}</span>
                    )
                  ) : (
                    <span className="text-sm italic text-muted-foreground">sem legenda</span>
                  )}
                </div>
                {dateFormatted && (
                  <p className="text-[11px] uppercase text-muted-foreground">
                    Publicação prevista para: {dateFormatted}{publication.publish_time ? ` às ${publication.publish_time.slice(0, 5)}` : ""}
                  </p>
                )}
              </div>
            </div>

            {/* Right: internal editing fields */}
            <div className="space-y-4 overflow-y-auto px-4 py-4">
              <div className="space-y-1.5">
                <Label>Tipo de conteúdo</Label>
                {/* "Reels Teste" é um Reels de postagem manual (content_type reel + manual_post), por isso é uma opção à parte */}
                <Select
                  value={publication.manual_post ? REELS_TESTE : publication.content_type}
                  onValueChange={(v: string) => {
                    if (v === REELS_TESTE) save({ content_type: "reel", manual_post: true });
                    else save({ content_type: v as PublicationContentType, manual_post: false });
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {/* "video" is a legacy content_type kept only so old rows still render
                        (see calendar-types.ts) — every video format is Reels now, so it's
                        not offered as a choice here. */}
                    {/* "outro" ("A definir") não é mais oferecido: o sistema define o tipo pela etiqueta e pela mídia;
                        ele só continua listado em quem ainda o tem, para o valor atual aparecer. */}
                    {Object.entries(CONTENT_TYPE_LABELS).filter(([key]) => key !== "video" && (key !== "outro" || publication.content_type === "outro")).map(([key, label]) => (
                      <Fragment key={key}>
                        <SelectItem value={key}>{label}</SelectItem>
                        {key === "reel" && <SelectItem value={REELS_TESTE}>Reels Teste</SelectItem>}
                      </Fragment>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {isFeedType && images.length > 0 && !isCarousel && (
                <div className="space-y-1.5">
                  <Label>Fotos</Label>
                  <Button type="button" variant="outline" size="sm" disabled={mediaUploadBusy} onClick={() => mediaFileInputRef.current?.click()}>
                    {mediaUploadBusy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
                    {mediaUploadLabel ?? "Adicionar mais fotos (vira carrossel)"}
                  </Button>
                  <p className="text-xs text-muted-foreground">Selecione várias de uma vez — cada uma é enquadrada em 1080x1350 e pode ser reajustada com “Ajustar”.</p>
                </div>
              )}

              {isCarousel && (
                <div className="space-y-1.5">
                  <Label>Ordem das páginas do carrossel</Label>
                  <div className="flex flex-wrap gap-2">
                    {images.map((img, idx) => (
                      <HoverCard key={img.id} openDelay={200} closeDelay={0} open={pageToDelete === null && hoverPageId === img.id} onOpenChange={(open) => setHoverPageId(open ? img.id : null)}>
                        <HoverCardTrigger asChild>
                          <div
                            draggable
                            onDragStart={() => setDragImageIndex(idx)}
                            onDragOver={(e) => { e.preventDefault(); setDragOverImageIndex(idx); }}
                            onDragLeave={() => setDragOverImageIndex((i) => (i === idx ? null : i))}
                            onDrop={(e) => { e.preventDefault(); handleReorderDrop(idx); }}
                            onDragEnd={() => { setDragImageIndex(null); setDragOverImageIndex(null); }}
                            className={cn(
                              "relative h-16 w-16 shrink-0 cursor-grab overflow-hidden rounded-lg border-2 transition active:cursor-grabbing",
                              dragImageIndex === idx ? "opacity-40" : "opacity-100",
                              dragOverImageIndex === idx && dragImageIndex !== idx ? "border-primary" : "border-transparent",
                            )}
                          >
                            {img.url ? <img src={img.url} alt="" className="pointer-events-none h-full w-full object-cover" /> : img.videoUrl ? <video src={`${img.videoUrl}#t=0.1`} preload="metadata" muted playsInline className="pointer-events-none h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center bg-muted"><Film className="h-5 w-5 text-muted-foreground" /></span>}
                            {img.videoUrl && (
                              <span className="pointer-events-none absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white"><Play className="h-2.5 w-2.5 fill-white" /></span>
                            )}
                            <span className="pointer-events-none absolute left-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-[9px] font-semibold text-white">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => { setHoverPageId(null); setPageToDelete(idx); }}
                              title={`Apagar a página ${idx + 1}`}
                              aria-label={`Apagar a página ${idx + 1}`}
                              className="absolute right-0.5 top-0.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-destructive"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        </HoverCardTrigger>
                        <HoverCardContent side="top" className="w-auto overflow-hidden rounded-md p-0">
                          {img.url ? <img src={img.url} alt="" className="max-h-80 max-w-80 object-contain" /> : img.videoUrl ? <video src={`${img.videoUrl}#t=0.1`} preload="metadata" muted playsInline className="max-h-80 max-w-80 object-contain" /> : null}
                        </HoverCardContent>
                      </HoverCard>
                    ))}
                    {images.length < MAX_CAROUSEL_IMAGES && (
                      <button
                        type="button"
                        onClick={() => mediaFileInputRef.current?.click()}
                        disabled={mediaUploadBusy}
                        title="Adicionar mais fotos ao carrossel"
                        className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-border bg-muted text-[10px] text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-60"
                      >
                        {mediaUploadBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                        Adicionar
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">Arraste as miniaturas para mudar a ordem das páginas. Máx. 20 fotos — cada uma em 1080x1350. As com ▶ são vídeos.</p>
                </div>
              )}

              {publication.content_type === "reel" && (() => {
                const ownIds = new Set(images.map((img) => img.id));
                const allCandidates = coverCandidatesQ.data ?? [];
                const coverId = publication.cover_attachment_id;
                // When the chosen cover is a PDF-stage suggestion (not one of this task's own
                // attachments), pin it at the front of "Capa do Reel" — as the one actually in
                // use — and hide it from the suggestions row below to free up space there.
                // Pressing its X un-pins it, which naturally makes it reappear in suggestions.
                const pinnedCandidate = coverId && !ownIds.has(coverId)
                  ? allCandidates.find((img) => img.id === coverId)
                  : undefined;
                const coverCandidates = allCandidates.filter((img) => !ownIds.has(img.id) && img.id !== coverId);
                // Own attachments can be hard-deleted from here — they belong to this task.
                // PDF-stage suggestions belong to a *different* task ("Capa"), so their X only
                // clears the selection (if it's the current cover) and never touches that
                // other task's real attachment.
                const renderCoverThumb = (img: { id: string; url: string }, deletable: boolean) => {
                  const isCover = publication.cover_attachment_id
                    ? publication.cover_attachment_id === img.id
                    : img.id === images[0]?.id;
                  return (
                    <HoverCard key={img.id} openDelay={200} closeDelay={0}>
                      <HoverCardTrigger asChild>
                        <div className="group/cover relative h-16 w-16 shrink-0">
                          <button
                            type="button"
                            onClick={() => save({ cover_attachment_id: img.id })}
                            className={cn(
                              "h-full w-full overflow-hidden rounded-lg border-2 transition",
                              isCover ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
                            )}
                          >
                            <img src={toStorageRenderUrl(img.url)} alt="" className="h-full w-full object-cover" />
                            {isCover && (
                              <span className="absolute inset-x-0 bottom-0 bg-primary/90 py-0.5 text-center text-[9px] font-semibold text-primary-foreground">
                                Capa
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (deletable) deleteCoverImage(img.id);
                              else save({ cover_attachment_id: null });
                            }}
                            aria-label={deletable ? "Excluir imagem" : "Remover seleção"}
                            className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-0 shadow-sm transition-opacity group-hover/cover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </HoverCardTrigger>
                      <HoverCardContent side="top" className="w-auto p-1">
                        <img src={toStorageRenderUrl(img.url)} alt="" className="max-h-80 max-w-80 rounded-md object-contain" />
                      </HoverCardContent>
                    </HoverCard>
                  );
                };
                return (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>Capa do Reel</Label>
                      <div
                        onDragOver={(e) => { e.preventDefault(); setCoverDragActive(true); }}
                        onDragLeave={() => setCoverDragActive(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setCoverDragActive(false);
                          const file = e.dataTransfer.files?.[0];
                          if (file) uploadAsCover(file);
                        }}
                        className={cn(
                          "flex flex-wrap gap-2 rounded-lg p-1 transition",
                          coverDragActive && "bg-primary/5 ring-2 ring-primary/40",
                        )}
                      >
                        {pinnedCandidate && renderCoverThumb(pinnedCandidate, false)}
                        {images.map((img) => renderCoverThumb(img, true))}
                        {hasVideo && (
                          <button
                            type="button"
                            onClick={() => setFrameDialogOpen(true)}
                            className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-muted-foreground transition hover:border-primary hover:text-primary"
                          >
                            <Camera className="h-4 w-4" />
                            <span className="text-[9px] font-medium">Do vídeo</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={uploadCover.isPending}
                          onClick={() => coverFileInputRef.current?.click()}
                          className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-60"
                        >
                          {uploadCover.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                          <span className="text-[9px] font-medium">{uploadCover.isPending ? "Enviando" : "Arraste"}</span>
                        </button>
                        <input
                          ref={coverFileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) uploadAsCover(file);
                          }}
                        />
                      </div>
                    </div>

                    {coverCandidates.length > 0 && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-normal text-muted-foreground">
                          Capas Anexadas em {stageLabel("pdf")}
                        </Label>
                        <div className="flex flex-wrap gap-2">
                          {coverCandidates.map((img) => renderCoverThumb(img, false))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Legenda</Label>
                  <div className="flex items-center gap-2">
                    <CaptionEmojiPicker onPick={insertEmoji} onClose={focusCaption} />
                    <span className="text-xs text-muted-foreground">{caption.length}/{CAPTION_LIMIT}</span>
                  </div>
                </div>
                <Textarea
                  ref={captionElRef}
                  value={caption}
                  maxLength={CAPTION_LIMIT}
                  rows={4}
                  onChange={(e) => changeCaption(e.target.value)}
                  onSelect={(e) => { captionCursorRef.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                  onBlur={persistCaption}
                  placeholder="Escreva ou revise a legenda..."
                />
              </div>

              {!isStory && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Colaboradores</Label>
                    <span className="text-xs text-muted-foreground">{collaborators.length}/3</span>
                  </div>
                  <CollaboratorPicker value={collaborators} onChange={(next) => save({ collaborators: next })} clientId={clientId} />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Data de publicação</Label>
                  <Popover open={dateOpen} onOpenChange={setDateOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex h-10 w-full items-center gap-2 rounded-[10px] border border-border/50 bg-muted/30 px-3 text-left text-sm ring-offset-background transition-all duration-200 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-ring/60"
                      >
                        <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                        {publication.publish_date ? (
                          <span>{format(parseISO(publication.publish_date), "dd/MM/yyyy", { locale: ptBR })}</span>
                        ) : (
                          <span className="text-muted-foreground">Selecionar</span>
                        )}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-auto max-h-[min(400px,calc(var(--radix-popover-content-available-height,100vh)-8px))] overflow-y-auto p-0"
                      align="start"
                      side="bottom"
                      collisionPadding={8}
                    >
                      <Calendar
                        mode="single"
                        selected={publication.publish_date ? parseISO(publication.publish_date) : undefined}
                        onSelect={pickDate}
                        locale={ptBR}
                        initialFocus
                        defaultMonth={
                          publication.publish_date
                            ? parseISO(publication.publish_date)
                            : cycleStart
                              ? parseISO(cycleStart)
                              : undefined
                        }
                      />
                      {publication.publish_date && (
                        <div className="border-t p-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full"
                            onClick={() => { if (clientId) setPublicationDate.mutate({ id: publication.id, clientId, date: null }); setDateOpen(false); }}
                          >
                            Limpar
                          </Button>
                        </div>
                      )}
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-1.5">
                  <Label>Horário</Label>
                  <Popover open={timeOpen} onOpenChange={setTimeOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex h-10 w-full items-center gap-2 rounded-[10px] border border-border/50 bg-muted/30 px-3 text-left text-sm ring-offset-background transition-all duration-200 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-ring/60"
                      >
                        <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                        {publication.publish_time ? (
                          <span>{publication.publish_time.slice(0, 5)}</span>
                        ) : (
                          <span className="text-muted-foreground">Selecionar</span>
                        )}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="flex max-h-[calc(var(--radix-popover-content-available-height,100vh)-8px)] w-40 flex-col overflow-y-auto p-2"
                      align="start"
                      side="bottom"
                      collisionPadding={8}
                    >
                      <div className="mb-2 shrink-0 border-b pb-2">
                        <input
                          type="time"
                          value={publication.publish_time?.slice(0, 5) ?? ""}
                          onChange={(e) => {
                            // Save without closing the popover — the native time input
                            // fires onChange per field (hour, then minute), and closing
                            // here would boot the user out mid-edit.
                            if (e.target.value) save({ publish_time: `${e.target.value}:00` });
                          }}
                          className="h-9 w-full rounded-lg border border-border/50 bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                        />
                      </div>
                      <div className="mb-2 grid shrink-0 grid-cols-2 gap-1.5 border-b pb-2">
                        <button
                          type="button"
                          onClick={() => pickTime("12:00")}
                          className={cn(
                            "rounded-lg border px-2.5 py-1.5 text-center text-sm font-medium transition-colors",
                            publication.publish_time?.slice(0, 5) === "12:00"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/50 hover:bg-muted",
                          )}
                        >
                          12h
                        </button>
                        <button
                          type="button"
                          onClick={() => pickTime("18:00")}
                          className={cn(
                            "rounded-lg border px-2.5 py-1.5 text-center text-sm font-medium transition-colors",
                            publication.publish_time?.slice(0, 5) === "18:00"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/50 hover:bg-muted",
                          )}
                        >
                          18h
                        </button>
                      </div>
                      {publication.publish_time && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="-mt-1 mb-2 h-8 w-full shrink-0"
                          onClick={() => { save({ publish_time: null }); setTimeOpen(false); }}
                        >
                          Limpar
                        </Button>
                      )}
                      <div
                        ref={timeListRef}
                        className="flex min-h-[112px] max-h-[240px] flex-col gap-1 overflow-y-auto"
                      >
                        {TIME_SLOTS.map((t) => (
                          <button
                            key={t}
                            ref={(el) => {
                              if (el) timeButtonRefs.current.set(t, el);
                              else timeButtonRefs.current.delete(t);
                            }}
                            type="button"
                            onClick={() => pickTime(t)}
                            className={cn(
                              "shrink-0 rounded-lg border px-2.5 py-1.5 text-center text-sm transition-colors",
                              publication.publish_time?.slice(0, 5) === t
                                ? "border-primary bg-primary text-primary-foreground"
                                : !publication.publish_time && t === nearestTimeSlot()
                                ? "border-primary/60 bg-primary/10 text-foreground"
                                : "border-border/50 hover:bg-muted",
                            )}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
</PopoverContent>
                  </Popover>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={publication.status} onValueChange={(v: PublicationStatus) => save({ status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PUBLICATION_STATUS_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {publication.status === "alteracao_solicitada" && publication.client_feedback && (
                <div className="space-y-1.5">
                  <Label>Alteração solicitada pelo cliente</Label>
                  <div className="rounded-xl border border-destructive bg-destructive p-3">
                    <p className="whitespace-pre-wrap text-sm text-destructive-foreground">{publication.client_feedback}</p>
                  </div>
                </div>
              )}

              {(() => {
                const unsupportedType = publication.content_type === "outro";
                const canPublish = igConnection?.status === "active" && !unsupportedType && pendingCollaborators.length === 0;
                const isPublishing = publication.instagram_status === "publishing";
                const isPublished = publication.instagram_status === "published";
                // marcado à mão: não tem id do post no Instagram (quem o sistema publica sempre tem)
                const isManualPublished = isPublished && !publication.instagram_media_id;
                const hasDateTime = !!publication.publish_date && !!publication.publish_time;
                const scheduleDateTime = hasDateTime
                  ? `${format(parseISO(publication.publish_date!), "dd/MM", { locale: ptBR })} às ${publication.publish_time!.slice(0, 5)}`
                  : null;
                // Depois de apagado, "nova data escolhida" = a data/hora do post ficou depois do momento em que ele foi apagado
                const newDateChosen = hasDateTime && !!publication.instagram_deleted_at
                  && new Date(`${publication.publish_date}T${publication.publish_time}`).getTime() > parseISO(publication.instagram_deleted_at).getTime();
                // Same readiness bar as agendar em massa no Cronograma (missingFieldsFor em
                // CalendarioPublicacaoPanel.tsx) — não faz sentido liberar pro Instagram sem
                // legenda nem mídia final selecionada.
                const missingForSchedule = [
                  !plainCaption ? "legenda" : null,
                  media.length === 0 ? "mídia" : null,
                  pendingCollaborators.length > 0 ? `conferir colaboradores (${pendingCollaborators.map((p) => `@${p}`).join(", ")})` : null,
                ].filter((x): x is string => !!x);
                const publishedAtFormatted = publication.instagram_published_at
                  ? format(parseISO(publication.instagram_published_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
                  : null;

                return (
                  <div className="space-y-1.5 border-t pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="flex items-center gap-1.5">
                        <Instagram className="h-3.5 w-3.5" /> Publicação no Instagram
                      </Label>
                      {isPublished && (
                        <span className="flex items-center gap-1 text-xs text-emerald-600">
                          <Check className="h-3.5 w-3.5" /> {isManualPublished ? "Publicado manualmente" : "Publicado"}
                          {publication.instagram_permalink && (
                            <a href={publication.instagram_permalink} target="_blank" rel="noreferrer" className="underline">
                              ver post
                            </a>
                          )}
                        </span>
                      )}
                      {!isPublished && publication.instagram_deleted_at && (
                        <span className="flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                          <Trash2 className="h-3 w-3" /> Apagado
                        </span>
                      )}
                      {publication.instagram_status === "failed" && (
                        <span className="flex items-center gap-1 text-xs text-destructive" title={publication.instagram_error ?? undefined}>
                          <AlertTriangle className="h-3.5 w-3.5" /> Falhou
                        </span>
                      )}
                    </div>
                    {isPublished && publishedAtFormatted && (
                      <p className="text-xs text-muted-foreground">Publicado em {publishedAtFormatted}</p>
                    )}
                    {publication.instagram_status === "failed" && publication.instagram_error && (
                      <p className="text-xs text-destructive">{publication.instagram_error}</p>
                    )}

                    {publication.instagram_status === "failed" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full gap-1.5"
                        disabled={!canPublish || isPublishing || publishToInstagram.isPending}
                        title={
                          unsupportedType
                            ? "Esse tipo de conteúdo não é publicado automaticamente"
                            : igConnection?.status !== "active"
                              ? "Este cliente ainda não tem o Instagram conectado (veja em Clientes)"
                              : undefined
                        }
                        onClick={() =>
                          publishToInstagram.mutate(
                            { publicationId: publication.id, calendarId: publication.calendar_id },
                            {
                              onSuccess: () => toast.success("Publicado no Instagram."),
                              onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao publicar no Instagram"),
                            },
                          )
                        }
                      >
                        {isPublishing || publishToInstagram.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Tentar novamente
                      </Button>
                    )}

                    {!isPublished && publication.instagram_deleted_at && (
                      <div className="space-y-0 pt-1 text-xs">
                        {publishedAtFormatted && (
                          <>
                            <div className="flex items-start gap-2.5">
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
                              <span>Publicado<br /><span className="text-muted-foreground">{publishedAtFormatted}</span></span>
                            </div>
                            <div className="ml-[4.5px] h-3.5 w-px bg-border" />
                          </>
                        )}
                        <div className="flex items-start gap-2.5">
                          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-destructive" />
                          <span>Apagado no Instagram<br /><span className="text-muted-foreground">{format(parseISO(publication.instagram_deleted_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</span></span>
                        </div>
                        <div className="ml-[4.5px] h-3.5 w-px bg-border" />
                        <div className="flex items-start gap-2.5">
                          {publication.instagram_scheduled ? (
                            <>
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                              <span>Nova data<br /><span className="text-muted-foreground">Agendado para {scheduleDateTime}</span></span>
                            </>
                          ) : newDateChosen ? (
                            <>
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
                              <span>Nova data<br /><span className="text-muted-foreground">{scheduleDateTime} · falta agendar</span></span>
                            </>
                          ) : (
                            <>
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border border-dashed border-muted-foreground" />
                              <span className="text-muted-foreground">Nova data: ainda não escolhida<br />Troque em "Data de publicação", acima.</span>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {!isPublished && !publication.instagram_deleted_at && hasDateTime && !publication.instagram_scheduled && (
                      <p className="text-xs text-amber-600">Ainda não agendado nem publicado.</p>
                    )}

                    {isPublished && !isManualPublished && (
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs text-muted-foreground underline hover:text-destructive"
                        onClick={() => setConfirmDeletedOpen(true)}
                      >
                        <Trash2 className="h-3 w-3" /> Apagou esse post no Instagram? Avisar aqui
                      </button>
                    )}
                    {isManualPublished && (
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground"
                        onClick={() => setConfirmUndoManualOpen(true)}
                      >
                        <RefreshCw className="h-3 w-3" /> Marcou sem querer? Desfazer
                      </button>
                    )}

                    {publication.manual_post && !isPublished && !publication.instagram_scheduled && (() => {
                      const todayIso = format(new Date(), "yyyy-MM-dd");
                      const isLate = manualPostState(publication, todayIso) === "late";
                      return (
                        <div className="space-y-2 rounded-lg border border-pink-500/30 bg-pink-500/5 px-3 py-2.5">
                          <p className="text-xs font-semibold">Reels Teste: postagem manual</p>
                          <p className="text-xs text-muted-foreground">
                            Não entra no agendamento em lote nem no aviso de "sem agendar". Poste no Instagram e marque aqui; a etapa Agendamento da tarefa é concluída junto. Se preferir, também dá para agendar este por aqui, abaixo.
                          </p>
                          {isLate && publication.publish_date && (
                            <p className="text-xs font-semibold text-destructive">{lateLabel(lateDays(publication.publish_date, todayIso))}: a data já passou e ainda não foi marcado como postado.</p>
                          )}
                          <Button size="sm" className="w-full gap-1.5" onClick={() => setConfirmManualOpen(true)}>
                            <Check className="h-3.5 w-3.5" /> Marcar como postado
                          </Button>
                        </div>
                      );
                    })()}

                    {isPublished ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full gap-1.5"
                        disabled={!canPublish || isPublishing || publishToInstagram.isPending}
                        title={
                          unsupportedType
                            ? "Esse tipo de conteúdo não é publicado automaticamente"
                            : igConnection?.status !== "active"
                              ? "Este cliente ainda não tem o Instagram conectado (veja em Clientes)"
                              : undefined
                        }
                        onClick={() =>
                          publishToInstagram.mutate(
                            { publicationId: publication.id, calendarId: publication.calendar_id },
                            {
                              onSuccess: () => toast.success("Publicado no Instagram."),
                              onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao publicar no Instagram"),
                            },
                          )
                        }
                      >
                        {isPublishing || publishToInstagram.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Instagram className="h-3.5 w-3.5" />
                        )}
                        Publicar novamente
                      </Button>
                    ) : !hasDateTime ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full gap-1.5"
                        disabled={!canPublish || isPublishing || publishToInstagram.isPending}
                        title={
                          unsupportedType
                            ? "Esse tipo de conteúdo não é publicado automaticamente"
                            : igConnection?.status !== "active"
                              ? "Este cliente ainda não tem o Instagram conectado (veja em Clientes)"
                              : undefined
                        }
                        onClick={() =>
                          publishToInstagram.mutate(
                            { publicationId: publication.id, calendarId: publication.calendar_id },
                            {
                              onSuccess: () => toast.success("Publicado no Instagram."),
                              onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao publicar no Instagram"),
                            },
                          )
                        }
                      >
                        {isPublishing || publishToInstagram.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Instagram className="h-3.5 w-3.5" />
                        )}
                        Publicar agora no Instagram
                      </Button>
                    ) : publication.instagram_scheduled ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                        <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
                          <Check className="h-3.5 w-3.5" /> Agendado para {scheduleDateTime}
                        </span>
                        <button
                          type="button"
                          className="text-xs text-muted-foreground underline hover:text-foreground"
                          onClick={() => {
                            save({ instagram_scheduled: false });
                            toast.success("Agendamento cancelado.");
                          }}
                        >
                          Cancelar agendamento
                        </button>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full gap-1.5"
                        disabled={!canPublish || missingForSchedule.length > 0}
                        title={
                          unsupportedType
                            ? "Esse tipo de conteúdo não é publicado automaticamente"
                            : igConnection?.status !== "active"
                              ? "Este cliente ainda não tem o Instagram conectado (veja em Clientes)"
                              : missingForSchedule.length > 0
                                ? `Falta preencher: ${missingForSchedule.join(", ")}`
                                : undefined
                        }
                        onClick={() => setConfirmScheduleOpen(true)}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Agendar publicação
                      </Button>
                    )}

                    {!isPublished && !publication.instagram_scheduled && !publication.manual_post && (
                      <p className="pt-0.5 text-center text-xs text-muted-foreground">
                        Já foi postado fora do sistema?{" "}
                        <button type="button" className="underline hover:text-foreground" onClick={() => setConfirmManualOpen(true)}>
                          Marcar como publicado
                        </button>
                      </p>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center gap-2 border-t pt-4">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { const id = publication.task_id; onClose(); onOpenTask(id); }}>
                  <ExternalLink className="h-3.5 w-3.5" /> Abrir tarefa original
                </Button>
                <Button variant="outline" size="sm" className="ml-auto gap-1.5 text-destructive hover:text-destructive" onClick={() => setConfirmRemoveOpen(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Remover do calendário
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PmImageViewer
        images={images.map((img, i) => ({ url: img.url, name: `Imagem ${i + 1}` }))}
        initialIndex={carouselIndex}
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
      />

      <Dialog open={frameDialogOpen} onOpenChange={setFrameDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogTitle>Escolher quadro do vídeo</DialogTitle>
          <DialogDescription>
            Pause o vídeo no take que quiser e use esse quadro como capa.
          </DialogDescription>
          {videos[0] && (
            <video
              ref={frameVideoRef}
              key={videos[0].url}
              src={videos[0].url}
              crossOrigin="anonymous"
              controls
              playsInline
              className="w-full rounded-lg bg-black"
            />
          )}
          <Button onClick={captureVideoFrame} disabled={capturingFrame} className="w-full gap-2">
            {capturingFrame ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            Usar este quadro como capa
          </Button>
        </DialogContent>
      </Dialog>

      <AlertDialog open={pageToDelete !== null} onOpenChange={(open) => { if (!open) setPageToDelete(null); }}>
        <AlertDialogContent onCloseAutoFocus={(e) => e.preventDefault()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar a página {(pageToDelete ?? 0) + 1} do carrossel?</AlertDialogTitle>
            <AlertDialogDescription>O arquivo é apagado de vez, inclusive das outras etapas deste post.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (pageToDelete !== null && images[pageToDelete]) deletePage(images[pageToDelete]); }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmScheduleOpen} onOpenChange={setConfirmScheduleOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Agendar essa publicação?</AlertDialogTitle>
            <AlertDialogDescription>
              {publication.publish_date && publication.publish_time
                ? `Ela será publicada automaticamente no Instagram do cliente em ${format(parseISO(publication.publish_date), "dd/MM", { locale: ptBR })} às ${publication.publish_time.slice(0, 5)}. `
                : ""}
              Confira legenda, mídia e horário antes de confirmar. Você pode cancelar o agendamento depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                save({ instagram_scheduled: true });
                toast.success(
                  publication.publish_date && publication.publish_time
                    ? `Publicação agendada para ${format(parseISO(publication.publish_date), "dd/MM", { locale: ptBR })} às ${publication.publish_time.slice(0, 5)}.`
                    : "Publicação agendada.",
                );
              }}
            >
              Sim, agendar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmManualOpen} onOpenChange={setConfirmManualOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{publication.manual_post ? "Esse Reels já foi postado?" : "Esse post já foi publicado?"}</AlertDialogTitle>
            <AlertDialogDescription>
              Use só se ele já foi ao ar no Instagram, fora do sistema. Ele passa a contar como publicado e não será publicado por aqui.
              {publication.manual_post ? " A etapa Agendamento da tarefa é concluída junto." : ""}
              {" "}Se marcar sem querer, dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // a hora da publicação é a planejada, a menos que ainda esteja no futuro: aí vale o momento da marcação
                const now = new Date();
                const planned = publication.publish_date && publication.publish_time
                  ? new Date(`${publication.publish_date}T${publication.publish_time}`)
                  : null;
                const publishedAt = planned && planned.getTime() <= now.getTime() ? planned : now;
                save({
                  instagram_status: "published",
                  instagram_scheduled: false,
                  instagram_error: null,
                  instagram_deleted_at: null,
                  instagram_published_at: publishedAt.toISOString(),
                });
                toast.success(publication.manual_post ? "Marcado como postado." : "Marcado como publicado manualmente.");
              }}
            >
              Sim, já foi publicado
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmUndoManualOpen} onOpenChange={setConfirmUndoManualOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desfazer "publicado manualmente"?</AlertDialogTitle>
            <AlertDialogDescription>
              O post volta a contar como não publicado e você pode agendá-lo de novo.
              {publication.manual_post ? " A etapa Agendamento da tarefa volta a ficar aberta." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                save({ instagram_status: "not_published", instagram_scheduled: false, instagram_published_at: null });
                toast.success("Marcação desfeita.");
              }}
            >
              Sim, desfazer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDeletedOpen} onOpenChange={setConfirmDeletedOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Esse post foi apagado no Instagram?</AlertDialogTitle>
            <AlertDialogDescription>
              O post não é apagado do Instagram por aqui. Isto só avisa o Cronograma de que ele saiu do ar: volta a contar como não publicado, sai do agendamento
              e você escolhe uma nova data para publicar de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // volta ao estado de "não publicado": o link, o id e a data de publicação do post antigo deixam de valer
                save({
                  instagram_status: "not_published",
                  instagram_scheduled: false,
                  instagram_media_id: null,
                  instagram_creation_id: null,
                  instagram_permalink: null,
                  instagram_error: null,
                  instagram_deleted_at: new Date().toISOString(),
                });
                setConfirmDeletedOpen(false);
                toast.success("Marcado como apagado no Instagram. Escolha uma nova data.");
                setDateOpen(true);
              }}
            >
              Sim, foi apagado
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover publicação do calendário?</AlertDialogTitle>
            <AlertDialogDescription>
              A tarefa original não será apagada, só o item vinculado a ela neste calendário de aprovação.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const removed = publication;
                removePublication.mutate({ id: removed.id, calendarId: removed.calendar_id, taskId: removed.task_id }, {
                  onSuccess: () => toast.success("Removida do calendário.", {
                    duration: 12_000,
                    action: { label: "Desfazer", onClick: () => restorePublication.mutate([removed], { onSuccess: () => toast.success("Restaurada."), onError: (e: any) => toast.error(e?.message ?? "Não foi possível restaurar") }) },
                  }),
                });
                setConfirmRemoveOpen(false);
                onClose();
              }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AvatarCropDialog
        open={!!feedCropSrc}
        imageSrc={feedCropSrc ?? ""}
        title={`Ajustar foto pro ${(instagramFormat ?? FEED_FORMAT).label}`}
        aspect={(instagramFormat ?? FEED_FORMAT).aspect}
        cropShape="rect"
        outputWidth={(instagramFormat ?? FEED_FORMAT).width}
        outputHeight={(instagramFormat ?? FEED_FORMAT).height}
        onConfirm={handleFeedCropConfirm}
        onCancel={handleFeedCropCancel}
      />
    </>
  );
}
