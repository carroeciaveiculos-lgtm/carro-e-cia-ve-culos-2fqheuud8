-- 08/12/2026: corrige o caminho dos 2 artigos de Leads criados em 20261209005146.
-- A tela real é Vendas → Leads (CRM), rota /admin/crm (AdminLayout.tsx e App.tsx), não /admin/leads.
update public.ajuda_conteudos
set caminho = replace(caminho, 'Leads (/admin/leads)', 'Leads (CRM) (/admin/crm)'),
    como_utilizar = replace(replace(como_utilizar, 'Abra Vendas → Leads.', 'Abra Vendas → Leads (CRM).'), 'Abra Vendas → Leads e clique', 'Abra Vendas → Leads (CRM) e clique'),
    updated_at = now()
where titulo in ('Entender a nota e a temperatura do lead (frio, morno, quente)', 'Gerar o Resumo com IA de um lead');
