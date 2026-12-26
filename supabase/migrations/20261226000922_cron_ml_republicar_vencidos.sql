-- 25/12/2026 (sim da Dryka): liga a republicação automática dos anúncios vencidos do Mercado Livre.
-- Para desligar: repetir este comando com body := '{}'::jsonb.
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'ml-conferir-anuncios-diario'),
  command := $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/ml-conferir-anuncios',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{"republicar": true}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);
