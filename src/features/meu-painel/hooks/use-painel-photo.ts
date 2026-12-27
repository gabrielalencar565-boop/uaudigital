import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useSession } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { removeBackground } from "../lib/remove-background";
import { onBrandBackground } from "../lib/round-photo";

/** Foto e ajuste guardados só neste navegador por versões anteriores (valem para quem está logado). */
const LOCAL_PHOTO = "painel_foto_recortada";
const LOCAL_ADJUST = "painel_foto_ajuste_direita";

export const DEFAULT_ADJUST = { size: 56, down: 0, side: 0 };
export type PhotoAdjust = typeof DEFAULT_ADJUST;
export const ADJUST_FIELDS: { key: keyof PhotoAdjust; label: string; min: number; max: number }[] = [
  { key: "size", label: "Tamanho", min: -20, max: 140 },
  { key: "down", label: "Descer", min: 0, max: 120 },
  { key: "side", label: "Lados", min: -200, max: 80 },
];

/**
 * Prepara a foto sem fundo: corta a sobra transparente em volta, enquadra do peito para cima
 * (assim a pessoa fica grande em qualquer foto) e reduz mantendo a transparência.
 */
async function readCutout(file: Blob) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bitmap.height);
  const full = document.createElement("canvas");
  full.width = Math.round(bitmap.width * scale);
  full.height = Math.round(bitmap.height * scale);
  const ctx = full.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, full.width, full.height);
  const { data } = ctx.getImageData(0, 0, full.width, full.height);
  const alpha = (x: number, y: number) => data[(y * full.width + x) * 4 + 3]!;
  let minX = full.width, maxX = -1, minY = full.height, maxY = -1;
  for (let y = 0; y < full.height; y++) {
    for (let x = 0; x < full.width; x++) {
      if (alpha(x, y) <= 40) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) throw new Error("imagem vazia");
  const width = maxX - minX + 1;
  const height = Math.min(maxY - minY + 1, Math.round(width * 1.2));
  const shrink = Math.min(1, 900 / height);
  const out = document.createElement("canvas");
  out.width = Math.round(width * shrink);
  out.height = Math.round(height * shrink);
  out.getContext("2d")!.drawImage(full, minX, minY, width, height, 0, 0, out.width, out.height);
  // uma foto redonda tem cantos transparentes, mas encosta no meio dos quatro lados: ainda tem fundo
  const midX = Math.round((minX + maxX) / 2), midY = Math.round((minY + maxY) / 2);
  const round = Math.abs(width / (maxY - minY + 1) - 1) < 0.08 && [[midX, minY + 2], [midX, maxY - 2], [minX + 2, midY], [maxX - 2, midY]].every(([x, y]) => alpha(x!, y!) > 200);
  return { url: out.toDataURL("image/webp", 0.9), hasBackground: round || (alpha(0, 0) > 250 && alpha(full.width - 1, 0) > 250) };
}

export type PreparedPhoto = { cutout: string; avatar: string; hasBackground: boolean; panelOnly?: boolean };

/** Da mesma imagem saem a foto do painel (inteira) e a do perfil (quadrado do alto, onde fica o rosto). */
export async function preparePhoto(file: Blob, { force = false } = {}): Promise<PreparedPhoto> {
  const original = await readCutout(file);
  let cutout = original;
  // foto com fundo: recorta sozinho; se não der, ela fica redonda no painel
  if (force || original.hasBackground) {
    try {
      cutout = await readCutout(await removeBackground(file));
      cutout.hasBackground = false;
    } catch (error) {
      cutout = { ...original, hasBackground: true };
      console.error("Não foi possível tirar o fundo da foto", error);
    }
  }
  // a do perfil continua com o fundo original
  const bitmap = await createImageBitmap(await (await fetch(original.url)).blob());
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, 0, side, side, 0, 0, 512, 512);
  return { cutout: cutout.url, avatar: canvas.toDataURL("image/webp", 0.9), hasBackground: cutout.hasBackground };
}

