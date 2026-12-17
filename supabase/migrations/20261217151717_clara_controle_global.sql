-- 16/12/2026 (Dryka, "autorizo toda a lista única e a sua sugestão"): chave geral
-- "Parar IA / Liberar IA", como no Skalo. Parada, a Clara não responde, não manda a saudação
-- (abertura de portal, formulário do site) e não faz follow-up/retomada. A chave de cada lead
-- (leads.ai_enabled) continua existindo e não é alterada por esta.
--
-- Uma linha só (id = 1). Qualquer funcionário ativo vê o estado; só admin_master e gerente
-- mudam. Quem mudou e quando ficam gravados (gatilho), além do histórico em
-- clara_controle_historico, para auditoria.

create table if not exists public.clara_controle (
  id smallint primary key default 1 check (id = 1),
  ativa boolean not null default true,
  motivo text,
  alterado_por uuid,
  alterado_em timestamptz not null default now()
);

insert into public.clara_controle (id, ativa) values (1, true) on conflict (id) do nothing;

create table if not exists public.clara_controle_historico (
  id bigint generated always as identity primary key,
  ativa boolean not null,
  motivo text,
  alterado_por uuid,
  alterado_em timestamptz not null default now()
);

alter table public.clara_controle enable row level security;
alter table public.clara_controle_historico enable row level security;

drop policy if exists clara_controle_ler on public.clara_controle;
create policy clara_controle_ler on public.clara_controle
  for select to authenticated
  using ((select public.eh_funcionario_ativo()));

drop policy if exists clara_controle_mudar on public.clara_controle;
create policy clara_controle_mudar on public.clara_controle
  for update to authenticated
  using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])))
  with check ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));

drop policy if exists clara_controle_historico_ler on public.clara_controle_historico;
create policy clara_controle_historico_ler on public.clara_controle_historico
  for select to authenticated
  using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));

revoke all on public.clara_controle from anon;
revoke all on public.clara_controle_historico from anon;
revoke insert, delete, truncate on public.clara_controle from authenticated;
revoke insert, update, delete, truncate on public.clara_controle_historico from authenticated;

-- Quem mudou e quando: preenchido pelo banco, não pelo navegador.
create or replace function public.clara_controle_registrar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.alterado_por := auth.uid();
  new.alterado_em := now();
  if new.ativa is distinct from old.ativa then
    insert into public.clara_controle_historico (ativa, motivo, alterado_por)
    values (new.ativa, new.motivo, new.alterado_por);
  end if;
  return new;
end;
$$;

revoke all on function public.clara_controle_registrar() from public, anon, authenticated;

drop trigger if exists trg_clara_controle_registrar on public.clara_controle;
create trigger trg_clara_controle_registrar
  before update on public.clara_controle
  for each row execute function public.clara_controle_registrar();

-- Para desfazer:
--   drop table if exists public.clara_controle_historico;
--   drop table if exists public.clara_controle;
--   drop function if exists public.clara_controle_registrar();
