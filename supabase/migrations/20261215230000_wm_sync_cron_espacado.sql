-- 15/12/2026 (autorizado pela Dryka: "autorizo 1, 2 e 3").
--
-- Achado (function_edge_logs e net._http_response de 15/12): o robô da Webmotors rodou ~101 das
-- 144 vezes esperadas por dia. Ele dispara no minuto :x0 junto com ml-sync, napista-sync e
-- clara-retomada, e o pedido usava o tempo-limite padrão do pg_net (5 s); a função leva em média
-- 6 s (máx. 11,8 s). Nenhum lead se perdeu, mas rodadas de estoque deixavam de acontecer.
--
-- O que muda: só o horário (minuto 3, 13, 23... em vez de 0, 10, 20...) e o tempo-limite
-- (60 s). O endereço e os cabeçalhos continuam os mesmos.
--
-- Desfazer: select cron.alter_job(job_id := <jobid>, schedule := '*/10 * * * *', command := <comando antigo>);
do $$
declare
  j record;
begin
  select jobid, command into j from cron.job where jobname = 'wm-sync-cron-job';
  if j.jobid is null then
    raise notice 'wm-sync-cron-job não existe; nada a fazer';
    return;
  end if;
  perform cron.alter_job(
    job_id := j.jobid,
    schedule := '3-59/10 * * * *',
    command := case
      when j.command like '%timeout_milliseconds%' then j.command
      else regexp_replace(j.command, 'body := ''\{\}''::jsonb', 'body := ''{}''::jsonb,
    timeout_milliseconds := 60000')
    end
  );
end $$;
