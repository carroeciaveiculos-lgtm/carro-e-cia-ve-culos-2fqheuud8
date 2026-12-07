-- 07/12/2026 — Fase 1 do plano de paridade com a Skalo (docs/plano-paridade-skalo.md).
-- Rotinas automáticas dos leads de portal. Aplicar SÓ DEPOIS de:
--   1. a migration 20261207150000_portal_leads_recebidos estar aplicada;
--   2. as functions portais-email-leads e napista-leads-sync estarem publicadas e testadas em
--      ensaio ({"dry_run": true});
--   3. (e-mail) os segredos PORTAIS_IMAP_CAIXAS e da senha estarem cadastrados pela Adriana.
-- A cada 5 min, desencontradas (minutos 1,6,11... e 3,8,13...) e fora da virada da hora.
-- Rollback:
--   select cron.unschedule('portais-email-leads-cron-job');
--   select cron.unschedule('napista-leads-sync-cron-job');

select cron.unschedule('portais-email-leads-cron-job')
where exists (select 1 from cron.job where jobname = 'portais-email-leads-cron-job');

select cron.schedule(
  'portais-email-leads-cron-job',
  '1-59/5 * * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/portais-email-leads',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);

select cron.unschedule('napista-leads-sync-cron-job')
where exists (select 1 from cron.job where jobname = 'napista-leads-sync-cron-job');

select cron.schedule(
  'napista-leads-sync-cron-job',
  '3-59/5 * * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/napista-leads-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cron$
);
