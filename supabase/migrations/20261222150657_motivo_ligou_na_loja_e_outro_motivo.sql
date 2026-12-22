-- 22/12/2026 (pedido da Dryka): venda sem lead ganha o motivo "Ligou na loja" e um texto livre quando
-- o motivo é "Outro motivo". Aplicar ANTES de publicar o site: a tela antiga continua funcionando.
-- As funções são recriadas (e não duplicadas) porque ganharam um parâmetro; o resto do corpo é igual.
alter table public.vendas drop constraint vendas_motivo_sem_lead_check;
alter table public.vendas add constraint vendas_motivo_sem_lead_check
  check (motivo_sem_lead in ('passou_na_loja', 'ligou_na_loja', 'indicacao', 'cliente_antigo', 'outro'));
alter table public.vendas add column motivo_texto text;
-- O "is null" vem primeiro: sem ele, toda venda sem texto seria recusada.
alter table public.vendas add constraint vendas_motivo_texto_check check (
  motivo_texto is null or (length(motivo_texto) <= 120 and motivo_sem_lead is not distinct from 'outro')
);
comment on column public.vendas.motivo_texto is 'Texto livre do "Outro motivo". Sem dados pessoais (nome, CPF, telefone).';

drop function public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric);
CREATE OR REPLACE FUNCTION public.registrar_venda(p_veiculo_id uuid, p_lead_id uuid, p_valor numeric, p_forma_pagamento text, p_motivo_sem_lead text DEFAULT NULL::text, p_veiculo_descricao text DEFAULT NULL::text, p_troca_descricao text DEFAULT NULL::text, p_troca_valor numeric DEFAULT NULL::numeric, p_motivo_texto text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      veiculo_id, veiculo_descricao, lead_id, motivo_sem_lead, motivo_texto, data_venda, valor_negociado,
      forma_pagamento, troca_descricao, troca_valor, retroativa, registrado_por
    ) values (
      p_veiculo_id,
      case when p_veiculo_id is null then nullif(btrim(p_veiculo_descricao), '') end,
      p_lead_id,
      case when p_lead_id is null then p_motivo_sem_lead end,
      case when p_lead_id is null and p_motivo_sem_lead = 'outro' then nullif(btrim(p_motivo_texto), '') end,
      v_data, p_valor, p_forma_pagamento,
      nullif(btrim(p_troca_descricao), ''), p_troca_valor,
      v_data < v_hoje - 7,
      auth.uid()
    ) returning id into v_venda;
  exception when unique_violation then
    raise exception 'Este carro já tem uma venda registrada. Peça a um administrador para corrigir em "Conciliar vendas".' using errcode = 'P0001';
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
$function$;
revoke all on function public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric, text) from public, anon;
grant execute on function public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric, text) to authenticated, service_role;

drop function public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric);
CREATE OR REPLACE FUNCTION public.conciliar_venda(p_veiculo_id uuid, p_data_venda date, p_lead_id uuid DEFAULT NULL::uuid, p_motivo_sem_lead text DEFAULT NULL::text, p_valor numeric DEFAULT NULL::numeric, p_forma_pagamento text DEFAULT NULL::text, p_troca_descricao text DEFAULT NULL::text, p_troca_valor numeric DEFAULT NULL::numeric, p_motivo_texto text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_status text;
  v_venda uuid;
begin
  if not public.usuario_tem_nivel(array['admin_master']) then
    raise exception 'Só administrador pode conciliar vendas.' using errcode = 'P0001';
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
         motivo_texto = case when p_lead_id is null and p_motivo_sem_lead = 'outro' then nullif(btrim(p_motivo_texto), '') end,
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
      veiculo_id, lead_id, motivo_sem_lead, motivo_texto, data_venda, valor_negociado, forma_pagamento,
      troca_descricao, troca_valor, retroativa, registrado_por
    ) values (
      p_veiculo_id, p_lead_id, case when p_lead_id is null then p_motivo_sem_lead end,
      case when p_lead_id is null and p_motivo_sem_lead = 'outro' then nullif(btrim(p_motivo_texto), '') end, p_data_venda,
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
$function$;
revoke all on function public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric, text) from public, anon;
grant execute on function public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric, text) to authenticated, service_role;

update public.ajuda_conteudos
   set como_utilizar = replace(como_utilizar,
     'escolha o motivo: Passou na loja, Indicação, Cliente antigo ou Outro motivo.',
     'escolha o motivo: Passou na loja, Ligou na loja, Indicação, Cliente antigo ou Outro motivo. Em "Outro motivo", escreva qual foi, sem nome, CPF nem telefone. Vale também em "Conciliar vendas".')
 where titulo = 'Registrar a venda com valor e conciliar vendas sem lead';

notify pgrst, 'reload schema';
