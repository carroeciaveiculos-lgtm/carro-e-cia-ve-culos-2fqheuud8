-- 07/12/2026 — Fase 1 do plano de paridade com a Skalo (docs/plano-paridade-skalo.md).
-- Registro de cada aviso de lead de portal já tratado (e-mail, lead do NaPista pela API, aviso do
-- Mercado Livre). A chave única impede criar o mesmo lead duas vezes quando o aviso chega de novo.
-- Guarda só a chave, a origem, o resultado e o lead criado: nenhum dado do cliente.
--
-- ORDEM: aplicar ANTES do deploy de ml-webhook, portais-email-leads e napista-leads-sync (as três
-- gravam aqui).
-- Rollback: drop table public.portal_leads_recebidos;  (as functions passam a registrar erro)

create table if not exists public.portal_leads_recebidos (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  origem text not null,
  status text not null default 'processando'
    check (status in ('processando', 'novo', 'reaproveitado', 'erro')),
  lead_id uuid references public.leads(id) on delete set null,
  erro text,
  created_at timestamptz not null default now()
);

create index if not exists portal_leads_recebidos_origem_criado_idx
  on public.portal_leads_recebidos (origem, created_at desc);

-- Só as Edge Functions (service role) leem e gravam. Sem policy = nenhum acesso pelo navegador.
alter table public.portal_leads_recebidos enable row level security;

comment on table public.portal_leads_recebidos is
  'Avisos de lead de portal já tratados (chave única). Escrita só pelas Edge Functions de leads de portal.';
