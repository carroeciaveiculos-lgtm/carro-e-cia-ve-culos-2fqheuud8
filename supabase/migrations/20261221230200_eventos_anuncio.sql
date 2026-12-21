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
