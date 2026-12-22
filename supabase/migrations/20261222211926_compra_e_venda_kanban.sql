-- 22/12/2026 (pedido da Dryka): Kanban "Compra e Venda", que liga quem quer comprar a quem quer
-- vender. O carro do vendedor fica com ele e NÃO entra em `veiculos` (lá dispara avisos e portais).
--
-- LGPD: a ficha não guarda nome, telefone, placa nem documento. Quem é o cliente vem do lead, com a
-- regra de acesso do lead. Só há busca de par com autorização registrada, que vale 90 dias. Excluir
-- o lead exclui as fichas e o andamento.
--
-- Nada aqui altera linha existente.

-- 1. FICHAS ---------------------------------------------------------------------------------------
create table public.compra_venda_fichas (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  lado text not null check (lado in ('comprar', 'vender')),
  marca text not null check (length(btrim(marca)) between 1 and 60),
  modelo text not null check (length(btrim(modelo)) between 1 and 80),
  versao text check (length(versao) <= 80),
  ano integer check (ano between 1950 and 2100),
  km integer check (km between 0 and 2000000),
  valor numeric(12, 2) check (valor > 0),
  comissao_pct numeric(4, 2) check (comissao_pct between 10 and 15),
  disponibilidade text check (length(disponibilidade) <= 120),
  pendencias text check (length(pendencias) <= 200),
  autorizado boolean not null default false,
  autorizacao_forma text check (autorizacao_forma in ('pessoalmente', 'whatsapp', 'telefone', 'email')),
  autorizado_em timestamptz,
  autorizado_por uuid references public.usuarios(id) on delete set null,
  valida_ate date,
  situacao text not null default 'ativa' check (situacao in ('ativa', 'concluida', 'encerrada')),
  criado_por uuid references public.usuarios(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint ficha_autorizada_diz_como check (not autorizado or autorizacao_forma is not null),
  constraint ficha_de_venda_completa check (
    lado = 'comprar' or (ano is not null and valor is not null and comissao_pct is not null)
  )
);
comment on table public.compra_venda_fichas is 'Quem quer comprar e quem quer vender (carro fica com o dono). Sem dados pessoais: o cliente é o lead.';
comment on column public.compra_venda_fichas.ano is 'Comprar: ano mínimo aceito. Vender: ano modelo do carro.';
comment on column public.compra_venda_fichas.valor is 'Comprar: valor máximo. Vender: quanto o dono quer receber, sem a comissão.';
comment on column public.compra_venda_fichas.comissao_pct is 'Percentual sobre o preço final (10 a 15, definido em 22/12/2026).';

create index compra_venda_fichas_lead_id_idx on public.compra_venda_fichas (lead_id);
create index compra_venda_fichas_ativas_idx on public.compra_venda_fichas (lado) where situacao = 'ativa';
create index compra_venda_fichas_criado_por_idx on public.compra_venda_fichas (criado_por);
create index compra_venda_fichas_autorizado_por_idx on public.compra_venda_fichas (autorizado_por);

-- Data, prazo e autor da autorização são do banco: a tela não consegue inventar.
create function public.compra_venda_ficha_carimbos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid();
  end if;
  new.atualizado_em := now();
  if new.autorizado then
    new.autorizado_em := now();
    new.autorizado_por := auth.uid();
    new.valida_ate := (now() at time zone 'America/Sao_Paulo')::date + 90;
  else
    new.autorizacao_forma := null;
    new.autorizado_em := null;
    new.autorizado_por := null;
    new.valida_ate := null;
  end if;
  return new;
end;
$$;
revoke all on function public.compra_venda_ficha_carimbos() from public, anon, authenticated;

-- "OF autorizado": editar o valor não renova o prazo; autorizar de novo, sim.
create trigger trg_compra_venda_ficha_carimbos
  before insert or update of autorizado on public.compra_venda_fichas
  for each row execute function public.compra_venda_ficha_carimbos();

alter table public.compra_venda_fichas enable row level security;
revoke all on public.compra_venda_fichas from public, anon, authenticated;
grant select on public.compra_venda_fichas to authenticated;
grant insert (lead_id, lado, marca, modelo, versao, ano, km, valor, comissao_pct, disponibilidade,
  pendencias, autorizado, autorizacao_forma) on public.compra_venda_fichas to authenticated;
grant update (marca, modelo, versao, ano, km, valor, comissao_pct, disponibilidade, pendencias,
  autorizado, autorizacao_forma, situacao) on public.compra_venda_fichas to authenticated;
grant all on public.compra_venda_fichas to service_role;

-- A subconsulta em `leads` obedece à RLS de lá: gestão vê todos, vendedor só os dele.
create policy compra_venda_fichas_select on public.compra_venda_fichas for select to authenticated
  using ((select public.eh_funcionario_ativo()) and exists (select 1 from public.leads l where l.id = lead_id));
create policy compra_venda_fichas_insert on public.compra_venda_fichas for insert to authenticated
  with check ((select public.eh_funcionario_ativo()) and exists (select 1 from public.leads l where l.id = lead_id));
create policy compra_venda_fichas_update on public.compra_venda_fichas for update to authenticated
  using ((select public.eh_funcionario_ativo()) and exists (select 1 from public.leads l where l.id = lead_id))
  with check ((select public.eh_funcionario_ativo()) and exists (select 1 from public.leads l where l.id = lead_id));
-- Sem DELETE de propósito: ficha se encerra; some de vez junto com o lead.

-- 2. ANDAMENTO DO PAR (só acrescenta: é o histórico que prova o trabalho da loja) ------------------
create table public.compra_venda_andamentos (
  id bigint generated always as identity primary key,
  comprador_id uuid not null references public.compra_venda_fichas(id) on delete cascade,
  vendedor_id uuid not null references public.compra_venda_fichas(id) on delete cascade,
  situacao text not null check (situacao in ('falei_comprador', 'falei_vendedor', 'visita_marcada', 'vendido', 'nao_serve')),
  observacao text check (length(observacao) <= 300),
  registrado_por uuid references public.usuarios(id) on delete set null,
  registrado_em timestamptz not null default now()
);
comment on table public.compra_venda_andamentos is 'Histórico de cada par comprador x vendedor. A última linha é a situação atual.';
create index compra_venda_andamentos_comprador_idx on public.compra_venda_andamentos (comprador_id);
create index compra_venda_andamentos_vendedor_idx on public.compra_venda_andamentos (vendedor_id);
create index compra_venda_andamentos_registrado_por_idx on public.compra_venda_andamentos (registrado_por);

-- SECURITY DEFINER: quem registra pode ver só um dos lados do par.
create function public.compra_venda_andamento_confere()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.registrado_por := auth.uid();
  new.registrado_em := now();
  perform 1 from public.compra_venda_fichas
    where id in (new.comprador_id, new.vendedor_id) order by id for update;
  if not exists (select 1 from public.compra_venda_fichas where id = new.comprador_id and lado = 'comprar' and situacao = 'ativa')
     or not exists (select 1 from public.compra_venda_fichas where id = new.vendedor_id and lado = 'vender' and situacao = 'ativa') then
    raise exception 'Uma das fichas deste par não está mais ativa. Atualize a tela.' using errcode = 'P0001';
  end if;
  if new.situacao = 'vendido' then
    update public.compra_venda_fichas set situacao = 'concluida', atualizado_em = now()
     where id in (new.comprador_id, new.vendedor_id);
  end if;
  return new;
end;
$$;
revoke all on function public.compra_venda_andamento_confere() from public, anon, authenticated;
create trigger trg_compra_venda_andamento_confere
  before insert on public.compra_venda_andamentos
  for each row execute function public.compra_venda_andamento_confere();

alter table public.compra_venda_andamentos enable row level security;
revoke all on public.compra_venda_andamentos from public, anon, authenticated;
grant select on public.compra_venda_andamentos to authenticated;
grant insert (comprador_id, vendedor_id, situacao, observacao) on public.compra_venda_andamentos to authenticated;
grant all on public.compra_venda_andamentos to service_role;

create policy compra_venda_andamentos_select on public.compra_venda_andamentos for select to authenticated
  using ((select public.eh_funcionario_ativo()) and exists (
    select 1 from public.compra_venda_fichas f where f.id in (comprador_id, vendedor_id)));
create policy compra_venda_andamentos_insert on public.compra_venda_andamentos for insert to authenticated
  with check ((select public.eh_funcionario_ativo()) and exists (
    select 1 from public.compra_venda_fichas f where f.id in (comprador_id, vendedor_id)));

-- 3. QUADRO ---------------------------------------------------------------------------------------
-- Toda a equipe vê carro e valor, para achar o par. Nome e lead só para quem pode ver o lead; os
-- outros veem com qual colega falar.
create function public.compra_venda_quadro()
returns table (
  id uuid, lado text, marca text, modelo text, versao text, ano integer, km integer, valor numeric,
  comissao_pct numeric, disponibilidade text, pendencias text, autorizado boolean, valida_ate date,
  criado_em timestamptz, pode_abrir boolean, lead_id uuid, cliente_nome text, responsavel_nome text
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.lado, f.marca, f.modelo, f.versao, f.ano, f.km, f.valor, f.comissao_pct,
         f.disponibilidade, f.pendencias, f.autorizado, f.valida_ate, f.criado_em,
         v.pode,
         case when v.pode then l.id end,
         case when v.pode then l.nome end,
         u.nome
    from public.compra_venda_fichas f
    join public.leads l on l.id = f.lead_id
    left join public.usuarios u on u.id = l.responsavel_id
    cross join lateral (
      select (select public.usuario_tem_nivel(array['admin_master', 'gerente']))
        or coalesce(l.responsavel_id = (select auth.uid()), false) as pode
    ) v
   where f.situacao = 'ativa' and (select public.eh_funcionario_ativo())
   order by f.criado_em desc
$$;
revoke all on function public.compra_venda_quadro() from public, anon;
grant execute on function public.compra_venda_quadro() to authenticated;

-- 4. CRIAR LEAD + FICHA(S) ------------------------------------------------------------------------
-- Tudo ou nada: sem isto, uma falha no meio deixaria lead sem ficha. SECURITY INVOKER: vale a RLS de
-- quem chama. Com p_lead_id usa o lead que já existe, sem mudar nada nele.
create function public.compra_venda_criar(p_lead jsonb, p_fichas jsonb, p_lead_id uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_lead uuid := p_lead_id;
begin
  if jsonb_typeof(p_fichas) is distinct from 'array' or jsonb_array_length(p_fichas) not between 1 and 2 then
    raise exception 'Informe se o cliente quer comprar ou vender.' using errcode = 'P0001';
  end if;
  if v_lead is null then
    insert into public.leads (nome, telefone, origem, source, tipo, intencao, status, ai_enabled,
      responsavel_id, veiculo_interesse, forma_pagamento, trade_in_car, carro_marca, carro_modelo, carro_ano, carro_km)
    values (
      p_lead->>'nome', p_lead->>'telefone', p_lead->>'origem', 'cadastro_manual', p_lead->>'tipo',
      p_lead->>'intencao', 'novo', coalesce((p_lead->>'ai_enabled')::boolean, true),
      (p_lead->>'responsavel_id')::uuid, p_lead->>'veiculo_interesse', p_lead->>'forma_pagamento',
      p_lead->>'trade_in_car', p_lead->>'carro_marca', p_lead->>'carro_modelo', p_lead->>'carro_ano',
      p_lead->>'carro_km'
    ) returning id into v_lead;
  end if;
  insert into public.compra_venda_fichas (lead_id, lado, marca, modelo, versao, ano, km, valor,
    comissao_pct, disponibilidade, pendencias, autorizado, autorizacao_forma)
  select v_lead, x.lado, x.marca, x.modelo, x.versao, x.ano, x.km, x.valor, x.comissao_pct,
         x.disponibilidade, x.pendencias, coalesce(x.autorizado, false), x.autorizacao_forma
    from jsonb_to_recordset(p_fichas) as x(lado text, marca text, modelo text, versao text, ano integer,
      km integer, valor numeric, comissao_pct numeric, disponibilidade text, pendencias text,
      autorizado boolean, autorizacao_forma text);
  return v_lead;
end;
$$;
revoke all on function public.compra_venda_criar(jsonb, jsonb, uuid) from public, anon;
grant execute on function public.compra_venda_criar(jsonb, jsonb, uuid) to authenticated;

-- ROLLBACK
--   drop function public.compra_venda_criar(jsonb, jsonb, uuid), public.compra_venda_quadro();
--   drop table public.compra_venda_andamentos, public.compra_venda_fichas;
--   drop function public.compra_venda_andamento_confere(), public.compra_venda_ficha_carimbos();
