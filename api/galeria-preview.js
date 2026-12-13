// Prévia do link /galeria/:token no WhatsApp e afins. O vercel.json só desvia para cá os robôs que montam a
// prévia (eles não rodam JavaScript); quem abre o link no navegador continua recebendo o app normalmente.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://bzzubzjbsjwuvchuhklr.supabase.co";

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function loadGallery(token) {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/public-photo-gallery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview", token }),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const token = String(req.query?.token ?? "");
  const gallery = await loadGallery(token);
  const title = gallery ? `${gallery.clientName}, suas fotos chegaram!` : "Suas fotos";
  const description = "Hora de escolher as suas favoritas.";
  const meta = [
    ["og:type", "website"],
    ["og:site_name", gallery?.agencyName],
    ["og:title", title],
    ["og:description", description],
    ["og:image", gallery?.image],
  ]
    .filter(([, content]) => content)
    .map(([property, content]) => `<meta property="${property}" content="${escapeHtml(content)}">`)
    .join("");

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>${meta}</head>` +
      `<body><a href="/galeria/${encodeURIComponent(token)}?abrir=1">Ver as fotos</a></body></html>`,
  );
}
