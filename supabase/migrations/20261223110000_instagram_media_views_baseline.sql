-- Setas da Galeria do Sucesso: views_prev é o número de ontem. Todo dia, antes da atualização das
-- 6h (Brasília), o de hoje vira base e a base vira "ontem". A função do Instagram não toca nestes campos.
alter table public.instagram_media_insights add column if not exists views_base integer, add column if not exists views_prev integer;
update public.instagram_media_insights set views_base = views, views_prev = views where views is not null;
select cron.schedule('instagram-views-baseline', '55 8 * * *', $$
  update public.instagram_media_insights set views_prev = views_base, views_base = views where posted_at > now() - interval '45 days';
$$);
