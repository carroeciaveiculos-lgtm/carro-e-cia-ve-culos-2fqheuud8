-- 22/12/2026 (pedido da Dryka): avisa a equipe quando surge um par forte em Compra e Venda.
-- APLICAR SÓ DEPOIS da Edge Function aviso-par-compra-venda estar no ar.

-- Um aviso por par. Só a Edge Function lê e grava.
create table public.compra_venda_avisos (
  comprador_id uuid not null references public.compra_venda_fichas(id) on delete cascade,
  vendedor_id uuid not null references public.compra_venda_fichas(id) on delete cascade,
  avisado_em timestamptz not null default now(),
  primary key (comprador_id, vendedor_id)
);
comment on table public.compra_venda_avisos is 'Pares de Compra e Venda já avisados à equipe, para não avisar de novo.';
create index compra_venda_avisos_vendedor_idx on public.compra_venda_avisos (vendedor_id);
alter table public.compra_venda_avisos enable row level security;
revoke all on public.compra_venda_avisos from public, anon, authenticated;
grant all on public.compra_venda_avisos to service_role;

-- Assíncrono (pg_net): não atrasa nem impede o cadastro; erro vira só WARNING.
create function public.notificar_par_compra_venda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/aviso-par-compra-venda',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', coalesce(public.get_internal_service_secret(), '')),
    body := jsonb_build_object('ficha_id', new.id),
    timeout_milliseconds := 30000
  );
  return new;
exception when others then
  raise warning 'notificar_par_compra_venda: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.notificar_par_compra_venda() from public, anon, authenticated;

create trigger trg_aviso_par_compra_venda
  after insert or update of marca, modelo, ano, valor, comissao_pct, autorizado, situacao
  on public.compra_venda_fichas
  for each row when (new.autorizado and new.situacao = 'ativa')
  execute function public.notificar_par_compra_venda();

update public.ajuda_conteudos
   set como_utilizar = replace(como_utilizar,
     'Nenhuma mensagem vai para o cliente por esta tela.',
     '13. Quando surge um par forte, a equipe recebe um aviso no sino do painel e no WhatsApp da equipe de vendas, uma vez por par. O aviso mostra os carros e quem atende, sem o nome dos clientes.
Nenhuma mensagem vai para o cliente por esta tela.')
 where titulo = 'Ligar quem quer comprar a quem quer vender (Compra e Venda)'
   and como_utilizar not like '%13. Quando surge um par forte%';

-- ROLLBACK
--   drop trigger trg_aviso_par_compra_venda on public.compra_venda_fichas;
--   drop function public.notificar_par_compra_venda();
--   drop table public.compra_venda_avisos;
