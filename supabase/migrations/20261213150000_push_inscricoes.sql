-- 13/12/2026: avisos de lead novo por push (celular com o painel na Tela de Início e computador).
-- Passo 1 de 2: só a tabela dos aparelhos inscritos e as funções de inscrever/desinscrever.
-- Não envia nada sozinho. O gatilho que avisa a cada lead novo está no passo 2
-- (20261213150100_push_lead_novo_gatilho.sql), aplicado só depois do ensaio.
--
-- Cada linha = um navegador/aparelho de um colaborador. Guarda só o endereço de push que o
-- navegador gerou e as duas chaves públicas de criptografia dele; nenhum dado de cliente.

create table if not exists public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  aparelho text,                      -- ex.: "iPhone", "Windows - Chrome" (só para a pessoa reconhecer)
  created_at timestamptz not null default now(),
  ultimo_envio_ok timestamptz
);

create index if not exists push_inscricoes_usuario_idx on public.push_inscricoes (usuario_id);

alter table public.push_inscricoes enable row level security;

-- Cada pessoa só enxerga os próprios aparelhos. Gravar/apagar só pelas funções abaixo
-- (e pela Edge Function push-avisos, com service role, que apaga inscrição vencida).
drop policy if exists push_inscricoes_ver_proprias on public.push_inscricoes;
create policy push_inscricoes_ver_proprias on public.push_inscricoes
  for select to authenticated
  using (usuario_id = auth.uid());

revoke all on public.push_inscricoes from anon;
revoke insert, update, delete on public.push_inscricoes from authenticated;

-- Inscrever este aparelho para a pessoa logada. Se o mesmo navegador já estava inscrito por
-- outra pessoa (computador compartilhado), passa a ser de quem está logado agora.
create or replace function public.push_inscrever(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if auth.uid() is null then
    raise exception 'Faça login no painel para ativar os avisos.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.usuarios where id = auth.uid() and coalesce(ativo, true)) then
    raise exception 'Só colaboradores ativos podem receber avisos.' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(length(p_p256dh), 0) not between 20 and 200
     or coalesce(length(p_auth), 0) not between 10 and 100 then
    raise exception 'Inscrição de aviso inválida.' using errcode = '22023';
  end if;

  insert into public.push_inscricoes (usuario_id, endpoint, p256dh, auth, aparelho)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_aparelho, 80))
  on conflict (endpoint) do update
    set usuario_id = excluded.usuario_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        aparelho = excluded.aparelho,
        created_at = now();
end;
$fn$;

-- Desligar os avisos neste aparelho (quem tem o endereço é o próprio navegador).
create or replace function public.push_desinscrever(p_endpoint text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $fn$
  delete from public.push_inscricoes where endpoint = p_endpoint and auth.uid() is not null;
$fn$;

revoke all on function public.push_inscrever(text, text, text, text) from public, anon;
revoke all on function public.push_desinscrever(text) from public, anon;
grant execute on function public.push_inscrever(text, text, text, text) to authenticated;
grant execute on function public.push_desinscrever(text) to authenticated;

-- Para desfazer:
--   drop function if exists public.push_inscrever(text, text, text, text);
--   drop function if exists public.push_desinscrever(text);
--   drop table if exists public.push_inscricoes;
