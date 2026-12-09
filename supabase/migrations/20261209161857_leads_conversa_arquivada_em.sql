-- Arquivar conversa (09/12/2026): marca em leads de quando a conversa foi arquivada.
-- Só ACRESCENTA uma coluna opcional; mensagens e dados existentes não mudam.
-- A conversa volta sozinha para a lista quando chega mensagem mais nova que esta data (regra na tela).
--
-- PLANO DE VOLTA: alter table public.leads drop column if exists conversa_arquivada_em;

alter table public.leads add column if not exists conversa_arquivada_em timestamptz;
