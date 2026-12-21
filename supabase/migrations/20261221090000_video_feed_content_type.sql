-- Vídeo horizontal que vai só para o feed (não é Reels): tipo próprio, que mantém o formato do vídeo.
alter type public.publication_content_type add value if not exists 'video_feed';
