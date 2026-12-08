-- Pedido da Adriana em 07/12/2026: apagar a cópia dos leads feita antes da importação do Skalo
-- (2ª cópia de dados pessoais, LGPD/minimização). Verificado antes: 157 linhas, sem FK, sem função
-- e sem objeto dependente. Já aplicada no banco como 20261208010450 (arquivo criado depois).
drop table if exists public.leads_backup_20261207;
