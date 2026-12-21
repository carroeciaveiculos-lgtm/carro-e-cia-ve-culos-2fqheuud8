-- 21/12/2026 (Etapa 3 do funil, pedido da Dryka): cada lead novo guarda o anúncio, a campanha e o
-- carro de interesse. Nenhum lead antigo é alterado aqui.
--
-- `veiculo_interesse_id` é o carro que o cliente PROCUROU; `veiculo_id` continua sendo, no lead
-- fechado, o carro que ele COMPROU.
alter table public.leads
  add column if not exists anuncio_id text,
  add column if not exists campanha_id text,
  add column if not exists veiculo_interesse_id uuid references public.veiculos(id) on delete set null;
create index if not exists leads_veiculo_interesse_id_idx on public.leads (veiculo_interesse_id);
comment on column public.leads.anuncio_id is 'Id do PRIMEIRO anúncio que trouxe o lead (Meta: referral.source_id). Os cliques seguintes ficam em lead_eventos, tipo anuncio.';
comment on column public.leads.campanha_id is 'Id da campanha quando a plataforma informa direto (Google). Na Meta a campanha vem de ads_criativos pelo anuncio_id.';
comment on column public.leads.veiculo_interesse_id is 'Carro do estoque que o cliente procurou. Preenchido sozinho só quando um único carro combina com o texto; senão, a equipe escolhe na ficha.';

-- Frase que o anúncio do Google deixa pronta no WhatsApp. O Google não manda o id do clique nessas
-- conversas; a frase exata é o único sinal. Por isso a origem aqui é "provável", não certeza.
create table if not exists public.anuncio_mensagens (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null check (plataforma in ('meta', 'google')),
  campanha_id text not null,
  campanha_nome text not null,
  mensagem text not null unique,
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);
comment on table public.anuncio_mensagens is 'Mensagem inicial de cada anúncio com botão de WhatsApp. Sem dado de cliente. Mudou a frase no Google Ads? Atualize aqui.';
alter table public.anuncio_mensagens enable row level security;
revoke all on public.anuncio_mensagens from public, anon, authenticated;
grant select on public.anuncio_mensagens to authenticated;
grant all on public.anuncio_mensagens to service_role;
create policy anuncio_mensagens_leitura_equipe on public.anuncio_mensagens
  for select to authenticated using ((select public.eh_funcionario_ativo()));

-- Lidas na conta do Google Ads em 21/12/2026.
insert into public.anuncio_mensagens (plataforma, campanha_id, campanha_nome, mensagem) values
  ('google', '24600032309', 'GOOGLE | Pesquisa | Estoque por segmento | Uberaba 80km', 'Olá! Vi o anúncio e quero saber mais sobre os carros.'),
  ('google', '24644372114', 'CEC - [LEADS] - [ESTOQUE]', 'Olá! Gostaria de informações sobre os veículos do estoque da Carro e Cia.'),
  ('google', '24345428865', 'Leads-Google-Ads-Consignação', 'Olá! Vi seu anúncio no Google e gostaria de obter mais informações.')
on conflict (mensagem) do nothing;

-- Só letras e números, minúsculos, sem acento, com um espaço em cada ponta.
create or replace function public.texto_de_busca(p text)
returns text language sql stable set search_path = ''
as $$ select ' ' || btrim(regexp_replace(lower(public.unaccent(coalesce(p, ''))), '[^a-z0-9]+', ' ', 'g')) || ' ' $$;

-- Devolve o carro só quando exatamente UM do estoque combina com o texto (modelo como palavra
-- inteira e, se o texto traz ano, o ano também). Dois Hilux e nenhum ano = null.
create or replace function public.veiculo_do_texto(p_texto text)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  with t as (select public.texto_de_busca(p_texto) as texto),
  anos as (
    select array(select (m)[1]::int from t, regexp_matches(t.texto, '\m((?:19|20)[0-9]{2})\M', 'g') m) as lista
  ),
  achados as (
    select v.id
    from public.veiculos v, t, anos
    where v.status = 'disponivel'
      and length(btrim(public.texto_de_busca(v.modelo))) >= 2
      and position(public.texto_de_busca(v.modelo) in t.texto) > 0
      and (cardinality(anos.lista) = 0
           or v.ano_modelo::int = any(anos.lista) or v.ano_fabricacao::int = any(anos.lista))
  )
  select case when count(*) = 1 then (array_agg(id))[1] end from achados
