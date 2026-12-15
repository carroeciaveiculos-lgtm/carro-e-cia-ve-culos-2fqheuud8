-- 15/12/2026 - "Batimento" de cada robô de portal (pedido da Dryka: "cuide para que nada fique parado").
-- Os robôs do Mercado Livre, Webmotors e NaPista rodam a cada 10 min, mas só escrevem no sync_log
-- quando há anúncio para mexer; a OLX nem escrevia no sync_log. O painel inicial lia só o sync_log
-- e acusava "parado" com o robô funcionando. Aqui cada robô anota, a cada rodada, que rodou
-- (uma linha por portal, sobrescrita: não cresce). O painel passa a usar a última rodada.
-- Sem dado de cliente: só portal, hora, ok/erro e um texto técnico curto.
-- Rollback: drop table public.integracao_batimentos;

create table if not exists public.integracao_batimentos (
  plataforma_id uuid primary key references public.plataformas(id) on delete cascade,
  ultima_execucao timestamptz not null default now(),
  resultado text not null check (resultado in ('ok', 'erro')),
  detalhe text,
  -- De quanto em quanto tempo o robô deveria rodar; o painel acusa "parado" após 3x isso.
  intervalo_esperado_min integer not null default 10 check (intervalo_esperado_min > 0)
);

alter table public.integracao_batimentos enable row level security;

-- Leitura para quem está logado no painel (mesma regra do sync_log). Escrita só pelas functions
-- (service role ignora RLS): nenhuma policy de insert/update/delete de propósito.
drop policy if exists integracao_batimentos_select_auth on public.integracao_batimentos;
create policy integracao_batimentos_select_auth on public.integracao_batimentos
  for select to authenticated using (true);

comment on table public.integracao_batimentos is
  'Última rodada de cada robô de portal (ml-sync, wm-sync, napista-sync a cada 10 min; olx-sync conferência diária). Uma linha por portal.';
