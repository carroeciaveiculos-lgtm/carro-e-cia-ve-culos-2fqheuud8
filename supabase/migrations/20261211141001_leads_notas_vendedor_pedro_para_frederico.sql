-- 11/12/2026: nas notas importadas do Skalo, "vendedor: Pedro Cardoso" passa a "vendedor: Frederico Tibery".
-- Escopo: so os 160 leads ja reatribuidos (leads_responsavel_backup_20261211). Nao mexe em mais nada do texto.
create table public.leads_notas_backup_20261211 as
  select id as lead_id, notas_internas, now() as salvo_em
  from public.leads
  where notas_internas like '%vendedor: Pedro Cardoso%'
    and id in (select lead_id from public.leads_responsavel_backup_20261211);

alter table public.leads_notas_backup_20261211 enable row level security;
-- sem policy: so service role / admin do banco le

update public.leads l
   set notas_internas = replace(l.notas_internas, 'vendedor: Pedro Cardoso', 'vendedor: Frederico Tibery')
  from public.leads_notas_backup_20261211 b
 where l.id = b.lead_id;

-- ROLLBACK (se precisar):
-- update public.leads l set notas_internas = b.notas_internas
--   from public.leads_notas_backup_20261211 b where l.id = b.lead_id;