$$;
revoke all on function public.veiculo_do_texto(text) from public, anon, authenticated;
grant execute on function public.veiculo_do_texto(text) to service_role;

create or replace function public.leads_veiculo_de_interesse()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Quem quer vender ou consignar não procura carro do estoque.
  if new.intencao in ('venda', 'consignacao') then return new; end if;
  if tg_op = 'INSERT' then
    if new.veiculo_interesse_id is null then
      new.veiculo_interesse_id := case
        -- Portal que já informa o carro do anúncio.
        when new.veiculo_id is not null and new.status is distinct from 'fechado' then new.veiculo_id
        else public.veiculo_do_texto(new.veiculo_interesse)
      end;
    end if;
  elsif new.veiculo_id is distinct from old.veiculo_id and new.veiculo_id is not null
        and new.status is distinct from 'fechado' then
    -- A equipe escolheu o carro na ficha ("Vincular"), antes da venda.
    new.veiculo_interesse_id := new.veiculo_id;
  elsif new.veiculo_interesse is distinct from old.veiculo_interesse
        and new.veiculo_id is null
        and new.veiculo_interesse_id is not distinct from old.veiculo_interesse_id then
    -- O cliente mudou de carro: o vínculo antigo deixa de valer.
    new.veiculo_interesse_id := public.veiculo_do_texto(new.veiculo_interesse);
  end if;
  return new;
exception when others then
  -- Nunca impedir a entrada de um lead por causa desta conveniência.
  raise warning 'leads_veiculo_de_interesse: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.leads_veiculo_de_interesse() from public, anon, authenticated;

-- Nome depois de trg_leads_intencao_pelo_tipo de propósito: os gatilhos rodam em ordem alfabética.
drop trigger if exists trg_leads_veiculo_de_interesse on public.leads;
create trigger trg_leads_veiculo_de_interesse
  before insert or update of veiculo_interesse, veiculo_id on public.leads
  for each row execute function public.leads_veiculo_de_interesse();

-- ROLLBACK
--   drop trigger trg_leads_veiculo_de_interesse on public.leads;
--   drop function public.leads_veiculo_de_interesse(), public.veiculo_do_texto(text), public.texto_de_busca(text);
--   drop table public.anuncio_mensagens;  (as colunas vazias de leads podem ficar)
-- 21/12/2026 (Etapa 4 do funil, pedido da Dryka): lead qualificado, registro do que foi avisado à
-- Meta e ao Google e a resposta de cada plataforma. TUDO QUE É ENVIO NOVO NASCE DESLIGADO.
-- Já existiam e continuam iguais: LeadSubmitted (lead novo de anúncio) e Purchase (lead fechado).

create table if not exists public.eventos_anuncio_config (
  id boolean primary key default true check (id),
  meta_qualificado boolean not null default false,
  -- Mandar à Meta o valor negociado junto do aviso de compra (hoje vai sem valor).
  meta_valor_venda boolean not null default false,
  -- Com código, a Meta trata o evento como TESTE (tela "Testar eventos").
  meta_codigo_teste text,
  google_ativo boolean not null default false,
  -- true = o Google só confere o formato, sem gravar conversão.
  google_so_validar boolean not null default true,
  google_acao_qualificado text,
  google_acao_venda text,
  atualizado_em timestamptz not null default now()
);
insert into public.eventos_anuncio_config (id) values (true) on conflict do nothing;
alter table public.eventos_anuncio_config enable row level security;
revoke all on public.eventos_anuncio_config from public, anon, authenticated;
grant select on public.eventos_anuncio_config to authenticated;
grant all on public.eventos_anuncio_config to service_role;
create policy eventos_config_leitura_gestao on public.eventos_anuncio_config
  for select to authenticated using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));

create table if not exists public.eventos_anuncio (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  plataforma text not null check (plataforma in ('meta', 'google')),
  evento text not null check (evento in ('lead', 'qualificado', 'venda')),
  status text not null check (status in ('desligado', 'pendente', 'aceito', 'recusado', 'falhou')),
  valor numeric(12, 2),
  ocorrido_em timestamptz not null default now(),
  tentativas integer not null default 0,
  resposta_codigo integer,
  resposta text check (length(resposta) <= 600),
  teste boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (plataforma, evento, lead_id)
);
comment on table public.eventos_anuncio is 'O que foi avisado às plataformas e o que elas responderam. Sem nome, telefone ou id de clique. desligado = não foi enviado e não será depois.';
create index if not exists eventos_anuncio_lead_idx on public.eventos_anuncio (lead_id);
create index if not exists eventos_anuncio_criado_idx on public.eventos_anuncio (criado_em);
alter table public.eventos_anuncio enable row level security;
revoke all on public.eventos_anuncio from public, anon, authenticated;
grant select on public.eventos_anuncio to authenticated;
grant all on public.eventos_anuncio to service_role;
create policy eventos_leitura_gestao on public.eventos_anuncio
  for select to authenticated using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));

