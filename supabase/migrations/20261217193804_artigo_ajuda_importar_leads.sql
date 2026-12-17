-- Central de Ajuda (17/12/2026): artigo do botão "Importar" da tela Leads e do modelo de planilha
-- (o mesmo da exportação em Relatórios → Leads). Só texto. Pode rodar de novo sem duplicar.

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Importar leads de uma planilha',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm), botão "Importar" na barra de cima (computador)',
  $t$O botão "Importar" coloca no CRM uma lista de leads que está numa planilha, uma linha por lead. O modelo é o mesmo da exportação de leads (Relatórios → Leads → Exportar CSV), então uma planilha exportada pode ser importada de volta.$t$,
  $t$Trazer para o CRM leads que estão fora dele (lista de outro sistema, planilha antiga, lista de feirão), sem digitar um por um e sem criar lead repetido.$t$,
  $t$Quando houver uma lista de clientes em planilha. Não serve para backup do sistema.$t$,
  $t$1. Na tela Leads, clique em "Importar".
2. Clique em "Baixar modelo". Abra no Excel ou no Google Planilhas e preencha uma linha por lead. Apague a linha de exemplo (se esquecer, o sistema ignora ela).
Colunas: Nome e Telefone (com DDD) são obrigatórias. As outras são opcionais: E-mail, Etapa (Lead, Em Contato, Agendamentos, Visitas, Vendas ou Perdido; vazio = Lead), Origem (ex.: OLX, Webmotors, Facebook Ads), Vendedor (nome igual ao do cadastro de usuários), Veículo de interesse, Temperatura (Frio, Morno ou Quente), Motivo da perda, Data de entrada (dd/mm/aaaa) e Observações.
3. Salve como CSV (Excel: Arquivo → Salvar como → CSV; Google Planilhas: Arquivo → Fazer download → CSV).
4. Volte ao "Importar" e clique em "Escolher arquivo CSV". O sistema confere tudo ANTES de gravar e mostra quantos leads vão entrar e quais linhas ficam de fora, com o motivo (telefone inválido, telefone repetido na planilha, número que já existe no CRM, etapa ou data errada).
5. Confira e clique em "Importar N leads". Pronto: os leads aparecem no Kanban.
Importante: o lead importado entra com a Clara desligada. Nenhuma mensagem é enviada ao cliente e a equipe não recebe aviso de lead novo. Para a Clara atender um deles, ligue a IA na conversa desse lead. Número que já existe no CRM não é duplicado nem alterado. Limite: 2.000 linhas por arquivo.$t$,
  $t$Cargo administrador ou gerente (o botão não aparece para os outros cargos). Arquivo em CSV.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Importar leads de uma planilha'
);
