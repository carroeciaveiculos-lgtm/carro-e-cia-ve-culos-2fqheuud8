-- Clara chama quem simulou financiamento no site e não escreveu no WhatsApp em 5 minutos
-- (29/11/2026, autorizado pela Adriana). Aplicar SÓ DEPOIS de a função simulador-clara-cron estar
-- publicada. A cada minuto. A função confere x-internal-secret, manda no máximo 1 vez por lead e só
-- para leads de 5 a 60 minutos atrás.
-- Rollback: select cron.unschedule('simulador-clara-cron-job');

select cron.unschedule('simulador-clara-cron-job')
where exists (select 1 from cron.job where jobname = 'simulador-clara-cron-job');

select cron.schedule(
  'simulador-clara-cron-job',
  '* * * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/simulador-clara-cron',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);
