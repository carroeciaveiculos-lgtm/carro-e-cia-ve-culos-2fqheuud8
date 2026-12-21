-- 21/12/2026: atualização semanal da cópia do catálogo de MODELOS da Webmotors (wm_modelos).
-- Pedido e "sim" da Dryka em 21/12 (a RAM Rampage não aparecia porque a cópia era de 04/08/2026).
-- Roda todo domingo das 03:00 às 03:12 de Brasília (06:00-06:12 UTC): uma rodada por minuto,
-- cada uma atualiza 20 marcas (offset = minuto * 20), cobrindo as 255 marcas de wm_marcas.
-- Só LÊ a Webmotors (ObterModelo) e faz upsert por codigo_wm na nossa tabela: não publica,
-- não altera anúncio e não apaga nada. Mesmo processo rodado à mão em 21/12, sem erros.
-- Rollback: select cron.unschedule('wm-catalogo-semanal');
select cron.unschedule('wm-catalogo-semanal')
where exists (select 1 from cron.job where jobname = 'wm-catalogo-semanal');

select cron.schedule(
  'wm-catalogo-semanal',
  '0-12 6 * * 0',
  $cron$
    select net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/wm-sync-catalogo',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
      body := jsonb_build_object(
        'action', 'sync_modelos_batch',
        'offset', (extract(minute from now())::int) * 20,
        'limit', 20
      ),
      timeout_milliseconds := 120000
    );
  $cron$
);
