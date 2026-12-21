-- 21/12/2026 (pedido da Dryka, Etapas 1 e 2 do plano "Funil completo do anúncio à venda"):
-- registro próprio de cada venda (carro, valor negociado, data, pagamento, troca, lead) e
-- conciliação das vendas antigas que ficaram sem lead.
--
-- LGPD: a tabela não guarda nome, CPF, telefone nem endereço do comprador. Quem é o cliente vem do
-- lead, com a regra de acesso do lead. O valor negociado só aparece para admin/gerente e para quem
-- registrou a venda.
--
-- Nada aqui altera ou apaga linha existente: só cria tabela, colunas vazias e funções.

-- 1. VENDAS ---------------------------------------------------------------------------------------
create table if not exists public.vendas (
  id uuid primary key default gen_random_uuid(),
  -- RESTRICT: carro com venda registrada não pode ser excluído do estoque.
  veiculo_id uuid references public.veiculos(id) on delete restrict,
  -- Só para carro que nunca esteve no estoque (ex.: 0 km intermediado).
  veiculo_descricao text check (length(veiculo_descricao) <= 200),
  -- SET NULL: excluir um lead (pedido do titular, LGPD) não pode ser barrado pela venda.
  lead_id uuid references public.leads(id) on delete set null,
  motivo_sem_lead text check (motivo_sem_lead in ('passou_na_loja', 'indicacao', 'cliente_antigo', 'outro')),
  data_venda date not null,
  valor_negociado numeric(12, 2) check (valor_negociado > 0),
  forma_pagamento text check (forma_pagamento in ('a_vista', 'financiamento', 'cartao', 'consorcio', 'misto')),
  troca_descricao text check (length(troca_descricao) <= 200),
  troca_valor numeric(12, 2) check (troca_valor > 0),
  -- Preenchida depois da venda, pela tela "Conciliar vendas" (não avisa a Meta).
  retroativa boolean not null default false,
  registrado_por uuid references public.usuarios(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- Venda desfeita: a linha fica, com a data em que foi desfeita.
  cancelada_em timestamptz,
  constraint vendas_tem_carro check (veiculo_id is not null or nullif(btrim(veiculo_descricao), '') is not null)
);
comment on table public.vendas is 'Uma linha por venda concluída. Sem dados pessoais do comprador: o cliente é o lead ligado. cancelada_em preenchida = venda desfeita.';

-- Um carro só tem uma venda valendo por vez.
create unique index if not exists vendas_veiculo_ativa_key
  on public.vendas (veiculo_id) where cancelada_em is null;
create index if not exists vendas_lead_id_idx on public.vendas (lead_id);
create index if not exists vendas_registrado_por_idx on public.vendas (registrado_por);
create index if not exists vendas_data_venda_idx on public.vendas (data_venda);

alter table public.vendas enable row level security;

revoke all on public.vendas from public, anon, authenticated;
grant select, insert, update on public.vendas to authenticated;
grant all on public.vendas to service_role;

create policy vendas_select_gestao_ou_quem_registrou on public.vendas
  for select to authenticated
  using (
    (select public.usuario_tem_nivel(array['admin_master', 'gerente']))
    or (registrado_por = (select auth.uid()) and (select public.eh_funcionario_ativo()))
  );

create policy vendas_insert_funcionario on public.vendas
  for insert to authenticated
  with check (
    (select public.eh_funcionario_ativo())
    and registrado_por = (select auth.uid())
    and (lead_id is not null or motivo_sem_lead is not null)
  );

create policy vendas_update_gestao on public.vendas
  for update to authenticated
  using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])))
  with check ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));
-- Sem policy de DELETE de propósito: venda não se apaga, se desfaz.

-- 2. CAMPOS NOVOS DO LEAD -------------------------------------------------------------------------
-- `tipo` fica como está (outras telas e gatilhos usam). NULL = "não identificada"/"não informado".
alter table public.leads
  add column if not exists intencao text check (intencao in ('compra', 'troca', 'venda', 'consignacao')),
  add column if not exists cidade text check (length(cidade) <= 80),
  add column if not exists faixa_orcamento text check (
    faixa_orcamento in ('ate_50mil', '50_a_80mil', '80_a_120mil', '120_a_200mil', 'acima_200mil')
  );
comment on column public.leads.intencao is 'O que o cliente quer de verdade: compra, troca, venda ou consignacao. NULL = não identificada.';
comment on column public.leads.cidade is 'Só a cidade informada pelo cliente (LGPD: sem endereço).';
comment on column public.leads.faixa_orcamento is 'Faixa de orçamento informada pelo cliente (nunca renda). Não confundir com faixa_preco, que a ficha usa como valor de entrada.';

-- Formulário que já diz a intenção (consignação, avaliação) preenche o campo sozinho. "compra" não
-- entra: é o valor fixo gravado em todo lead de WhatsApp, não o que o cliente disse.
create or replace function public.leads_intencao_pelo_tipo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.intencao is null then
    new.intencao := case new.tipo
      when 'consignacao' then 'consignacao'
      when 'vendedor' then 'venda'
      when 'troca' then 'troca'
      when 'comprador' then 'compra'
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.leads_intencao_pelo_tipo() from public, anon, authenticated;

