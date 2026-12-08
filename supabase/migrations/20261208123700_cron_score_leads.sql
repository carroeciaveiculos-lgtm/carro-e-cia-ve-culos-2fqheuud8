-- 08/12/2026 - recalculo diario da nota dos leads (queda por tempo, como no Skalo).
-- Aplicar SO DEPOIS de 20261208123632 estar aplicada e da function score-leads-cron estar publicada.
-- Nao existia cron de score (conferido em cron.job em 08/12/2026). 1x/dia, 10:15 UTC (07:15 em Brasilia).
-- Rollback: select cron.unschedule('score-leads-cron-job');

select cron.unschedule('score-leads-cron-job')
where exists (select 1 from cron.job where jobname = 'score-leads-cron-job');

select cron.schedule(
  'score-leads-cron-job',
  '15 10 * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/score-leads-cron',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
  $cron$
);
