-- Atualiza as métricas do Instagram todo dia às 6h (Brasília), um pedido por cliente conectado.
select cron.schedule(
  'instagram-insights-daily',
  '0 9 * * *',
  $$
  select net.http_post(
    url := (select regexp_replace(decrypted_secret, 'instagram-publish$', 'instagram-insights') from vault.decrypted_secrets where name = 'instagram_publish_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'instagram_cron_secret')
    ),
    body := jsonb_build_object('action', 'run_daily', 'client_id', client_id),
    timeout_milliseconds := 150000
  )
  from public.instagram_connections
  where status = 'active';
  $$
);
