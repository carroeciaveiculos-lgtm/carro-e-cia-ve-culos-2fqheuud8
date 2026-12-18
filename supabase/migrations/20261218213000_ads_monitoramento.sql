-- 18/12/2026 (Dryka: "sim, começar a Fase 2 do monitoramento de campanhas"): tabelas da aba
-- Monitoramento de Campanhas (Anúncios > Monitoramento). Guardam SÓ números de anúncio da Meta
-- (gasto, impressões, cliques, conversas iniciadas) e a imagem do criativo. NENHUM dado de cliente.
-- Quem escreve: a Edge Function ads-monitoramento-sync (service role). Quem lê: funcionário ativo.
-- Plano de volta: drop table public.ads_publico_diario, public.ads_desempenho_diario, public.ads_criativos;

create table if not exists public.ads_criativos (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null default 'meta' check (plataforma in ('meta', 'google')),
  anuncio_id text not null,
  nome text,
  campanha_id text,
  campanha_nome text,
  conjunto_id text,
  conjunto_nome text,
  formato text check (formato in ('imagem', 'carrossel', 'video', 'outro')),
  titulo text,
  texto text,
  imagem_url text,
  status text,
  etiquetas jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (plataforma, anuncio_id)
);

create table if not exists public.ads_desempenho_diario (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null default 'meta' check (plataforma in ('meta', 'google')),
  anuncio_id text not null,
  data date not null,
  gasto numeric(12, 2) not null default 0,
  impressoes integer not null default 0,
  alcance integer not null default 0,
  cliques integer not null default 0,
  conversas integer not null default 0,
  atualizado_em timestamptz not null default now(),
  unique (plataforma, anuncio_id, data)
);
create index if not exists ads_desempenho_diario_data_idx on public.ads_desempenho_diario (data);

-- Público da conta inteira por dia: idade x sexo e posicionamento (Feed, Stories, Reels...).
create table if not exists public.ads_publico_diario (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null default 'meta' check (plataforma in ('meta', 'google')),
  data date not null,
  dimensao text not null check (dimensao in ('idade_sexo', 'posicionamento')),
  chave text not null,
  gasto numeric(12, 2) not null default 0,
  impressoes integer not null default 0,
  cliques integer not null default 0,
  conversas integer not null default 0,
  atualizado_em timestamptz not null default now(),
  unique (plataforma, data, dimensao, chave)
);
create index if not exists ads_publico_diario_data_idx on public.ads_publico_diario (data);

alter table public.ads_criativos enable row level security;
alter table public.ads_desempenho_diario enable row level security;
alter table public.ads_publico_diario enable row level security;

-- Só leitura para a equipe logada; gravação apenas pela service role (que ignora RLS).
drop policy if exists ads_criativos_leitura_equipe on public.ads_criativos;
create policy ads_criativos_leitura_equipe on public.ads_criativos
  for select to authenticated using ((select public.eh_funcionario_ativo()));

drop policy if exists ads_desempenho_leitura_equipe on public.ads_desempenho_diario;
create policy ads_desempenho_leitura_equipe on public.ads_desempenho_diario
  for select to authenticated using ((select public.eh_funcionario_ativo()));

drop policy if exists ads_publico_leitura_equipe on public.ads_publico_diario;
create policy ads_publico_leitura_equipe on public.ads_publico_diario
  for select to authenticated using ((select public.eh_funcionario_ativo()));

-- Visitante (anon) não lê nada.
revoke all on public.ads_criativos, public.ads_desempenho_diario, public.ads_publico_diario from anon;
