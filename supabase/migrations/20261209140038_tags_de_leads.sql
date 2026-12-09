-- Tags de leads (09/12/2026): etiquetas coloridas no card do Kanban, na ficha e no filtro,
-- como no Skalo. Duas tabelas novas; NENHUMA tabela existente é alterada.
--
-- Regra de acesso igual à da tabela leads (allow_auth_all_leads): quem está logado no painel
-- lê e grava. Anônimo (site público) não tem acesso nenhum.
--
-- PLANO DE VOLTA (só apaga o que esta migration criou; nenhum dado de lead é perdido):
--   drop table if exists public.lead_tags;
--   drop table if exists public.tags;

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 1 and 40),
  -- chave da paleta usada na tela (não é código de cor livre, para não aceitar lixo)
  cor text not null default 'azul'
    check (cor in ('cinza', 'azul', 'verde', 'amarelo', 'laranja', 'vermelho', 'roxo', 'rosa')),
  created_at timestamptz not null default now()
);

-- Nome único sem diferenciar maiúscula/minúscula nem espaços nas pontas.
create unique index if not exists tags_nome_unico on public.tags (lower(btrim(nome)));

create table if not exists public.lead_tags (
  lead_id uuid not null references public.leads(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (lead_id, tag_id)
);

create index if not exists lead_tags_tag_idx on public.lead_tags (tag_id);

alter table public.tags enable row level security;
alter table public.lead_tags enable row level security;

drop policy if exists allow_auth_all_tags on public.tags;
create policy allow_auth_all_tags on public.tags
  for all to authenticated using (true) with check (true);

drop policy if exists allow_auth_all_lead_tags on public.lead_tags;
create policy allow_auth_all_lead_tags on public.lead_tags
  for all to authenticated using (true) with check (true);
