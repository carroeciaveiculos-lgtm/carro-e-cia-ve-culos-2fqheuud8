-- Central de Ajuda (18/12/2026): gerar o termo de entrada (check-list) e o termo de entrega do veículo.
-- Só insere uma linha em ajuda_conteudos (idempotente por título). Escrito a partir do código; SEM teste com cliente real.
-- Plano de volta: delete from public.ajuda_conteudos where titulo = 'Termo de entrada e termo de entrega do veículo';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Termo de entrada e termo de entrega do veículo',
  '3a89f0ba-cc00-4df1-b82c-bcbc0c7b2596',
  'Documentos',
  'Menu lateral → Modelos de Documentos (/admin/modelos-documentos), quadro "Gerar documento"',
  'operacional',
  $t$Dois documentos em nome da LGA COMERCIO DE VEICULOS LTDA (Carro e Cia Motors). O Termo de Entrada e Check-list registra como o carro chegou à loja (quilometragem, combustível, check-list item a item, avarias e itens entregues) e é o Anexo I da consignação. O Termo de Entrega registra a saída do carro: para o comprador na venda ou de volta para o dono no fim da consignação.$t$,
  $t$Deixar por escrito, com assinatura, o estado do carro em cada passagem de mão. Se depois aparecer um risco ou faltar uma chave, o termo mostra quem estava com o carro e em que estado ele estava.$t$,
  $t$Termo de entrada: no dia em que o carro chega para consignação (ou na compra/troca), antes de anunciar. Termo de entrega: no momento em que o carro sai da loja, na venda ou na devolução ao dono.$t$,
  $t$1. Abra Modelos de Documentos e vá ao quadro de gerar documento.
2. Em "Tipo de documento" escolha "Termo de Entrada e Check-list do Veículo" ou "Termo de Entrega do Veículo".
3. Escolha o veículo do estoque (obrigatório). Nome, CPF, e-mail, telefone, RG e endereço do proprietário cadastrado no veículo entram sozinhos; confira e corrija se precisar.
4. No termo de entrega por venda, troque os dados pelos do comprador (o aviso amarelo lembra disso) e escolha o motivo da entrega.
5. Olhe o carro junto com o cliente e preencha: quilometragem do painel, nível de combustível e cada item do check-list como OK, Obs. (descreva o que viu) ou N/A.
6. Anote as avarias que já existem citando o número da foto, marque os itens entregues (chaves, manual, macaco...) e escreva observações se houver.
7. Tire as fotos do carro nesse momento (frente, traseira, laterais, painel, interior, pneus e cada avaria) e guarde-as: o termo diz que elas fazem parte dele.
8. Clique em "Gerar Documento". O sistema cria o PDF com número próprio (CTR-...). Use "Baixar PDF" para imprimir e assinar no papel, ou o botão de assinatura para mandar o link ao cliente.
9. Se errou algum dado, gere de novo: sai um documento novo com outro número. Use só o correto.$t$,
  $t$O veículo precisa estar cadastrado no estoque, de preferência com os dados do proprietário preenchidos. Você precisa estar logado no painel. Os textos são minutas e ainda passam pela revisão dos advogados da loja.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Termo de entrada e termo de entrega do veículo');
