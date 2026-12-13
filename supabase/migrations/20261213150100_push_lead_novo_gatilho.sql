-- 13/12/2026: passo 2 de 2 dos avisos de lead novo por push.
-- APLICAR SÓ DEPOIS de: (a) passo 1 aplicado; (b) função push-avisos no ar; (c) segredos
-- VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY criados; (d) ensaio { lead_id, dry_run: true } com 200 e
-- chamada sem segredo com 401; (e) "Enviar teste" no painel chegando no iPhone e no computador.
--
-- Todo lead novo chama a Edge Function push-avisos. Assíncrono (pg_net): não atrasa nem impede
-- a criação do lead; qualquer erro vira só um WARNING. Mesmo modelo do trg_aviso_lead_novo.
create or replace function public.notificar_push_lead_novo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/push-avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
    body := jsonb_build_object('lead_id', new.id),
    timeout_milliseconds := 30000
  );
  return new;
exception when others then
  raise warning 'notificar_push_lead_novo: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.notificar_push_lead_novo() from public, anon, authenticated;

drop trigger if exists trg_push_lead_novo on public.leads;
create trigger trg_push_lead_novo
  after insert on public.leads
  for each row execute function public.notificar_push_lead_novo();

-- Para desfazer:
--   drop trigger if exists trg_push_lead_novo on public.leads;
--   drop function if exists public.notificar_push_lead_novo();