drop trigger if exists trg_leads_intencao_pelo_tipo on public.leads;
create trigger trg_leads_intencao_pelo_tipo
  before insert on public.leads
  for each row execute function public.leads_intencao_pelo_tipo();

-- 3. AVISO DE VENDA À META ------------------------------------------------------------------------
-- Igual à versão em produção, com uma saída a mais: venda antiga registrada agora não pode virar
-- "compra de hoje" na Meta. A marca vale só dentro da transação que a ligou (set_config ... true).
create or replace function public.notify_lead_fechado_capi()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if current_setting('app.venda_retroativa', true) = 'sim' then
    return new;
  end if;
  if new.status = 'fechado' and (old.status is distinct from 'fechado') then
    perform net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/meta-messaging-capi-purchase',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', coalesce(public.get_internal_service_secret(), '')
      ),
      body := jsonb_build_object(
        'lead_id', new.id,
        'telefone', new.telefone,
        'ctwa_clid', new.ctwa_clid,
        'veiculo_interesse', new.veiculo_interesse,
        'valor_veiculo', new.valor_veiculo
      )
    );
  end if;
  return new;
end;
$function$;
revoke execute on function public.notify_lead_fechado_capi() from public, anon, authenticated;

-- 4. VENDA DESFEITA -------------------------------------------------------------------------------
-- Por gatilho, não pela tela: existe mais de um caminho que tira o carro de "vendido".
-- SECURITY DEFINER porque quem desfaz pode não ser quem registrou.
create or replace function public.cancelar_venda_ao_voltar_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.vendas
     set cancelada_em = now(), atualizado_em = now()
   where veiculo_id = new.id and cancelada_em is null;
  return new;
end;
$$;
revoke all on function public.cancelar_venda_ao_voltar_estoque() from public, anon, authenticated;

drop trigger if exists trg_cancelar_venda_ao_voltar_estoque on public.veiculos;
create trigger trg_cancelar_venda_ao_voltar_estoque
  after update of status on public.veiculos
  for each row
  when (old.status = 'vendido' and new.status is distinct from 'vendido')
  execute function public.cancelar_venda_ao_voltar_estoque();

-- 5. REGISTRAR VENDA (na hora) --------------------------------------------------------------------
-- Tudo ou nada: marca o carro como vendido, fecha o lead e grava a venda. SECURITY INVOKER de
-- propósito: vale a RLS de quem chama (operador só fecha lead que é dele).
create or replace function public.registrar_venda(
  p_veiculo_id uuid,
  p_lead_id uuid,
  p_valor numeric,
  p_forma_pagamento text,
  p_motivo_sem_lead text default null,
  p_veiculo_descricao text default null,
  p_troca_descricao text default null,
  p_troca_valor numeric default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_data date := v_hoje;
  v_veiculo record;
  v_venda uuid;
begin
  if p_valor is null or p_valor <= 0 then
    raise exception 'Informe o valor negociado da venda.' using errcode = 'P0001';
  end if;
  if p_forma_pagamento is null then
    raise exception 'Informe a forma de pagamento.' using errcode = 'P0001';
  end if;
  if p_lead_id is null and p_motivo_sem_lead is null then
    raise exception 'Escolha o lead ou diga por que a venda não tem lead.' using errcode = 'P0001';
  end if;

  if p_veiculo_id is not null then
    select status, data_venda into v_veiculo from public.veiculos where id = p_veiculo_id for update;
    if not found then
      raise exception 'Carro não encontrado. Recarregue a página e tente de novo.' using errcode = 'P0001';
    end if;
    if v_veiculo.status not in ('disponivel', 'vendido') then
      raise exception 'Este carro não está no estoque ativo. Ative o carro antes de registrar a venda.' using errcode = 'P0001';
    end if;
    -- Carro já marcado como vendido antes: a data da venda é a que o carro guarda.
    if v_veiculo.status = 'vendido' and v_veiculo.data_venda is not null then
      v_data := (v_veiculo.data_venda at time zone 'America/Sao_Paulo')::date;
    end if;
  end if;

  -- A Meta só aceita evento de até 7 dias; venda mais velha que isso não é avisada.
  if v_data < v_hoje - 7 then
    perform set_config('app.venda_retroativa', 'sim', true);
  end if;

  begin
    insert into public.vendas (
      veiculo_id, veiculo_descricao, lead_id, motivo_sem_lead, data_venda, valor_negociado,
      forma_pagamento, troca_descricao, troca_valor, retroativa, registrado_por
    ) values (
      p_veiculo_id,
      case when p_veiculo_id is null then nullif(btrim(p_veiculo_descricao), '') end,
      p_lead_id,
      case when p_lead_id is null then p_motivo_sem_lead end,
      v_data, p_valor, p_forma_pagamento,
      nullif(btrim(p_troca_descricao), ''), p_troca_valor,
      v_data < v_hoje - 7,
      auth.uid()
    ) returning id into v_venda;
  exception when unique_violation then
    raise exception 'Este carro já tem uma venda registrada. Peça a um gerente para corrigir em "Conciliar vendas".' using errcode = 'P0001';
  end;

  if p_veiculo_id is not null and v_veiculo.status = 'disponivel' then
    update public.veiculos set status = 'vendido' where id = p_veiculo_id;
  end if;

  if p_lead_id is not null then
    update public.leads
       set status = 'fechado', veiculo_id = coalesce(p_veiculo_id, veiculo_id)
     where id = p_lead_id;
    if not found then
      raise exception 'Você não tem acesso a este lead. Peça a um gerente para registrar a venda.' using errcode = 'P0001';
    end if;
  end if;

  return v_venda;
end;
$$;
revoke all on function public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric) from public, anon;
grant execute on function public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric) to authenticated, service_role;

