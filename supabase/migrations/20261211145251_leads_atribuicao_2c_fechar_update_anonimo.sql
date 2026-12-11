-- PASSO 2c — fechar a política de UPDATE anônimo em leads. Aplicado em 11/12/2026 com "autorizo" da Adriana.
-- Auditoria: o anônimo hoje atualiza 0 linhas, mas a política "true" era uma bomba-relógio: se um dia alguém liberar
-- leitura anônima de leads, qualquer pessoa com a chave pública poderia alterar qualquer lead.
-- O site não usa esse update (toda alteração de lead no código está no painel, logado).
drop policy if exists allow_anon_update_leads on public.leads;
-- ROLLBACK:
-- create policy allow_anon_update_leads on public.leads for update to anon using (true) with check (true);
