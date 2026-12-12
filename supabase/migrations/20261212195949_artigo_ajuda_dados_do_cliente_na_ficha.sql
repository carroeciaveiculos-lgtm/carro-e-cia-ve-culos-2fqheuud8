-- Central de Ajuda (12/12/2026): bloco "Dados do cliente" na ficha do lead (Fase 1 de docs/plano-aba-dados-do-cliente.md).
-- Só insere uma linha em ajuda_conteudos (idempotente por título). Escrito a partir do código; SEM teste com documento de cliente real.
-- Plano de volta: delete from public.ajuda_conteudos where titulo = 'Dados do cliente na ficha do lead: documentos e resumo da IA';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Dados do cliente na ficha do lead: documentos e resumo da IA',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm), ficha do lead (painel da direita), bloco "Dados do cliente"',
  'operacional',
  $t$Um bloco na ficha do lead chamado "Dados do cliente". Ele reúne em um lugar só dois itens: a lista de todos os documentos e fotos que o cliente mandou pelo WhatsApp e o resumo da conversa feito pela IA. Nome, telefone, e-mail e CPF continuam no bloco de dados do lead, logo acima.$t$,
  $t$Ver a documentação do cliente (CNH, comprovante de renda, documento do veículo para consignação) sem procurar no meio da conversa, e entender em poucas linhas em que pé está o atendimento antes de assumir um lead.$t$,
  $t$Ao assumir um lead de outra pessoa, ao analisar financiamento ou consignação e ao conferir se o cliente já mandou o que foi pedido.$t$,
  $t$1. Abra Vendas → Leads (CRM) e clique no lead. Na ficha da direita, role até o bloco "Dados do cliente".
2. Em "Documentos enviados" aparecem os arquivos do cliente, do mais novo para o mais antigo, com tipo, tamanho e data. Se não houver nenhum, o bloco diz "Nenhum documento enviado pelo cliente neste lead".
3. Clique em "Abrir" (ou na miniatura da foto). O link vale só 5 minutos; depois é só clicar de novo.
4. Os arquivos não passam por antivírus: abra PDF e Word só se confiar no cliente.
5. Em "Resumo da conversa (IA)", clique em "Gerar resumo" (ou "Atualizar resumo" se já houver). A IA lê a conversa e escreve poucas linhas: interesse, pagamento, situação, dúvidas e próximo passo. Isso gasta IA, por isso só roda quando você clica.
6. Quem enxerga o quê: qualquer colaborador logado vê os dados do lead que tem acesso. O operador só abre os leads atribuídos a ele; admin e gerente veem todos.
7. Privacidade: CNH e comprovante de renda são dados pessoais sensíveis. Não baixe sem necessidade e não repasse fora da equipe. Hoje não há prazo para apagar os documentos.$t$,
  $t$O cliente precisa ter mandado o arquivo pelo WhatsApp da loja depois de 12/12/2026 (antes disso o sistema não guardava). Você precisa estar logado e ter acesso ao lead.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Dados do cliente na ficha do lead: documentos e resumo da IA');
