-- 16/12/2026 (Dryka, "autorizo toda a lista única e a sua sugestão"): o botão "Agendar
-- Follow-up" da conversa passa a AVISAR o vendedor na hora combinada. Antes a data era gravada
-- em `followups` e nada lia essa tabela (0 registros, nenhum robô).
--
-- Como funciona: a cada 5 minutos, `avisar_followups_vencidos()` pega os retornos que já
-- chegaram na hora, não foram concluídos nem avisados (só dos últimos 3 dias, para nunca
-- disparar uma enxurrada de avisos antigos), e para cada um:
--   1. grava um aviso no sino do painel (`notificacoes`) para o responsável;
--   2. chama a Edge Function push-avisos ({ followup_id }) para o aviso no celular/computador;
--   3. marca `avisado_em`, para não repetir.
-- LGPD: o aviso leva só o código curto do lead (8 primeiros caracteres do id), nunca nome,
-- telefone ou veículo.
--
-- `data_agendada` é `timestamp` sem fuso e o painel grava em UTC (toISOString), por isso a
-- comparação é com `now() at time zone 'utc'`.

alter table public.followups add column if not exists avisado_em timestamptz;

create or replace function public.avisar_followups_vencidos()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  f record;
  n integer := 0;
begin
  for f in
    select fu.id, fu.lead_id, fu.responsavel_id
      from public.followups fu
     where coalesce(fu.concluido, false) = false
       and fu.avisado_em is null
       and fu.data_agendada <= (now() at time zone 'utc')
       and fu.data_agendada > (now() at time zone 'utc') - interval '3 days'
     order by fu.data_agendada
     limit 50
     for update skip locked
  loop
    update public.followups set avisado_em = now() where id = f.id;

    insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, lida)
    values (
      f.responsavel_id,
      'followup',
      'Retorno agendado para agora',
      'Você combinou um retorno com o lead #' || left(f.lead_id::text, 8)
        || '. Abra Conversas e busque por esse código.',
      false
    );

    begin
      perform net.http_post(
        url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/push-avisos',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-internal-secret', coalesce(public.get_internal_service_secret(), '')
        ),
        body := jsonb_build_object('followup_id', f.id),
        timeout_milliseconds := 30000
      );
    exception when others then
      raise warning 'avisar_followups_vencidos (push): %', sqlerrm;
    end;

    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.avisar_followups_vencidos() from public, anon, authenticated;

-- Só cria a rotina se ainda não existir (regra do projeto: conferir antes de criar cron).
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'followups-aviso-cron-job') then
    perform cron.schedule(
      'followups-aviso-cron-job',
      '*/5 * * * *',
      'select public.avisar_followups_vencidos()'
    );
  end if;
end;
$$;

-- Para desfazer:
--   select cron.unschedule('followups-aviso-cron-job');
--   drop function if exists public.avisar_followups_vencidos();
--   alter table public.followups drop column if exists avisado_em;
