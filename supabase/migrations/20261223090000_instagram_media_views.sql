-- Visualizações por post (Galeria do Sucesso).
alter table public.instagram_media_insights add column if not exists views integer;
