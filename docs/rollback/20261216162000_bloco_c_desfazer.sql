-- Desfaz 20261216162000 (gatilhos da Meta voltam a chamar sem senha interna).
-- ATENÇÃO: só desfaça junto com a volta das funções meta-capi-postback e
-- meta-messaging-capi-purchase para a versão sem checagem, senão as vendas param de ir para a Meta.
create or replace function public.notify_vehicle_sold_capi()
 returns trigger language plpgsql set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.status = 'vendido' and (old.status is distinct from 'vendido') then
    perform net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/meta-capi-postback',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := jsonb_build_object('vehicle_id', new.id, 'marca', new.marca, 'modelo', new.modelo,
        'versao', new.versao, 'ano_modelo', new.ano_modelo, 'preco_venda', new.preco_venda,
        'status', new.status, 'slug', new.slug)
    );
  end if;
  return new;
end;
$function$;

create or replace function public.notify_lead_fechado_capi()
 returns trigger language plpgsql
as $function$
begin
  if new.status = 'fechado' and (old.status is distinct from 'fechado') then
    perform net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/meta-messaging-capi-purchase',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := jsonb_build_object('lead_id', new.id, 'telefone', new.telefone, 'ctwa_clid', new.ctwa_clid,
        'veiculo_interesse', new.veiculo_interesse, 'valor_veiculo', new.valor_veiculo)
    );
  end if;
  return new;
end;
$function$;
