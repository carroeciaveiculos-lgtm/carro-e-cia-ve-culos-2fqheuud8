-- 03/12/2026 (autorizado pela Adriana, Fase B item 2 de docs/plano-limpeza-e-monitoramento.md):
-- "vigia de dentro". Função SÓ DE LEITURA que diz se há algo errado no banco agora. Quem chama é a
-- Edge Function `saude-sistema` (cron a cada 15 min, migration separada), que manda o e-mail.
-- Fica em SQL porque a Edge Function não lê os esquemas internos `cron` e `net` pela API.
--
-- Limites (combinados em 03/12/2026; medido antes: 0 falhas de cron em 7 dias fora da pane de 02/12,
-- fila do pg_net 0, banco 88 MB):
--   - cron que falhou ou levou > 30 s nos últimos 15 min (fora o próprio vigia);
--   - cron parado em "running" há mais de 2 min;
--   - fila do pg_net com mais de 100 chamadas;
--   - banco com mais de 300 MB.
--
-- Rollback: drop function if exists public.saude_sistema_verificar();

create or replace function public.saude_sistema_verificar()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_problemas jsonb := '[]'::jsonb;
  v_fila bigint;
  v_tamanho bigint;
  v_limite_fila constant int := 100;
  v_limite_tamanho constant bigint := 300 * 1024 * 1024;
  r record;
begin
  -- Crons com falha, lentos ou presos nos últimos 15 minutos, agrupados por job.
  for r in
    select j.jobname,
           count(*) filter (where d.status = 'failed') as falhas,
           count(*) filter (where d.end_time - d.start_time > interval '30 seconds') as lentos,
           count(*) filter (where d.status = 'running' and d.start_time < now() - interval '2 minutes') as presos,
           left(max(d.return_message) filter (where d.status = 'failed'), 200) as mensagem
      from cron.job_run_details d
      join cron.job j on j.jobid = d.jobid
     where d.start_time > now() - interval '15 minutes'
       and j.jobname <> 'saude-sistema-cron-job'
     group by j.jobname
  loop
    if r.falhas > 0 or r.lentos > 0 or r.presos > 0 then
      v_problemas := v_problemas || jsonb_build_object(
        'chave', 'cron:' || r.jobname,
        'titulo', 'Rotina automática com problema: ' || r.jobname,
        'detalhe', format('Nos últimos 15 min: %s falha(s), %s demorada(s) (> 30 s), %s travada(s).%s',
                          r.falhas, r.lentos, r.presos,
                          coalesce(' Mensagem: ' || r.mensagem, ''))
      );
    end if;
  end loop;

  select count(*) into v_fila from net.http_request_queue;
  if v_fila > v_limite_fila then
    v_problemas := v_problemas || jsonb_build_object(
      'chave', 'fila_pgnet',
      'titulo', 'Fila de chamadas do banco parada',
      'detalhe', format('%s chamadas esperando na fila do pg_net (limite %s).', v_fila, v_limite_fila)
    );
  end if;

  v_tamanho := pg_database_size(current_database());
  if v_tamanho > v_limite_tamanho then
    v_problemas := v_problemas || jsonb_build_object(
      'chave', 'tamanho_banco',
      'titulo', 'Banco de dados crescendo além do esperado',
      'detalhe', format('Banco com %s (limite %s).', pg_size_pretty(v_tamanho), pg_size_pretty(v_limite_tamanho))
    );
  end if;

  return jsonb_build_object(
    'verificado_em', now(),
    'problemas', v_problemas,
    'medidas', jsonb_build_object(
      'fila_pgnet', v_fila,
      'tamanho_banco', pg_size_pretty(v_tamanho)
    )
  );
end;
$$;

revoke all on function public.saude_sistema_verificar() from public, anon, authenticated;
grant execute on function public.saude_sistema_verificar() to service_role;
