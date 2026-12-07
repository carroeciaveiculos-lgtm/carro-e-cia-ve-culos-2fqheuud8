-- Fim da importação das conversas ativas do Skalo (07/12/2026, autorizado pela Adriana).
-- As 1.169 mensagens que casaram com um lead já estão em conversation_history
-- (wamid 'skalo:<id>'). As 24 mensagens de 2 conversas sem lead foram descartadas
-- (opção a): devem voltar no pedido de exportação completa ao Skalo.
drop table if exists public.importacao_skalo_conversas;
