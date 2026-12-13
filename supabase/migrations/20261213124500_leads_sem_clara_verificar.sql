-- 13/12/2026 (autorizado pela Adriana: "autorizo 4"): varredura de lead sem atendimento da Clara.
-- Regra de negócio dela (13/12/2026): a Clara é a SDR 24 h e NENHUM lead pode ficar sem o
-- atendimento dela. Esta função SÓ LÊ e diz quais leads estão sem atendimento agora. Quem chama é a
-- Edge Function `vigia-leads-clara` (cron a cada 30 min, migration separada), que manda o e-mail.
--
-- O que conta como "sem atendimento" (leads criados nos últimos 7 dias e há mais de 30 min, fora a
-- carga do Skalo e os leads já fechados/perdidos):
--   sem_contato            lead com telefone e nenhuma mensagem nossa (Clara ou atendente);
--   contato_nao_chegou     houve tentativa, mas nenhuma mensagem foi aceita pela Meta
--                          (todas "falhou", ou gravadas sem confirmação de envio);
--   sem_telefone_sem_nota  lead sem telefone, sem a nota "Sugestão da Clara" e sem mensagem nossa;
--   cliente_sem_resposta   (qualquer lead) a última mensagem é do cliente, chegou há mais de 30 min
--                          e ninguém respondeu depois.
-- "Mensagem nossa que chegou" = sender 'bot' ou 'human' com status_envio enviado/entregue/lido
-- (a Clara grava a linha ANTES de enviar; sem status = a Meta não confirmou).
--
-- Devolve só o código curto do lead (8 primeiros caracteres do id), a categoria, a origem e os
-- horários: nada de nome, telefone, e-mail ou texto de conversa (LGPD art. 6º, III).
--
-- `leads.created_at` é `timestamp` SEM fuso, gravado em UTC: por isso o `at time zone 'UTC'`.
-- Rollback: drop function if exists public.leads_sem_clara_verificar(interval, interval);

create or replace function public.leads_sem_clara_verificar(
  p_espera interval default interval '30 minutes',
  p_janela interval default interval '7 days'
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with base as (
    select l.id,
           coalesce(nullif(l.origem, ''), nullif(l.source, ''), 'sem origem') as origem,
           (l.created_at at time zone 'UTC') as chegou_em,
           nullif(regexp_replace(coalesce(l.telefone, ''), '\D', '', 'g'), '') is not null as tem_telefone,
           coalesce(l.status, '') as status
      from public.leads l
     where coalesce(l.source, '') <> 'skalo_import'
  ),
  msgs as (
    select h.lead_id,
           count(*) filter (where h.sender in ('bot', 'human')) as saidas,
           count(*) filter (where h.sender in ('bot', 'human')
                              and h.status_envio in ('enviado', 'entregue', 'lido')) as saidas_ok,
           count(*) filter (where h.sender = 'internal_note'
                              and h.message_text like '💡 Sugestão da Clara (lead sem telefone)%') as notas,
           max(h.created_at) filter (where h.sender = 'client') as ultima_do_cliente,
           max(h.created_at) filter (where h.sender in ('bot', 'human')) as ultima_nossa
      from public.conversation_history h
     where h.lead_id in (select id from base)
     group by h.lead_id
  ),
  novos as (
    -- Leads novos sem atendimento (categorias 1 a 3).
    select b.id, b.origem, b.chegou_em,
           case
             when b.tem_telefone and coalesce(m.saidas, 0) = 0 then 'sem_contato'
             when b.tem_telefone and coalesce(m.saidas_ok, 0) = 0 then 'contato_nao_chegou'
             when not b.tem_telefone and coalesce(m.saidas_ok, 0) = 0 and coalesce(m.notas, 0) = 0
               then 'sem_telefone_sem_nota'
           end as categoria,
           b.chegou_em as desde
      from base b
      left join msgs m on m.lead_id = b.id
     where b.chegou_em < now() - p_espera
       and b.chegou_em > now() - p_janela
       and b.status not in ('fechado', 'perdido')
  ),
  sem_resposta as (
    -- Cliente escreveu e ficou sem resposta (categoria 4), em qualquer lead fora do Skalo.
    select b.id, b.origem, b.chegou_em, 'cliente_sem_resposta'::text as categoria,
           m.ultima_do_cliente as desde
      from base b
      join msgs m on m.lead_id = b.id
     where m.ultima_do_cliente < now() - p_espera
       and m.ultima_do_cliente > now() - p_janela
       and (m.ultima_nossa is null or m.ultima_nossa < m.ultima_do_cliente)
  ),
  todos as (
    select * from novos where categoria is not null
    union all
    -- Um lead novo que já aparece acima não se repete como "cliente sem resposta".
    select * from sem_resposta s where not exists (
      select 1 from novos n where n.id = s.id and n.categoria is not null)
  )
  select jsonb_build_object(
    'verificado_em', now(),
    'espera_minutos', extract(epoch from p_espera)::int / 60,
    'janela_dias', extract(epoch from p_janela)::int / 86400,
    'total', (select count(*) from todos),
    'por_categoria', coalesce((select jsonb_object_agg(categoria, n)
                                 from (select categoria, count(*) as n from todos group by categoria) c),
                              '{}'::jsonb),
    'leads', coalesce((select jsonb_agg(jsonb_build_object(
                         'lead_id', t.id,
                         'codigo', left(t.id::text, 8),
                         'categoria', t.categoria,
                         'origem', t.origem,
                         'chegou_em', t.chegou_em,
                         'desde', t.desde,
                         'minutos_sem_atendimento', floor(extract(epoch from now() - t.desde) / 60)::int
                       ) order by t.desde)
                         from todos t),
                      '[]'::jsonb)
  );
$$;

revoke all on function public.leads_sem_clara_verificar(interval, interval) from public, anon, authenticated;
grant execute on function public.leads_sem_clara_verificar(interval, interval) to service_role;