-- 6. CONCILIAR VENDA ANTIGA -----------------------------------------------------------------------
-- Só gestão. Nunca avisa a Meta. Não mexe em veiculos (nem na data de lá, que controla o prazo de
-- desistência). Serve também para corrigir uma venda já registrada: grava por cima da ativa.
create or replace function public.conciliar_venda(
  p_veiculo_id uuid,
  p_data_venda date,
  p_lead_id uuid default null,
  p_motivo_sem_lead text default null,
  p_valor numeric default null,
  p_forma_pagamento text default null,
  p_troca_descricao text default null,
  p_troca_valor numeric default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_venda uuid;
begin
  if not public.usuario_tem_nivel(array['admin_master', 'gerente']) then
    raise exception 'Só administrador ou gerente pode conciliar vendas.' using errcode = 'P0001';
  end if;
  if p_lead_id is null and p_motivo_sem_lead is null then
    raise exception 'Escolha o lead ou diga por que a venda não tem lead.' using errcode = 'P0001';
  end if;
  if p_data_venda is null or p_data_venda > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Informe a data da venda (não pode ser no futuro).' using errcode = 'P0001';
  end if;

  select status into v_status from public.veiculos where id = p_veiculo_id for update;
  if v_status is distinct from 'vendido' then
    raise exception 'Este carro não está marcado como vendido.' using errcode = 'P0001';
  end if;

  perform set_config('app.venda_retroativa', 'sim', true);

  update public.vendas
     set lead_id = p_lead_id,
         motivo_sem_lead = case when p_lead_id is null then p_motivo_sem_lead end,
         data_venda = p_data_venda,
         valor_negociado = p_valor,
         forma_pagamento = p_forma_pagamento,
         troca_descricao = nullif(btrim(p_troca_descricao), ''),
         troca_valor = p_troca_valor,
         atualizado_em = now()
   where veiculo_id = p_veiculo_id and cancelada_em is null
  returning id into v_venda;

  if v_venda is null then
    insert into public.vendas (
      veiculo_id, lead_id, motivo_sem_lead, data_venda, valor_negociado, forma_pagamento,
      troca_descricao, troca_valor, retroativa, registrado_por
    ) values (
      p_veiculo_id, p_lead_id, case when p_lead_id is null then p_motivo_sem_lead end, p_data_venda,
      p_valor, p_forma_pagamento, nullif(btrim(p_troca_descricao), ''), p_troca_valor, true, auth.uid()
    ) returning id into v_venda;
  end if;

  -- Trocou o lead do carro: o lead antigo não pode continuar ligado a este carro como comprador.
  update public.leads
     set veiculo_id = null
   where veiculo_id = p_veiculo_id and status = 'fechado' and id is distinct from p_lead_id;

  if p_lead_id is not null then
    update public.leads set status = 'fechado', veiculo_id = p_veiculo_id where id = p_lead_id;
    if not found then
      raise exception 'Lead não encontrado. Recarregue a página e tente de novo.' using errcode = 'P0001';
    end if;
  end if;

  -- Desliga a marca para nada mais na mesma transação ficar sem aviso.
  perform set_config('app.venda_retroativa', '', true);
  return v_venda;
end;
$$;
revoke all on function public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric) from public, anon;
grant execute on function public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric) to authenticated, service_role;

-- ROLLBACK ------------------------------------------------------------------------------------------
--   drop function public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric);
--   drop function public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric);
--   drop trigger trg_cancelar_venda_ao_voltar_estoque on public.veiculos;
--   drop function public.cancelar_venda_ao_voltar_estoque();
--   drop trigger trg_leads_intencao_pelo_tipo on public.leads;
--   drop function public.leads_intencao_pelo_tipo();
--   notify_lead_fechado_capi: reaplicar a versão de 20261216161521.
--   As colunas de leads e a tabela vendas podem ficar (vazias não atrapalham); apagar perde dado.
