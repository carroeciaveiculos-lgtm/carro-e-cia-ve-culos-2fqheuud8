-- 11/12/2026: leads do ex-colaborador Pedro Cardoso passam a ter Frederico Tibery como responsavel.
-- Backup para desfazer: tabela leads_responsavel_backup_20261211.
create table public.leads_responsavel_backup_20261211 as
  select id as lead_id, responsavel_id, now() as salvo_em
  from public.leads
  where responsavel_id = '13276ad0-5aa6-4f37-bf30-5c408af43fac';

alter table public.leads_responsavel_backup_20261211 enable row level security;
-- sem policy: so o service role / admin do banco le

update public.leads
   set responsavel_id = '27a52f07-36bd-4264-b61b-d392c8c2094b'
 where id in (select lead_id from public.leads_responsavel_backup_20261211);

-- ROLLBACK (se precisar):
-- update public.leads l set responsavel_id = b.responsavel_id
--   from public.leads_responsavel_backup_20261211 b where l.id = b.lead_id;