-- LEAD QUALIFICADO ----------------------------------------------------------------------------------
-- Regra sugerida no plano: sabemos o que ele quer + qual carro + como paga (ou quanto), ou marcou
-- visita. Marca uma vez e não volta atrás. Leads antigos ficam sem data.
alter table public.leads add column if not exists qualificado_em timestamptz;
comment on column public.leads.qualificado_em is 'Quando o lead cumpriu a regra de qualificado pela primeira vez (conta a partir da publicação).';

create or replace function public.leads_marcar_qualificado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.qualificado_em is null
     and new.intencao is not null
     and coalesce(new.source, '') not in ('skalo_import', 'importacao_planilha')
     and coalesce(new.motivo_perda, '') <> 'duplicado'
     and coalesce(new.status, '') <> 'perdido'
     -- Lead antigo mexido pela conciliação de vendas não vira qualificado de hoje.
     and coalesce(current_setting('app.venda_retroativa', true), '') <> 'sim'
     and (
       new.veiculo_interesse_id is not null
       or nullif(btrim(new.carro_modelo), '') is not null
       -- Texto comprido é a frase do anúncio institucional, não um carro.
       or length(btrim(new.veiculo_interesse)) between 2 and 80
     )
     and (
       nullif(btrim(new.forma_pagamento), '') is not null
       or new.faixa_orcamento is not null
       or new.status in ('agendamento', 'visita', 'fechado')
     )
  then
    new.qualificado_em := now();
  end if;
  return new;
end;
$$;
revoke all on function public.leads_marcar_qualificado() from public, anon, authenticated;
-- "zz": precisa rodar depois dos gatilhos que preenchem a intenção e o carro.
drop trigger if exists trg_zz_leads_marcar_qualificado on public.leads;
create trigger trg_zz_leads_marcar_qualificado
  before insert or update of intencao, veiculo_interesse, veiculo_interesse_id, veiculo_id, carro_modelo,
    forma_pagamento, faixa_orcamento, status
  on public.leads for each row execute function public.leads_marcar_qualificado();

-- FILA ----------------------------------------------------------------------------------------------
-- Só cria linha quando existe clique de anúncio para ligar o evento.
create or replace function public.criar_evento_anuncio(p_lead uuid, p_evento text, p_valor numeric)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_lead record;
  v_cfg public.eventos_anuncio_config;
  v_id uuid;
begin
  select ctwa_clid, gclid into v_lead from public.leads where id = p_lead;
  select * into v_cfg from public.eventos_anuncio_config where id;
  -- A compra da Meta não entra aqui: já é avisada por notify_lead_fechado_capi.
  if p_evento = 'qualificado' and nullif(v_lead.ctwa_clid, '') is not null then
    insert into public.eventos_anuncio (lead_id, plataforma, evento, status)
    values (p_lead, 'meta', p_evento, case when v_cfg.meta_qualificado then 'pendente' else 'desligado' end)
    on conflict do nothing returning id into v_id;
    perform public.enviar_evento_anuncio(v_id) where v_id is not null and v_cfg.meta_qualificado;
  end if;
  v_id := null;
  if nullif(v_lead.gclid, '') is not null then
    insert into public.eventos_anuncio (lead_id, plataforma, evento, status, valor)
    values (p_lead, 'google', p_evento, case when v_cfg.google_ativo then 'pendente' else 'desligado' end, p_valor)
    on conflict do nothing returning id into v_id;
    perform public.enviar_evento_anuncio(v_id) where v_id is not null and v_cfg.google_ativo;
  end if;
exception when others then
  -- Avisar a plataforma nunca pode impedir o atendimento nem a venda.
  raise warning 'criar_evento_anuncio: %', sqlerrm;
end;
$$;

