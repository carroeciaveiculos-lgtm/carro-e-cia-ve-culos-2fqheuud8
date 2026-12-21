-- 21/12/2026: envio automático do relatório semanal por e-mail, toda segunda às 8h de Brasília
-- (11:00 UTC). APLICAR SÓ COM O "SIM" DA DRYKA para o envio automático, depois do ensaio da function
-- relatorio-semanal-funil. Rollback: select cron.unschedule('relatorio-semanal-funil-cron-job');
select cron.unschedule('relatorio-semanal-funil-cron-job')
where exists (select 1 from cron.job where jobname = 'relatorio-semanal-funil-cron-job');

select cron.schedule(
  'relatorio-semanal-funil-cron-job',
  '0 11 * * 1',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/relatorio-semanal-funil',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cron$
);
