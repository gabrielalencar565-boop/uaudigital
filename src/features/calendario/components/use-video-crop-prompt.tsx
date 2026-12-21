import { useCallback, useState, type ReactNode } from "react";

import type { InstagramFormat } from "../calendar-types";
import { needsCrop, readVideoDimensions, type Framing, type VideoDims } from "../lib/video-crop";
import { VideoCropDialog } from "./VideoCropDialog";

export type CropChoice = { cancelled: boolean; framing?: Framing };

/** `chooseCrop` abre a escolha só quando o vídeo não tem a proporção do formato; sem corte a fazer, segue direto. */
export function useVideoCropPrompt(): { chooseCrop: (file: File, format: InstagramFormat) => Promise<CropChoice>; cropDialog: ReactNode } {
  const [request, setRequest] = useState<{ file: File; dims: VideoDims; format: InstagramFormat; resolve: (choice: CropChoice) => void } | null>(null);

  const chooseCrop = useCallback(async (file: File, format: InstagramFormat): Promise<CropChoice> => {
    const dims = await readVideoDimensions(file);
    if (!dims || !needsCrop(dims, format.aspect)) return { cancelled: false };
    return new Promise<CropChoice>((resolve) => setRequest({ file, dims, format, resolve }));
  }, []);

  const finish = (choice: CropChoice) => {
    request?.resolve(choice);
    setRequest(null);
  };

  const cropDialog = request ? (
    <VideoCropDialog file={request.file} dims={request.dims} format={request.format} onConfirm={(framing) => finish({ cancelled: false, framing })} onCancel={() => finish({ cancelled: true })} />
  ) : null;
  return { chooseCrop, cropDialog };
}
