import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { makeGalleryImages } from "./watermark";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tabelas novas, ainda fora dos tipos gerados
const sb = supabase as any;
const BUCKET = "photo-galleries";

export type Gallery = {
  id: string;
  agency_id: string;
  client_name: string;
  title: string;
  token: string;
  drive_folder_id: string | null;
  package_limit: number | null;
  client_note: string | null;
  submitted_at: string | null;
  created_at: string;
  total: number;
  picked: number;
};

export type GalleryPhoto = {
  id: string;
  file_name: string;
  drive_file_id: string | null;
  preview_path: string;
  thumb_path: string;
  selected: boolean;
  position: number;
  thumbUrl: string;
};

export function useGalleries() {
  return useQuery<Gallery[]>({
    queryKey: ["photo_galleries"],
    queryFn: async () => {
      const { data, error } = await sb
        .from("photo_galleries")
        .select("*, photos:photo_gallery_photos(count), chosen:photo_gallery_photos(count)")
        .eq("chosen.selected", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((row: Gallery & { photos: { count: number }[]; chosen: { count: number }[] }) => ({
        ...row,
        total: row.photos?.[0]?.count ?? 0,
        picked: row.chosen?.[0]?.count ?? 0,
      }));
    },
  });
}

async function fetchPhotos(galleryId: string): Promise<Omit<GalleryPhoto, "thumbUrl">[]> {
  const all: Omit<GalleryPhoto, "thumbUrl">[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from("photo_gallery_photos")
      .select("id, file_name, drive_file_id, preview_path, thumb_path, selected, position")
      .eq("gallery_id", galleryId)
      .order("position")
      .order("file_name")
      .range(from, from + 999);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < 1000) return all;
  }
}

export function useGalleryPhotos(galleryId: string) {
  return useQuery<GalleryPhoto[]>({
    queryKey: ["photo_gallery_photos", galleryId],
    queryFn: async () => {
      const photos = await fetchPhotos(galleryId);
      const urls = new Map<string, string>();
      for (let i = 0; i < photos.length; i += 500) {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(photos.slice(i, i + 500).map((p) => p.thumb_path), 60 * 60 * 6);
        if (error) throw error;
        for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
      }
      return photos.map((p) => ({ ...p, thumbUrl: urls.get(p.thumb_path) ?? "" }));
    },
  });
}

export type GalleryFields = Pick<Gallery, "client_name" | "title" | "package_limit">;

export function useCreateGallery() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GalleryFields): Promise<string> => {
      const { data, error } = await sb.from("photo_galleries").insert(input).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["photo_galleries"] }),
  });
}

async function removeFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
}

export function useGalleryActions(galleryId: string) {
  const qc = useQueryClient();
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["photo_galleries"] }),
    qc.invalidateQueries({ queryKey: ["photo_gallery_photos", galleryId] }),
  ]);
  return {
    refresh,
    update: async (fields: GalleryFields) => {
      const { error } = await sb.from("photo_galleries").update(fields).eq("id", galleryId);
      if (error) throw error;
      await refresh();
    },
    removePhoto: async (photo: GalleryPhoto) => {
      const { error } = await sb.from("photo_gallery_photos").delete().eq("id", photo.id);
      if (error) throw error;
      await removeFiles([photo.preview_path, photo.thumb_path]);
      await refresh();
    },
    removeGallery: async () => {
      const photos = await fetchPhotos(galleryId);
      await removeFiles(photos.flatMap((p) => [p.preview_path, p.thumb_path]));
      const { error } = await sb.from("photo_galleries").delete().eq("id", galleryId);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["photo_galleries"] });
    },
    reopen: async () => {
      const { error } = await sb.from("photo_galleries").update({ submitted_at: null }).eq("id", galleryId);
      if (error) throw error;
      await refresh();
    },
  };
}

// a escolha "sem marca d'água" fica registrada no nome do arquivo, assim a galeria não mistura os dois tipos
export const hasWatermark = (photo: { preview_path: string }) => !photo.preview_path.includes("-limpa");

type Paths = { preview_path: string; thumb_path: string };

/** Gera as duas cópias, sobe e grava os caminhos; se algo falhar, não deixa arquivo solto. */
async function saveCopies(gallery: Gallery, source: Blob, label: string | null, persist: (paths: Paths) => PromiseLike<{ error: unknown }>) {
  const { preview, thumb } = await makeGalleryImages(source, label);
  const base = `${gallery.agency_id}/${gallery.id}/${crypto.randomUUID()}${label ? "" : "-limpa"}`;
  const paths: Paths = { preview_path: `${base}.jpg`, thumb_path: `${base}-mini.jpg` };
  try {
    for (const [path, blob] of [[paths.preview_path, preview], [paths.thumb_path, thumb]] as const) {
      const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
    }
    const { error } = await persist(paths);
    if (error) throw error;
  } catch (err) {
    await removeFiles([paths.preview_path, paths.thumb_path]);
    throw err;
  }
}

