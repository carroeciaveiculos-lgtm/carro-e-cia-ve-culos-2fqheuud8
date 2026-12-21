-- 21/12/2026 (Etapa 5 do funil, pedido da Dryka): números do funil num período. Só TOTAIS: nenhuma
-- linha, nome, telefone ou id de lead sai daqui. SECURITY DEFINER porque o operador só enxerga os
-- leads dele e o total sairia errado; valor de venda só para a gestão.

create or replace function public.canal_do_lead(p_origem text, p_ctwa text, p_gclid text, p_anuncio text, p_campanha text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p_origem = 'google_ads' or nullif(p_gclid, '') is not null
      -- Só o Google grava campanha_id direto no lead.
      or nullif(p_campanha, '') is not null then 'google'
    when p_origem in ('facebook_ads', 'instagram_ads') or nullif(p_ctwa, '') is not null
      or nullif(p_anuncio, '') is not null then 'meta'
    when p_origem in ('napista', 'webmotors', 'olx', 'mercadolivre', 'icarros') then p_origem
    when p_origem = 'whatsapp_organico' then 'whatsapp_direto'
    when p_origem ilike 'site%' then 'site'
    when nullif(btrim(p_origem), '') is null then 'sem_origem'
    else 'outros'
  end
$$;

create or replace function public.relatorio_funil(p_inicio date, p_fim date)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_gestao boolean := public.usuario_tem_nivel(array['admin_master', 'gerente'])
    or coalesce(auth.jwt() ->> 'role', '') = 'service_role';
  v_resultado jsonb;
begin
  if not v_gestao and not public.eh_funcionario_ativo() then
    raise exception 'Sem permissão para ver o relatório.' using errcode = 'P0001';
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período inválido.' using errcode = 'P0001';
  end if;

  with base as (
    select l.id, l.intencao, l.qualificado_em, l.veiculo_interesse_id, l.veiculo_interesse,
      public.canal_do_lead(l.origem, l.ctwa_clid, l.gclid, l.anuncio_id, l.campanha_id) as canal,
      -- Antes de 21/12/2026 o id do anúncio da Meta ficava em utm_campaign.
      coalesce(l.anuncio_id, case when l.utm_campaign ~ '^[0-9]{10,}$' then l.utm_campaign end) as anuncio,
      l.campanha_id,
      -- created_at é gravado em UTC, sem fuso.
      (l.created_at at time zone 'UTC' at time zone 'America/Sao_Paulo')::date as dia,
      (coalesce(l.source, '') not in ('skalo_import', 'importacao_planilha')
        and coalesce(l.motivo_perda, '') <> 'duplicado'
        and coalesce(l.origem, '') <> 'clara') as conta
    from public.leads l
  ),
  leads as (
    select b.*, coalesce(b.campanha_id, c.campanha_id) as campanha,
      coalesce(m.campanha_nome, g.campanha_nome, c.campanha_nome) as campanha_nome
    from base b
    left join public.ads_criativos c on c.plataforma = 'meta' and c.anuncio_id = b.anuncio
    left join lateral (select campanha_nome from public.anuncio_mensagens a
      where a.campanha_id = b.campanha_id limit 1) m on true
    left join lateral (select campanha_nome from public.ads_criativos a
      where a.campanha_id = b.campanha_id and a.campanha_nome is not null limit 1) g on true
  ),
  novos as (select * from leads where conta and dia between p_inicio and p_fim),
  qualificados as (
    select * from leads
    where conta and (qualificado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
  ),
  visitas as (
    select a.id, l.canal from public.agendamentos_visita a left join leads l on l.id = a.lead_id
    where a.status in ('realizado', 'compareceu')
      and (a.data_hora at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
  ),
  vendidas as (
    select v.id, v.lead_id, v.valor_negociado, l.canal, l.campanha, l.campanha_nome
    from public.vendas v left join leads l on l.id = v.lead_id
    where v.cancelada_em is null and v.data_venda between p_inicio and p_fim
  ),
  canais as (select canal from novos union select canal from qualificados
    union select coalesce(canal, 'sem_lead') from visitas union select coalesce(canal, 'sem_lead') from vendidas),
  campanhas as (
    select canal, campanha, max(campanha_nome) as nome, sum(l) as leads, sum(q) as qualificados, sum(v) as vendas
    from (
      select canal, campanha, campanha_nome, 1 as l, 0 as q, 0 as v from novos where canal in ('meta', 'google')
      union all select canal, campanha, campanha_nome, 0, 1, 0 from qualificados where canal in ('meta', 'google')
      union all select canal, campanha, campanha_nome, 0, 0, 1 from vendidas where canal in ('meta', 'google')
    ) x group by canal, campanha
  ),
  investimento as (
    select p.plataforma, sum(d.gasto) as gasto, sum(d.conversas) as conversas, sum(d.cliques) as cliques,
      count(distinct d.data) as dias_com_numero,
      -- Dia da última coleta: diz se os números já cobrem o período inteiro.
      (select max(x.atualizado_em) from public.ads_desempenho_diario x where x.plataforma = p.plataforma) as coletado_em
    from (values ('meta'), ('google')) p(plataforma)
    left join public.ads_desempenho_diario d on d.plataforma = p.plataforma and d.data between p_inicio and p_fim
    group by p.plataforma
  )
  select jsonb_build_object(
    'inicio', p_inicio, 'fim', p_fim, 've_valores', v_gestao,
    'investimento', (select jsonb_agg(to_jsonb(i) order by i.plataforma desc) from investimento i),
    'canais', coalesce((select jsonb_agg(jsonb_build_object(
        'canal', c.canal,
        'leads', (select count(*) from novos n where n.canal = c.canal),
        'qualificados', (select count(*) from qualificados q where q.canal = c.canal),
        'visitas', (select count(*) from visitas v where coalesce(v.canal, 'sem_lead') = c.canal),
        'vendas', (select count(*) from vendidas v where coalesce(v.canal, 'sem_lead') = c.canal),
        'valor', case when v_gestao then
          (select coalesce(sum(valor_negociado), 0) from vendidas v where coalesce(v.canal, 'sem_lead') = c.canal) end
      )) from canais c), '[]'::jsonb),
    'campanhas', coalesce((select jsonb_agg(to_jsonb(k)) from campanhas k), '[]'::jsonb),
    'intencoes', coalesce((select jsonb_object_agg(coalesce(intencao, 'nao_informada'), n)
      from (select intencao, count(*) n from novos group by 1) x), '{}'::jsonb),
    'com_carro', (select count(*) from novos where veiculo_interesse_id is not null
      or length(btrim(veiculo_interesse)) between 2 and 80),
    'vendas_sem_valor', (select count(*) from vendidas where valor_negociado is null),
    'vendidos_sem_registro', (select count(*) from public.veiculos ve
      where ve.status = 'vendido' and (ve.data_venda at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
        and not exists (select 1 from public.vendas v where v.veiculo_id = ve.id and v.cancelada_em is null)),
    'qualificados_desde', (select (min(qualificado_em) at time zone 'America/Sao_Paulo')::date from public.leads),
    'eventos', case when v_gestao then coalesce((select jsonb_agg(to_jsonb(e)) from (
        select plataforma, evento, status, count(*) as total from public.eventos_anuncio
        where (criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
        group by 1, 2, 3 order by 1, 2, 3) e), '[]'::jsonb) end
  ) into v_resultado;
  return v_resultado;
end;
$$;
revoke all on function public.relatorio_funil(date, date) from public, anon;
grant execute on function public.relatorio_funil(date, date) to authenticated, service_role;

-- ROLLBACK
--   drop function public.relatorio_funil(date, date); drop function public.canal_do_lead(text, text, text, text, text);
