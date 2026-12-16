-- Bloco B da auditoria de acesso (16/12/2026, autorizado pela Adriana: "autorizo 1 2 3 e 4").
-- Antes: qualquer conta com login lia/alterava ~108 tabelas, mesmo funcionário inativo
-- ou conta sem cadastro de funcionário. Depois: só funcionário ATIVO (tabela usuarios).
-- Desfazer: docs/rollback/20261216161000_bloco_b_desfazer.sql

-- 1. Quem é funcionário ativo -------------------------------------------------
create or replace function public.eh_funcionario_ativo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid() and ativo = true and nivel <> 'bloqueado'
  );
$$;
revoke execute on function public.eh_funcionario_ativo() from public, anon;
grant execute on function public.eh_funcionario_ativo() to authenticated, service_role;

-- 2. Checagens de cargo e setor passam a exigir funcionário ativo ----------------
create or replace function public.usuario_tem_nivel(niveis text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid() and ativo = true and nivel = any(niveis)
  );
$$;

create or replace function public.usuario_em_setor(nome_setor text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.usuario_setores us
    join public.setores s on s.id = us.setor_id
    join public.usuarios u on u.id = us.usuario_id
    where us.usuario_id = auth.uid() and s.nome = nome_setor and u.ativo = true
  );
$$;

-- 3. Senhas dos portais: só o servidor (as funções usam a chave de serviço) ------
drop policy if exists "allow_auth_all_ml_credentials" on public.ml_credentials;
drop policy if exists "auth_insert_ml_credentials_final" on public.ml_credentials;
drop policy if exists "auth_select_ml_credentials_final" on public.ml_credentials;
drop policy if exists "auth_update_ml_credentials_final" on public.ml_credentials;
drop policy if exists "allow_auth_all_napista_credentials" on public.napista_credentials;
drop policy if exists "allow_auth_all_configuracoes_api" on public.configuracoes_api;

-- 4. Login de funcionário inativo fica bloqueado, e volta sozinho ao reativar ----
create or replace function public.sincroniza_bloqueio_login()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if new.ativo is distinct from old.ativo or new.nivel is distinct from old.nivel then
    update auth.users
       set banned_until = case
         when new.ativo = true and new.nivel <> 'bloqueado' then null
         else timestamptz '2999-12-31 00:00:00+00'
       end
     where id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public.sincroniza_bloqueio_login() from public, anon, authenticated;

drop trigger if exists usuarios_sincroniza_bloqueio_login on public.usuarios;
create trigger usuarios_sincroniza_bloqueio_login
  after update of ativo, nivel on public.usuarios
  for each row execute function public.sincroniza_bloqueio_login();

update auth.users a
   set banned_until = timestamptz '2999-12-31 00:00:00+00'
  from public.usuarios u
 where u.id = a.id and (u.ativo = false or u.nivel = 'bloqueado') and a.banned_until is null;

-- 5. Regras "qualquer logado" passam a "funcionário ativo" -----------------------
-- 223 regras (lista exata, com o texto original de cada uma, no arquivo de desfazer).
-- public: regras só do papel authenticated com "true".
-- storage: regras só do papel authenticated ganham "e funcionário ativo" junto da pasta.
do $$
declare
  r record;
  f text := '(select public.eh_funcionario_ativo())';
  n int := 0;
begin
  for r in
    select schemaname s, tablename t, policyname pn, cmd, qual, with_check wc
      from pg_policies
     where roles = '{authenticated}'
       and ((schemaname = 'public'
             and coalesce(qual, 'true') = 'true'
             and coalesce(with_check, 'true') = 'true'
             and tablename not in ('ml_credentials', 'napista_credentials', 'configuracoes_api'))
         or (schemaname = 'storage' and policyname <> 'leads_documentos_leitura_por_lead'))
  loop
    n := n + 1;
    if r.s = 'public' then
      if r.cmd = 'INSERT' then
        execute format('alter policy %I on %I.%I with check (%s)', r.pn, r.s, r.t, f);
      elsif r.cmd in ('SELECT', 'DELETE') then
        execute format('alter policy %I on %I.%I using (%s)', r.pn, r.s, r.t, f);
      else
        execute format('alter policy %I on %I.%I using (%s) with check (%s)', r.pn, r.s, r.t, f, f);
      end if;
    else
      if r.cmd = 'INSERT' then
        execute format('alter policy %I on %I.%I with check ((%s) and %s)', r.pn, r.s, r.t, r.wc, f);
      elsif r.cmd in ('SELECT', 'DELETE') or r.wc is null then
        execute format('alter policy %I on %I.%I using ((%s) and %s)', r.pn, r.s, r.t, r.qual, f);
      else
        execute format('alter policy %I on %I.%I using ((%s) and %s) with check ((%s) and %s)',
          r.pn, r.s, r.t, r.qual, f, r.wc, f);
      end if;
    end if;
  end loop;
  if n <> 223 then
    raise exception 'Bloco B: esperava 223 regras, achou %. Nada foi aplicado.', n;
  end if;
end;
$$;
