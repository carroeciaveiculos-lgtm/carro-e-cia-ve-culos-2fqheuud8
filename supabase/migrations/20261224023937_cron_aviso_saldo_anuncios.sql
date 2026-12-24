-- 23/12/2026: aviso diário de saldo baixo da conta de anúncios da Meta (etapa 1 da Central de
-- Campanhas). APLICAR SÓ COM O "SIM" DA DRYKA, depois de a function ads-saldo estar publicada e o
-- ensaio (dry_run) conferido. Roda às 08:00 de Brasília (11:00 UTC). Só leitura na Meta; a função
-- só avisa quando faltam menos de 3 dias e no máximo uma vez por dia.
-- Rollback: select cron.unschedule('ads-saldo-aviso-diario');
select cron.unschedule('ads-saldo-aviso-diario')
where exists (select 1 from cron.job where jobname = 'ads-saldo-aviso-diario');

select cron.schedule(
  'ads-saldo-aviso-diario',
  '0 11 * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/ads-saldo',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{"avisar": true}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cron$
);
