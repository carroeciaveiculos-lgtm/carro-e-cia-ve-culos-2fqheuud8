-- Tabela de passagem da importação dos leads do Skalo (07/12/2026). Temporária: é apagada
-- depois da carga em `leads`. RLS ligada e SEM política: ninguém lê pelo site nem pelo app,
-- só o serviço e o painel do Supabase. Colunas em texto, iguais ao CSV preparado.
create table public.importacao_skalo_leads (
  linha bigint generated always as identity primary key,
  nome text, email text, telefone text, cpf text, endereco text,
  marca text, modelo text, ano text, tipo_interesse text, origem text,
  prioridade text, canal text, etapa text, orcamento text, valor_lead text,
  data_agendamento text, status_agendamento text, data_visita text, tags text,
  responsavel text, metodo_pagamento text, status_entrega text, motivo_perda text,
  notas text, data_criacao text,
  importado_em timestamptz not null default now()
);
alter table public.importacao_skalo_leads enable row level security;
revoke all on public.importacao_skalo_leads from anon, authenticated;
comment on table public.importacao_skalo_leads is
  'Passagem temporária da importação do Skalo (07/12/2026). Apagar depois da carga.';
