-- 11/12/2026, autorizado pela Adriana: Frederico assume os 2 leads quentes sem dono
-- (finais de telefone 9758 e 6099, ambos de WhatsApp).
-- Ja aplicada no banco como 20261211164916; este arquivo registra o que rodou.
--
-- Rollback:
--   update public.leads l set responsavel_id = b.responsavel_id
--     from public.leads_responsavel_backup_20261211b b
--    where b.id = l.id and l.responsavel_id = '27a52f07-36bd-4264-b61b-d392c8c2094b';

create table if not exists public.leads_responsavel_backup_20261211b as
  select id, responsavel_id from public.leads
  where id in ('72af67d6-7f54-48a1-900e-3838ff01db36','2e5db535-df78-484a-afd4-299d40748ffa');
alter table public.leads_responsavel_backup_20261211b enable row level security;

update public.leads
   set responsavel_id = '27a52f07-36bd-4264-b61b-d392c8c2094b'
 where id in ('72af67d6-7f54-48a1-900e-3838ff01db36','2e5db535-df78-484a-afd4-299d40748ffa')
   and responsavel_id is null;
