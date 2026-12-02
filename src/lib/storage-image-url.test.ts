import { describe, expect, it } from "vitest";
import { thumbnailFallbackUrl, toStorageRenderUrl } from "./storage-image-url";

const BASE = "https://abc.supabase.co/storage/v1";
const thumb = `${BASE}/object/public/pm-attachments/thumbnails/task-1/foto.jpg`;

describe("toStorageRenderUrl", () => {
  it("deixa a miniatura do sistema no endereço direto, sem encolhimento", () => {
    expect(toStorageRenderUrl(thumb)).toBe(thumb);
  });

  it("continua encolhendo as outras imagens do Storage", () => {
    const logo = `${BASE}/object/public/app-assets/logo.png`;
    const out = toStorageRenderUrl(logo)!;
    expect(out).toContain("/render/image/public/app-assets/logo.png");
    expect(out).toContain("width=1600");
    expect(out).toContain("resize=contain");
  });

  it("não mexe em endereços de fora do Storage", () => {
    expect(toStorageRenderUrl("https://exemplo.com/a.jpg")).toBe("https://exemplo.com/a.jpg");
    expect(toStorageRenderUrl(null)).toBeUndefined();
  });
});

describe("thumbnailFallbackUrl", () => {
  it("devolve o caminho antigo, com encolhimento, para uma miniatura", () => {
    const out = thumbnailFallbackUrl(thumb)!;
    expect(out).toContain("/render/image/public/pm-attachments/thumbnails/task-1/foto.jpg");
  });

  it("não age em imagens que não são miniaturas", () => {
    expect(thumbnailFallbackUrl(`${BASE}/object/public/app-assets/logo.png`)).toBeNull();
    expect(thumbnailFallbackUrl(`${BASE}/render/image/public/pm-attachments/thumbnails/t/f.jpg?width=1600`)).toBeNull();
  });
});
