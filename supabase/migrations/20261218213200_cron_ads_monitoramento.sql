-- 18/12/2026: coleta diária dos números da Meta para a aba Monitoramento de Campanhas.
-- APLICAR SÓ COM O "SIM" DA DRYKA e depois de a function ads-monitoramento-sync estar publicada e
-- testada (dry_run). Roda todo dia às 06:20 de Brasília (09:20 UTC), antes do expediente, e relê
-- os últimos 3 dias (a Meta ainda ajusta números de dias recentes). Só leitura na Meta.
-- Rollback: select cron.unschedule('ads-monitoramento-sync-diario');
select cron.unschedule('ads-monitoramento-sync-diario')
where exists (select 1 from cron.job where jobname = 'ads-monitoramento-sync-diario');

select cron.schedule(
  'ads-monitoramento-sync-diario',
  '20 9 * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/ads-monitoramento-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{"dias": 3}'::jsonb,
      timeout_milliseconds := 120000
    );
  $cron$
);
