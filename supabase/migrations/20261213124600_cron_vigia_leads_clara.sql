-- 13/12/2026 (autorizado pela Adriana: "autorizo 4"): cron da varredura de leads sem a Clara.
-- Aplicar SÓ DEPOIS de: (1) a migration 20261213124500 (função leads_sem_clara_verificar) estar
-- aplicada; (2) a function vigia-leads-clara estar publicada e testada em ensaio.
-- Mesmo com este cron ligado, a function NÃO envia e-mail até existir o segredo
-- VIGIA_LEADS_CLARA=ativo (sem ele, cada rodada é só ensaio e não grava nada).
-- A cada 30 min, nos minutos 10 e 40 (fora da virada da hora e longe do vigia de saúde, 3/18/33/48).
-- Rollback: select cron.unschedule('vigia-leads-clara-cron-job');
select cron.unschedule('vigia-leads-clara-cron-job')
where exists (select 1 from cron.job where jobname = 'vigia-leads-clara-cron-job');

select cron.schedule(
  'vigia-leads-clara-cron-job',
  '10,40 * * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/vigia-leads-clara',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cron$
);
