-- 25/12/2026: com a republicação ligada, a conferência do Mercado Livre pode passar de 60 s
-- (cada carro republicado leva alguns segundos). O cron passa a esperar 150 s pela resposta.
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'ml-conferir-anuncios-diario'),
  command := $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/ml-conferir-anuncios',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{"republicar": true}'::jsonb,
      timeout_milliseconds := 150000
    );
  $cron$
);