create or replace function public.enviar_evento_anuncio(p_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/enviar-eventos-anuncio',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
    body := jsonb_build_object('evento_id', p_id)
  );
$$;
revoke all on function public.criar_evento_anuncio(uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.enviar_evento_anuncio(uuid) from public, anon, authenticated;

create or replace function public.evento_lead_qualificado()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin perform public.criar_evento_anuncio(new.id, 'qualificado', null); return null; end $$;
revoke all on function public.evento_lead_qualificado() from public, anon, authenticated;
drop trigger if exists trg_evento_lead_qualificado_ins on public.leads;
create trigger trg_evento_lead_qualificado_ins after insert on public.leads
  for each row when (new.qualificado_em is not null) execute function public.evento_lead_qualificado();
-- Sem "of qualificado_em": a coluna é preenchida por gatilho, e "update of" só olha a lista do comando.
drop trigger if exists trg_evento_lead_qualificado_upd on public.leads;
create trigger trg_evento_lead_qualificado_upd after update on public.leads
  for each row when (old.qualificado_em is null and new.qualificado_em is not null)
  execute function public.evento_lead_qualificado();

create or replace function public.evento_venda()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin perform public.criar_evento_anuncio(new.lead_id, 'venda', new.valor_negociado); return null; end $$;
revoke all on function public.evento_venda() from public, anon, authenticated;
drop trigger if exists trg_evento_venda on public.vendas;
create trigger trg_evento_venda after insert on public.vendas
  for each row when (new.lead_id is not null and not new.retroativa) execute function public.evento_venda();

-- ROLLBACK
--   drop trigger trg_evento_venda on public.vendas;
--   drop trigger trg_evento_lead_qualificado_ins on public.leads; drop trigger trg_evento_lead_qualificado_upd on public.leads;
--   drop trigger trg_zz_leads_marcar_qualificado on public.leads;
--   drop function public.evento_venda(), public.evento_lead_qualificado(), public.criar_evento_anuncio(uuid, text, numeric),
--     public.enviar_evento_anuncio(uuid), public.leads_marcar_qualificado();
--   As tabelas podem ficar (são o registro do que foi enviado).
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
-- 21/12/2026: Central de Ajuda do funil (origem do lead, lead qualificado e relatório). Pode rodar
-- de novo sem duplicar.
insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Relatório do funil: do anúncio até a venda',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Relatórios',
  'Relatórios (/admin/relatorios), aba "Funil"',
  $t$Os totais da semana, de segunda a domingo: quanto foi gasto em anúncio, quantas conversas e leads chegaram, quantos ficaram qualificados, quantas visitas e quantas vendas. Não mostra nome nem telefone de ninguém.$t$,
  $t$Saber qual canal e qual campanha trazem venda, e quanto custa cada conversa, cada lead qualificado e cada venda.$t$,
  $t$Toda segunda-feira, olhando a semana que terminou, e antes de mudar o investimento em anúncios.$t$,
  $t$1. Abra Relatórios e clique na aba "Funil". Ela já abre na última semana completa.
2. Use as setas para trocar a semana. Em "Uma semana", escolha "4 semanas somadas" para ver o mês.
3. Leia primeiro o quadro amarelo "Antes de ler os números". Ele diz o que falta: anúncio sem coleta, venda sem lead, carro vendido ainda não conciliado.
4. "Investimento em anúncios" mostra Meta e Google separados. Não some os dois: cada um conta conversa do seu jeito.
5. "De onde vieram" e "Por campanha" mostram leads, qualificados e vendas de cada canal.
6. Clique em "Imprimir" para ver a folha e imprimir ou salvar em PDF.

O que é lead qualificado: sabemos o que ele quer (compra, troca, venda ou consignação) e qual carro, e ele já disse como vai pagar ou quanto pode gastar, ou marcou visita. O sistema marca sozinho, uma vez só. Por isso vale a pena preencher a Ficha de Negociação.

A venda conta na semana em que aconteceu, mesmo que o cliente tenha chegado antes.

Carro de interesse na ficha do lead: quando um único carro do estoque combina com o anúncio, o sistema já mostra qual é. Se não for ele, clique na lupa ao lado de "Veículo de Interesse" e escolha o certo.$t$,
  $t$Usuário ativo no painel. O valor vendido só aparece para administrador e gerente. O gasto de cada plataforma depende da coleta dos números dela; sem coleta, a tela avisa.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Relatório do funil: do anúncio até a venda');
