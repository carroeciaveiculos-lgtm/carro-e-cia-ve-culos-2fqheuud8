-- Cópia de segurança antes de juntar leads duplicados (autorizado pela Adriana em 13/12/2026).
-- Guarda as linhas inteiras em jsonb. RLS ligada e sem política: só o service role lê.
-- Aplicada em produção pelo MCP em 13/12/2026 (versão 20261213123446). Os dados do
-- backup foram copiados à parte (não ficam neste arquivo, que é público).
create table if not exists public.leads_juntar_backup_20261213 (
  id bigserial primary key,
  tabela text not null,
  linha_id text not null,
  dados jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.leads_juntar_backup_20261213 enable row level security;
revoke all on public.leads_juntar_backup_20261213 from anon, authenticated;
comment on table public.leads_juntar_backup_20261213 is 'Backup de 13/12/2026 antes de juntar 3 pares de leads duplicados (ML/OLX). Apagar só com autorização da Adriana.';
