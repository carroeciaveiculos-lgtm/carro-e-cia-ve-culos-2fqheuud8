-- Preparação da integração de estoque com a OLX (08/12/2026). Ver docs/olx-integracao.md.
-- Só cria tabelas VAZIAS. Nada é enviado à OLX por esta migration.
--
-- Segurança: o token da OLX fica numa tabela SEM nenhuma policy (RLS ligado) — só a
-- service role (Edge Functions) lê ou escreve. Ao contrário de ml_credentials, o painel
-- nunca consegue ler o token; consulta o estado ("conectado ou não") pela função olx-auth.

-- 1) Credenciais OAuth (uma única linha) + o "state" temporário do login
create table if not exists public.olx_credenciais (
  id smallint primary key default 1 check (id = 1),
  access_token text,
  conectado_em timestamptz,
  oauth_state text,
  oauth_state_expira timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.olx_credenciais enable row level security;
revoke all on public.olx_credenciais from anon, authenticated;

-- 2) Ligação veículo <-> anúncio na OLX. O `id` (número curto) é o que vai à OLX como id do
-- anúncio: a OLX aceita no máximo 19 caracteres e o UUID do veículo tem 36.
create table if not exists public.olx_anuncios (
  id bigint generated always as identity primary key,
  veiculo_id uuid not null unique references public.veiculos(id) on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente', 'enviado', 'aceito', 'recusado', 'erro', 'removido')),
  import_token text,
  import_token_em timestamptz,
  list_id text,
  erro text,
  ultima_sincronizacao timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.olx_anuncios enable row level security;
create policy olx_anuncios_select_autenticado
  on public.olx_anuncios for select to authenticated using (true);
-- Escrita só pela service role (Edge Functions): sem policy de insert/update/delete.

-- 3) Catálogo de marcas, modelos e versões da OLX (IDs próprios da OLX)
create table if not exists public.olx_catalogo (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('marca', 'modelo', 'versao')),
  id_olx text not null,
  id_pai text not null default '',
  nome text not null,
  atualizado_em timestamptz not null default now(),
  unique (tipo, id_olx, id_pai)
);
alter table public.olx_catalogo enable row level security;
create policy olx_catalogo_select_autenticado
  on public.olx_catalogo for select to authenticated using (true);
