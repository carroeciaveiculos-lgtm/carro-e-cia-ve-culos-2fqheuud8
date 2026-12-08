-- 08/12/2026 - paridade com o Skalo (docs/plano-geracao-reversa-skalo.md, itens A1, A2, A5, D3).
-- Aditiva: nao apaga nem altera dados existentes.
-- Rollback:
--   drop trigger if exists trg_registrar_evento_lead_ins on public.leads;
--   drop trigger if exists trg_registrar_evento_lead_upd on public.leads;
--   drop function if exists public.registrar_evento_lead();
--   drop table if exists public.lead_eventos;
--   alter table public.leads drop column if exists score_detalhe, drop column if exists score_atualizado_em,
--     drop column if exists anuncio_titulo, drop column if exists anuncio_texto;

alter table public.leads
  add column if not exists score_detalhe jsonb,
  add column if not exists score_atualizado_em timestamptz,
  add column if not exists anuncio_titulo text,
  add column if not exists anuncio_texto text;

create table if not exists public.lead_eventos (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  tipo text not null,
  descricao text,
  valor_anterior text,
  valor_novo text,
  feito_por text not null default 'Sistema',
  created_at timestamptz not null default now()
);

create index if not exists lead_eventos_lead_idx on public.lead_eventos (lead_id, created_at desc);

alter table public.lead_eventos enable row level security;

-- Mesma regra da tabela leads: quem esta logado no painel le. Ninguem escreve direto:
-- so o gatilho abaixo (security definer) e o service role.
drop policy if exists lead_eventos_select_auth on public.lead_eventos;
create policy lead_eventos_select_auth on public.lead_eventos
  for select to authenticated using (true);

create or replace function public.registrar_evento_lead()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  quem text := coalesce(
    nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', ''),
    'Sistema'
  );
begin
  if tg_op = 'INSERT' then
    insert into public.lead_eventos (lead_id, tipo, descricao, valor_novo, feito_por)
    values (new.id, 'criado', 'Lead recebido via ' || coalesce(new.origem, 'origem não informada'), new.status, quem);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.lead_eventos (lead_id, tipo, descricao, valor_anterior, valor_novo, feito_por)
    values (new.id, 'etapa', 'Movido para ' || coalesce(new.status, '-') || ' (etapa anterior: ' || coalesce(old.status, '-') || ')', old.status, new.status, quem);
  end if;

  if new.temperatura is distinct from old.temperatura then
    insert into public.lead_eventos (lead_id, tipo, descricao, valor_anterior, valor_novo, feito_por)
    values (new.id, 'temperatura', 'Temperatura de ' || coalesce(old.temperatura, '-') || ' para ' || coalesce(new.temperatura, '-'), old.temperatura, new.temperatura, quem);
  end if;

  if new.responsavel_id is distinct from old.responsavel_id then
    insert into public.lead_eventos (lead_id, tipo, descricao, valor_anterior, valor_novo, feito_por)
    values (new.id, 'responsavel', 'Responsável alterado', old.responsavel_id::text, new.responsavel_id::text, quem);
  end if;

  if new.ai_enabled is distinct from old.ai_enabled then
    insert into public.lead_eventos (lead_id, tipo, descricao, valor_anterior, valor_novo, feito_por)
    values (new.id, 'ia', case when new.ai_enabled then 'IA ativada' else 'IA pausada' end, old.ai_enabled::text, new.ai_enabled::text, quem);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_registrar_evento_lead_ins on public.leads;
create trigger trg_registrar_evento_lead_ins
  after insert on public.leads
  for each row execute function public.registrar_evento_lead();

drop trigger if exists trg_registrar_evento_lead_upd on public.leads;
create trigger trg_registrar_evento_lead_upd
  after update of status, temperatura, responsavel_id, ai_enabled on public.leads
  for each row execute function public.registrar_evento_lead();
