-- 16/12/2026 — INCIDENTE LGPD (achado ao preparar o compartilhamento de veículo do estoque).
--
-- A política "Enable read access for all users" (SELECT, papel public, condição true) deixava
-- QUALQUER pessoa com a chave pública do site (que está no código do site) ler TODOS os
-- veículos, inclusive vendidos/rascunho/ocultos, com todas as colunas — CPF, RG, nome da mãe,
-- endereço e telefones do proprietário, placa, chassi e Renavam. Políticas de SELECT se somam
-- (OR), então ela anulava a regra certa, allow_anon_select_veiculos, que já limita o público aos
-- veículos disponíveis e exibidos no site.
--
-- Esta migration só remove a política aberta. O site público continua funcionando porque toda
-- leitura dele já filtra status = 'disponivel'. O painel não muda: quem está logado segue
-- coberto por allow_auth_all_veiculos / "Allow authenticated select".
--
-- Para desfazer (não recomendado):
--   create policy "Enable read access for all users" on public.veiculos for select using (true);

drop policy if exists "Enable read access for all users" on public.veiculos;