export async function uploadPhoto(userId: string, dataUrl: string, prefix = "") {
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${userId}/${prefix}${crypto.randomUUID()}.webp`;
  const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (up.error) throw up.error;
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

// o enquadramento vai junto no endereço da foto (#s=56&d=0&x=0), sem precisar de coluna nova no banco
function parseSaved(value: string | null | undefined) {
  if (!value) return null;
  const [url, hash] = value.split("#");
  const q = new URLSearchParams(hash ?? "");
  const num = (key: string, fallback: number) => (q.has(key) && Number.isFinite(Number(q.get(key))) ? Number(q.get(key)) : fallback);
  return { url: url!, adjust: { size: num("s", DEFAULT_ADJUST.size), down: num("d", DEFAULT_ADJUST.down), side: num("x", DEFAULT_ADJUST.side) } };
}

function localAdjust(): PhotoAdjust {
  try {
    return { ...DEFAULT_ADJUST, ...JSON.parse(localStorage.getItem(LOCAL_ADJUST) ?? "{}") };
  } catch {
    return DEFAULT_ADJUST;
  }
}

/** A foto da pessoa no topo do Meu Painel. É a mesma do perfil: sem fundo aparece grande (banner_photo_url), com fundo fica redonda. */
export function usePainelPhoto(userId: string | undefined) {
  const { user } = useSession();
  const own = !!userId && userId === user?.id;
  const qc = useQueryClient();
  const [local, setLocal] = useState(() => localStorage.getItem(LOCAL_PHOTO));
  const [draft, setDraft] = useState<PreparedPhoto | null>(null);
  const [draftAdjust, setDraftAdjust] = useState<PhotoAdjust | null>(null);
  const [warning, setWarning] = useState("");
  const [round, setRound] = useState<string | null>(null);
  const [cutting, setCutting] = useState(false);

  const savedQ = useQuery({
    queryKey: ["painel_foto", userId],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("team_members").select("banner_photo_url, avatar_url").eq("user_id", userId!).maybeSingle();
      if (error) throw error;
      return { photo: parseSaved(data?.banner_photo_url), avatar: data?.avatar_url ?? null };
    },
  });
  const saved = savedQ.data?.photo ?? null;

  // uma foto guardada antes do enquadramento automático é ajustada ao abrir
  useEffect(() => {
    const stored = localStorage.getItem(LOCAL_PHOTO);
    if (!stored) return;
    void fetch(stored).then((r) => r.blob()).then(readCutout).then((r) => setLocal(r.url)).catch(() => undefined);
  }, []);

  const localPhoto = own && !saved && !savedQ.isLoading ? local : null;
  // foto recortada (grande); com fundo, o painel usa a redonda do perfil
  const url = draft ? (draft.hasBackground ? null : draft.cutout) : (saved?.url ?? localPhoto);
  const avatar = round ?? (draft && !draft.panelOnly ? draft.avatar : null) ?? savedQ.data?.avatar ?? null;
  const adjust = draftAdjust ?? saved?.adjust ?? (own ? localAdjust() : DEFAULT_ADJUST);

  const cut = async (source: () => Promise<Blob>, panelOnly: boolean, roundBlob?: Blob) => {
    setCutting(true);
    setWarning("");
    try {
      const result = await preparePhoto(await source(), { force: panelOnly });
      setRound(null);
      setDraft({ ...result, ...(roundBlob && { avatar: URL.createObjectURL(roundBlob) }), panelOnly });
      if (result.hasBackground) setWarning("Não consegui tirar o fundo: no painel a foto fica redonda.");
    } catch {
      setWarning("Não consegui usar essa imagem.");
    } finally {
      setCutting(false);
    }
  };

  const makeRound = async (blob: Blob) => {
    setCutting(true);
    try {
      return await onBrandBackground(blob);
    } finally {
      setCutting(false);
    }
  };

  /** round: o recorte redondo que a pessoa escolheu (com fundo); sem ele, usa o alto da foto. */
  const pick = async (file: File | undefined, round?: Blob) => {
    if (file) await cut(async () => file, false, round);
  };

  /** Recorta a foto de perfil que a pessoa já tem, só para o painel. */
  const cutAvatar = async () => {
    const source = savedQ.data?.avatar;
    if (source) await cut(async () => (await fetch(source)).blob(), true);
  };

  const write = async (fields: { banner_photo_url?: string | null; avatar_url?: string }) => {
    const { data, error } = await supabase.from("team_members").update(fields).eq("user_id", userId!).select("user_id");
    if (error) throw error;
    if (!data?.length) throw new Error("sem permissão para mudar essa foto");
    const { error: profileError } = await supabase.from("profiles").update(fields).eq("user_id", userId!);
    if (profileError) throw profileError;
  };

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["painel_foto", userId] });
    for (const key of ["my_profile", "profiles", "team_members"]) void qc.invalidateQueries({ queryKey: [key] });
    setDraft(null);
    setDraftAdjust(null);
    setRound(null);
    setWarning("");
  };

  // keepAvatar: a foto do perfil é gravada por quem chamou (Editar perfil), aqui só a do painel
  const save = useMutation({
    mutationFn: async ({ keepAvatar = false }: { keepAvatar?: boolean; silent?: boolean }) => {
      const framed = (base: string) => `${base}#s=${adjust.size}&d=${adjust.down}&x=${adjust.side}`;
      if (round) {
        // só o recorte redondo mudou (ou junto com o do painel)
        await write({ avatar_url: await uploadPhoto(userId!, round) });
        if (!draft && !draftAdjust) return;
      }
      if (draft && (draft.panelOnly || keepAvatar)) {
        if (draft.panelOnly && draft.hasBackground) throw new Error("não consegui tirar o fundo dessa foto");
        await write({ banner_photo_url: draft.hasBackground ? null : framed(await uploadPhoto(userId!, draft.cutout, "banner-")) });
        return;
      }
      if (draft) {
        // foto nova vale para os dois lugares
        const avatarUrl = await uploadPhoto(userId!, draft.avatar);
        const banner = draft.hasBackground ? null : framed(await uploadPhoto(userId!, draft.cutout, "banner-"));
        await write({ avatar_url: avatarUrl, banner_photo_url: banner });
        return;
      }
      const base = saved?.url ?? (localPhoto ? await uploadPhoto(userId!, localPhoto, "banner-") : null);
      if (!base) throw new Error("escolha uma foto primeiro");
      await write({ banner_photo_url: framed(base) });
    },
    onSuccess: async (_, { silent }) => {
      await refresh();
      if (!silent) toast.success("Foto salva.");
    },
    onError: (e: Error, { silent }) => {
      if (!silent) toast.error(`Não deu para salvar a foto: ${e.message}`);
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (saved) await write({ banner_photo_url: null });
      if (own) {
        localStorage.removeItem(LOCAL_PHOTO);
        setLocal(null);
      }
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Foto do painel removida.");
    },
    onError: (e: Error) => toast.error(`Não deu para remover a foto: ${e.message}`),
  });

  return {
    url,
    avatar,
    adjust,
    warning,
    change: setDraftAdjust,
    pick,
    makeRound,
    cropRound: (blob: Blob) => setRound(URL.createObjectURL(blob)),
    cutAvatar,
    cutting,
    discard: () => { setDraft(null); setDraftAdjust(null); setRound(null); setWarning(""); },
    save: (done?: () => void) => save.mutate({}, { onSuccess: done }),
    saveWithProfile: () => save.mutateAsync({ keepAvatar: true, silent: true }),
    remove: () => {
      if (window.confirm("Tirar a foto grande do painel?")) remove.mutate();
    },
    hasNewPhoto: !!draft,
    replacesAvatar: !!draft && !draft.panelOnly,
    dirty: !!draft || !!draftAdjust || !!round || !!localPhoto,
    saving: save.isPending || remove.isPending,
  };
}
