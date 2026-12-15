-- 15/12/2026 - Conferência diária da OLX (autorizada pela Dryka, item 3).
-- Chama olx-sync com action=conferencia_diaria: atualiza o status dos anúncios enviados, conta
-- carros fora do estoque que continuam anunciados na OLX (NÃO remove nada sozinho), grava um
-- resumo no sync_log e o batimento. 1x/dia às 12:00 UTC (09:00 em Brasília).
-- Não existia cron da OLX (conferido em cron.job em 15/12/2026).
-- Aplicar SÓ DEPOIS de 20261215213000 e do deploy da olx-sync com a ação nova.
-- Rollback: select cron.unschedule('olx-conferencia-diaria-cron-job');

select cron.unschedule('olx-conferencia-diaria-cron-job')
where exists (select 1 from cron.job where jobname = 'olx-conferencia-diaria-cron-job');

select cron.schedule(
  'olx-conferencia-diaria-cron-job',
  '0 12 * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/olx-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{"action": "conferencia_diaria"}'::jsonb,
      timeout_milliseconds := 120000
    );
  $cron$
);
