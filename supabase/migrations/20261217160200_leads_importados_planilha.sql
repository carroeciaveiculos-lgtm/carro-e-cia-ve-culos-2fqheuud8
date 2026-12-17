-- 17/12/2026 (thread "Ativar funções do menu como no Skalo", pedido da Adriana): botão "Importar"
-- da tela Leads. Lead importado de planilha grava source = 'importacao_planilha' e ai_enabled = false.
-- Ele NÃO é lead que chegou agora, então, como a carga do Skalo (source = 'skalo_import'):
--   - não dispara o aviso de lead novo no WhatsApp da equipe, nem o push de lead novo
--     (uma planilha de 500 linhas viraria 500 avisos);
--   - não manda evento de venda para a Meta (CAPI) quando a linha já vem como "Vendas";
--   - não entra no vigia como "lead novo sem contato da Clara".
-- Continua entrando no vigia como "cliente escreveu e ficou sem resposta".
-- Nada aqui envia mensagem nem apaga dado.

drop trigger if exists trg_aviso_lead_novo on public.leads;
create trigger trg_aviso_lead_novo
  after insert on public.leads
  for each row
  when (coalesce(new.source, '') not in ('skalo_import', 'importacao_planilha'))
  execute function public.notificar_aviso_lead_novo();

drop trigger if exists trigger_notify_lead_fechado_insert on public.leads;
create trigger trigger_notify_lead_fechado_insert
  after insert on public.leads
  for each row
  when (coalesce(new.source, '') not in ('skalo_import', 'importacao_planilha'))
  execute function public.notify_lead_fechado_capi();

drop trigger if exists trg_push_lead_novo on public.leads;
create trigger trg_push_lead_novo
  after insert on public.leads
  for each row
  when (coalesce(new.source, '') <> 'importacao_planilha')
  execute function public.notificar_push_lead_novo();

CREATE OR REPLACE FUNCTION public.leads_sem_clara_verificar(p_espera interval DEFAULT '00:30:00'::interval, p_janela interval DEFAULT '7 days'::interval)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with base as (
    select l.id,
           coalesce(nullif(l.origem, ''), nullif(l.source, ''), 'sem origem') as origem,
           (l.created_at at time zone 'UTC') as chegou_em,
           nullif(regexp_replace(coalesce(l.telefone, ''), '\D', '', 'g'), '') is not null as tem_telefone,
           coalesce(l.status, '') as status,
           coalesce(l.source, '') = 'importacao_planilha' as importado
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
    -- Leads novos sem atendimento (categorias 1 a 3). Importado de planilha não é lead novo.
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
       and not b.importado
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
$function$;
