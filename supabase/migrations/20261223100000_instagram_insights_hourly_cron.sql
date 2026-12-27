-- De hora em hora, atualiza os posts do mês (Galeria do Sucesso). Só para os clientes cuja
-- atualização vem funcionando; quem reconectar entra depois da rodada diária das 6h.
select cron.schedule(
  'instagram-insights-hourly',
  '30 * * * *',
  $$
  select net.http_post(
    url := (select regexp_replace(decrypted_secret, 'instagram-publish$', 'instagram-insights') from vault.decrypted_secrets where name = 'instagram_publish_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'instagram_cron_secret')
    ),
    body := jsonb_build_object('action', 'run_daily', 'mode', 'posts', 'client_id', c.client_id),
    timeout_milliseconds := 90000
  )
  from public.instagram_connections c
  where c.status = 'active'
    and exists (select 1 from public.instagram_media_insights m where m.client_id = c.client_id and m.captured_at > now() - interval '2 days');
  $$
);
