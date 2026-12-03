-- Fase A do plano docs/plano-limpeza-e-monitoramento.md (autorizada pela Adriana em 02/12/2026).
--
-- 1. limpeza-historico-cron (todo dia 05:00 UTC = 02:00 Brasília): apaga do histórico dos crons
--    (cron.job_run_details) o que tem mais de 14 dias. O pg_cron não limpa isso sozinho
--    (https://supabase.com/docs/guides/cron/quickstart); em 02/12 eram 37 MB / 67 mil linhas desde 24/06.
-- 2. faxina-semanal-banco (domingo 05:30 UTC): VACUUM leve (sem trava longa) nas duas tabelas que mais
--    recebem e perdem linhas: net._http_response (79 MB para 492 linhas em 02/12) e cron.job_run_details.
-- 3. Limpeza inicial: apaga agora o histórico com mais de 14 dias (~51 mil linhas, nenhuma com falha —
--    conferido em 02/12 antes de apagar). O VACUUM depois dela roda fora desta migration (não roda em transação).
--
-- Rollback: select cron.unschedule('limpeza-historico-cron'); select cron.unschedule('faxina-semanal-banco');
-- As linhas apagadas do histórico não voltam (só pelo backup diário da Supabase).

select cron.unschedule('limpeza-historico-cron')
where exists (select 1 from cron.job where jobname = 'limpeza-historico-cron');

select cron.unschedule('faxina-semanal-banco')
where exists (select 1 from cron.job where jobname = 'faxina-semanal-banco');

select cron.schedule(
  'limpeza-historico-cron',
  '0 5 * * *',
  $cron$ delete from cron.job_run_details where start_time < now() - interval '14 days' $cron$
);

-- Um comando só (VACUUM não pode rodar junto com outro comando na mesma execução).
select cron.schedule(
  'faxina-semanal-banco',
  '30 5 * * 0',
  $cron$ vacuum (analyze) net._http_response, cron.job_run_details $cron$
);

delete from cron.job_run_details where start_time < now() - interval '14 days';
