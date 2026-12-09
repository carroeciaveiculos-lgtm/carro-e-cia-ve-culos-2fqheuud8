-- Ficha do lead (09/12/2026): 2º telefone e Instagram, como no Skalo.
-- Só ACRESCENTA duas colunas opcionais em leads; nenhuma linha nem coluna existente muda.
-- Policies de leads já cobrem colunas novas (RLS é por linha).
--
-- PLANO DE VOLTA (perde só o que foi digitado nesses dois campos depois desta migration):
--   alter table public.leads drop column if exists telefone_secundario, drop column if exists instagram;

alter table public.leads
  add column if not exists telefone_secundario text,
  add column if not exists instagram text;

alter table public.leads
  drop constraint if exists leads_telefone_secundario_tamanho,
  add constraint leads_telefone_secundario_tamanho check (telefone_secundario is null or char_length(telefone_secundario) <= 30),
  drop constraint if exists leads_instagram_tamanho,
  add constraint leads_instagram_tamanho check (instagram is null or char_length(instagram) <= 100);
