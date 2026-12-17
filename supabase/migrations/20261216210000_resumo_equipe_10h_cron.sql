-- 16/12/2026 - Dryka escolheu "Mudar para 10h e incluir alertas": o resumo diário da equipe de
-- vendas (cron resumo-leads-pedro, função resumo-leads-cron) sai às 10h de Brasília (13:00 UTC)
-- em vez das 8h. Só muda o horário; o comando do cron continua o mesmo (com x-internal-secret).
-- Desfazer: select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'resumo-leads-pedro'), schedule := '0 11 * * *');
do $$
declare
  v_job bigint;
begin
  select jobid into v_job from cron.job where jobname = 'resumo-leads-pedro';
  if v_job is null then
    raise exception 'cron resumo-leads-pedro não encontrado; nada alterado';
  end if;
  perform cron.alter_job(job_id := v_job, schedule := '0 13 * * *');
end
$$;
