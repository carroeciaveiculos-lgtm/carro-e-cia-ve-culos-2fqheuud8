-- 03/12/2026 (autorizado pela Adriana): cron do vigia de dentro. Aplicar SÓ DEPOIS de a function
-- saude-sistema estar publicada e testada em ensaio. Minutos 3,18,33,48 (fora da virada da hora e
-- desencontrado do vigia do GitHub, que roda em 7,22,37,52).
-- Rollback: select cron.unschedule('saude-sistema-cron-job');
select cron.unschedule('saude-sistema-cron-job')
where exists (select 1 from cron.job where jobname = 'saude-sistema-cron-job');

select cron.schedule(
  'saude-sistema-cron-job',
  '3,18,33,48 * * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/saude-sistema',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cron$
);
