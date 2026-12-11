-- 11/12/2026, autorizado pela Adriana: Frederico assume os leads ativos sem dono ate o Roberto voltar de ferias.
-- Ja aplicada no banco como 20261211180556 (67 leads); este arquivo registra o que rodou.
--
-- Rollback:
--   update public.leads l set responsavel_id = null
--     from public.leads_responsavel_backup_20261211c b
--    where b.id = l.id and l.responsavel_id = '27a52f07-36bd-4264-b61b-d392c8c2094b';

create table if not exists public.leads_responsavel_backup_20261211c as
  select id, responsavel_id from public.leads
  where responsavel_id is null and status not in ('fechado','perdido');
alter table public.leads_responsavel_backup_20261211c enable row level security;

update public.leads
   set responsavel_id = '27a52f07-36bd-4264-b61b-d392c8c2094b'
 where id in (select id from public.leads_responsavel_backup_20261211c)
   and responsavel_id is null;
