-- 21/12/2026 (pedido da Dryka): lembrete ao cliente às 7h (Brasília) do dia da visita.
-- O robô rodava no minuto 15; passa para a hora cheia, para sair às 7h em ponto. A regra de quem
-- recebe em cada rodada fica em supabase/functions/lembrete-agendamento-cron/regras.ts.
-- Aplicar só DEPOIS da função nova estar publicada.
-- Rollback: o mesmo comando com '15 * * * *'.
SELECT cron.alter_job(
  job_id := (SELECT jobid FROM cron.job WHERE jobname = 'lembrete-agendamento-cron-job'),
  schedule := '0 * * * *'
);
