-- 24/12/2026: conferência diária dos anúncios do Mercado Livre às 07:30 de Brasília (10:30 UTC).
-- Só leitura no Mercado Livre. Aplicada em 24/12/2026, depois do ensaio (dry_run) conferido.
-- Rollback: select cron.unschedule('ml-conferir-anuncios-diario');
select cron.unschedule('ml-conferir-anuncios-diario')
where exists (select 1 from cron.job where jobname = 'ml-conferir-anuncios-diario');

select cron.schedule(
  'ml-conferir-anuncios-diario',
  '30 10 * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/ml-conferir-anuncios',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);