/** Reduz, carimba (se `label` vier) e guarda uma foto na galeria. */
export async function addPhoto(gallery: Gallery, file: { name: string; blob: Blob; driveFileId?: string; position: number }, label: string | null) {
  await saveCopies(gallery, file.blob, label, (paths) =>
    sb.from("photo_gallery_photos").insert({
      gallery_id: gallery.id,
      file_name: file.name,
      drive_file_id: file.driveFileId ?? null,
      position: file.position,
      ...paths,
    }));
}

/** Refaz as cópias com ou sem marca, sem mexer no que o cliente escolheu. */
export async function restampPhoto(gallery: Gallery, photo: GalleryPhoto, label: string | null) {
  // para colocar a marca basta a cópia já guardada; para tirar, só buscando de novo no Drive
  let source: Blob;
  if (label) {
    const { data, error } = await supabase.storage.from(BUCKET).download(photo.preview_path);
    if (error) throw error;
    source = data;
  } else {
    source = await downloadDrivePhoto(gallery.drive_folder_id!, photo.drive_file_id!);
  }
  await saveCopies(gallery, source, label, (paths) => sb.from("photo_gallery_photos").update(paths).eq("id", photo.id));
  await removeFiles([photo.preview_path, photo.thumb_path]);
}

async function driveCall(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("photo-gallery-drive", { body });
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? "Não consegui falar com o Drive");
  }
  return data;
}

export function useDriveStatus() {
  return useQuery<{ configured: boolean; email: string | null }>({
    queryKey: ["photo_gallery_drive_status"],
    queryFn: () => driveCall({ action: "status" }),
    staleTime: 60_000,
  });
}

export async function listDriveFolder(folder: string): Promise<{ folderId: string; files: { id: string; name: string }[] }> {
  return driveCall({ action: "list", folder });
}

export async function downloadDrivePhoto(folderId: string, fileId: string): Promise<Blob> {
  return driveCall({ action: "image", folderId, fileId });
}

// um zip a cada 60 fotos: os originais são grandes e o navegador não aguenta todos de uma vez
const PER_ZIP = 60;

function saveFile(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** O original do Drive ou, para as enviadas do computador, a cópia guardada (`reduced`). */
async function bestCopy(gallery: Gallery, photo: GalleryPhoto): Promise<{ blob: Blob; reduced: boolean }> {
  if (photo.drive_file_id && gallery.drive_folder_id) {
    return { blob: await driveCall({ action: "original", folderId: gallery.drive_folder_id, fileId: photo.drive_file_id }), reduced: false };
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(photo.preview_path);
  if (error) throw error;
  return { blob: data, reduced: true };
}

/** Baixa uma foto só, sem zip. */
export async function downloadPhoto(gallery: Gallery, photo: GalleryPhoto) {
  const { blob, reduced } = await bestCopy(gallery, photo);
  saveFile(blob, photo.file_name);
  return { reduced };
}

/** A cópia grande, para ver a foto na tela. */
export function usePhotoPreview(path: string | undefined) {
  return useQuery({
    queryKey: ["photo_gallery_preview", path],
    enabled: !!path,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path!, 60 * 60 * 6);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

/** Baixa as fotos em zip: o original do Drive ou, para as enviadas do computador, a cópia guardada. */
export async function downloadPhotos(gallery: Gallery, photos: GalleryPhoto[], onProgress: (done: number) => void) {
  const JSZip = (await import("jszip")).default;
  const parts = Math.ceil(photos.length / PER_ZIP);
  const name = gallery.client_name.replace(/[\\/:*?"<>|]/g, "-");
  let done = 0;
  let failed = 0;
  let reduced = 0;
  for (let part = 0; part < parts; part++) {
    const zip = new JSZip();
    const queue = photos.slice(part * PER_ZIP, (part + 1) * PER_ZIP);
    let added = 0;
    const worker = async () => {
      for (let photo = queue.shift(); photo; photo = queue.shift()) {
        try {
          const copy = await bestCopy(gallery, photo);
          zip.file(photo.file_name, copy.blob);
          if (copy.reduced) reduced += 1;
          added += 1;
        } catch (err) {
          console.error(err);
          failed += 1;
        }
        onProgress(++done);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (added) saveFile(await zip.generateAsync({ type: "blob" }), `${name} - escolhidas${parts > 1 ? ` ${part + 1} de ${parts}` : ""}.zip`);
  }
  return { failed, reduced };
}

export async function saveDriveFolder(galleryId: string, folderId: string) {
  await sb.from("photo_galleries").update({ drive_folder_id: folderId }).eq("id", galleryId);
}
