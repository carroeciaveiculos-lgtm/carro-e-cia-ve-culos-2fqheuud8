-- 24/12/2026: retira da OLX, a cada 10 minutos, o anúncio de carro vendido, devolvido ou excluído.
-- Regras e travas em supabase/functions/olx-sync/retirada.ts. Nenhum cron fazia isso (conferido em
-- cron.job em 24/12/2026: a olx-conferencia-diaria só avisa).
-- Aplicar SÓ DEPOIS do deploy da olx-sync com a ação retirada_automatica.
-- Rollback: select cron.unschedule('olx-retirada-automatica-cron-job');

select cron.unschedule('olx-retirada-automatica-cron-job')
where exists (select 1 from cron.job where jobname = 'olx-retirada-automatica-cron-job');

select cron.schedule(
  'olx-retirada-automatica-cron-job',
  '7-59/10 * * * *',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/olx-sync',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{"action": "retirada_automatica"}'::jsonb,
      timeout_milliseconds := 120000
    );
  $cron$
);
