-- Central de Ajuda (09/12/2026): campos da ficha do lead. Só insere em ajuda_conteudos (idempotente por título).
-- Escrito a partir do código; sem teste logado na tela. Plano de volta:
--   delete from public.ajuda_conteudos where titulo = 'Preencher telefone secundário, Instagram e CPF na ficha do lead';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Preencher telefone secundário, Instagram e CPF na ficha do lead',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm) → abrir o lead → painel da direita → Dados do lead',
  'operacional',
  $t$O bloco "Dados do lead" do painel da direita, com os campos Nome, CPF, Telefone, Telefone secundário, Instagram, E-mail, Canal de origem, Etapa e Responsável. Cada campo de texto salva sozinho quando você clica fora dele.$t$,
  $t$Guardar no próprio lead outro jeito de falar com o cliente e os dados para proposta e financiamento.$t$,
  $t$Quando o cliente passar outro número, o @ do Instagram ou o CPF durante o atendimento.$t$,
  $t$1. Abra Vendas → Leads (CRM) e clique no cartão do lead.
2. No painel da direita, no bloco "Dados do lead", clique no campo e digite. O CPF ganha pontos e traço sozinho.
3. Clique fora do campo para salvar. Para apagar, deixe o campo vazio e clique fora.
4. O telefone secundário e o Instagram são só anotação: o sistema ainda não envia mensagem nem busca conversa por eles. A conversa continua pelo telefone principal.
5. Atenção: o campo "Telefone" principal é o que a Clara e o WhatsApp usam. Troque-o só se o número estiver errado.$t$,
  $t$Lead cadastrado no CRM.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Preencher telefone secundário, Instagram e CPF na ficha do lead');
