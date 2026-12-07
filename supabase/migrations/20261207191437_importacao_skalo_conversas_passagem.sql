-- Tabela de passagem para importar as conversas ativas do Skalo (07/12/2026).
-- Mesmo desenho da importacao_skalo_leads: tudo em texto, RLS ligada e sem nenhuma
-- política, sem acesso de anon/authenticated. Só o painel e o service role leem.
-- O CSV é subido pelo Table Editor do Supabase (os dados não passam pelo chat).
-- Uma linha por mensagem. `remetente` já vem mapeado para os valores de
-- conversation_history.sender (client, bot, human, internal_note).
-- Apagada no fim da importação (migration de remoção separada).

create table if not exists public.importacao_skalo_conversas (
  linha bigint generated always as identity primary key,
  conversa_id text,
  telefone text,
  msg_id text,
  remetente text,
  texto text,
  enviada_em text,
  importado_em timestamptz not null default now()
);

alter table public.importacao_skalo_conversas enable row level security;
revoke all on public.importacao_skalo_conversas from anon, authenticated;
