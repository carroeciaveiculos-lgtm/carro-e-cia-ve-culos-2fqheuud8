-- Backup diário (17/12/2026): histórico de cada cópia do sistema.
-- A cópia em si (banco + arquivos do Storage, criptografada) fica numa pasta
-- PRIVADA do Cloudflare R2; aqui só ficam data, tamanho, situação e o nome do
-- arquivo. Nenhum dado de cliente entra nesta tabela.
-- Ver docs/backup-diario.md.

create table if not exists public.backups_execucoes (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  concluido_em timestamptz,
  origem text not null check (origem in ('agendado', 'botao', 'manual')),
  ensaio boolean not null default false,
  status text not null default 'solicitado'
    check (status in ('solicitado', 'rodando', 'ok', 'erro')),
  solicitado_por uuid references auth.users (id) on delete set null,
  arquivo_chave text,
  tamanho_bytes bigint,
  sha256 text,
  arquivos_storage integer,
  email_status text,
  erro text
);

create index if not exists backups_execucoes_criado_em_idx
  on public.backups_execucoes (criado_em desc);

alter table public.backups_execucoes enable row level security;

-- Só administrador e gerente veem o histórico. Ninguém do painel grava:
-- quem grava é a função backup-aviso / backup-agora, com a chave de serviço.
drop policy if exists backups_execucoes_select_gestao on public.backups_execucoes;
create policy backups_execucoes_select_gestao
  on public.backups_execucoes
  for select
  to authenticated
  using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));

revoke all on public.backups_execucoes from anon;
revoke insert, update, delete on public.backups_execucoes from authenticated;
