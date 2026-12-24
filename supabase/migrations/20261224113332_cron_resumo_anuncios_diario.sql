-- 24/12/2026 (Dryka: "Autorizo. Mande pra ele e para mim como combinado antes"): resumo diário
-- dos anúncios às 8h de Brasília (11h UTC), no WhatsApp, para a Dryka e o Fernando.
-- A coleta dos números roda antes, às 6h20 (ads-monitoramento-sync-diario).
do $$
begin
  if exists (select 1 from cron.job where jobname = 'ads-resumo-diario-8h') then
    perform cron.unschedule('ads-resumo-diario-8h');
  end if;
end $$;

select cron.schedule(
  'ads-resumo-diario-8h',
  '0 11 * * *',
  $cmd$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/ads-resumo-diario',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cmd$
);
