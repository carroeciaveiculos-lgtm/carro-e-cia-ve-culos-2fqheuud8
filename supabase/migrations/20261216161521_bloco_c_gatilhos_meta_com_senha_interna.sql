-- Bloco C, item 3 (16/12/2026, autorizado pela Adriana).
-- Os gatilhos de venda (veículo vendido / lead fechado) chamavam as funções da Meta
-- sem nenhuma senha, e as funções aceitavam qualquer chamada da internet.
-- Agora os gatilhos mandam a senha interna (x-internal-secret) e as funções passam a exigi-la.
-- SECURITY DEFINER porque quem dispara o gatilho (funcionário logado) não pode ler a senha interna.

create or replace function public.notify_vehicle_sold_capi()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.status = 'vendido' and (old.status is distinct from 'vendido') then
    perform net.http_post(
      url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/meta-capi-postback',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', coalesce(public.get_internal_service_secret(), '')
      ),
      body := jsonb_build_object(
        'vehicle_id', new.id,
        'marca', new.marca,
        'modelo', new.modelo,
        'versao', new.versao,
        'ano_modelo', new.ano_modelo,
        'preco_venda', new.preco_venda,
        'status', new.status,
        'slug', new.slug
      )
    );
  end if;
  return new;
end;
$function$;

create or replace function public.notify_lead_fechado_capi()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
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

revoke execute on function public.notify_vehicle_sold_capi() from public, anon, authenticated;
revoke execute on function public.notify_lead_fechado_capi() from public, anon, authenticated;
