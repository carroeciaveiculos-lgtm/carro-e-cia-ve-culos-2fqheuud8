-- 22/12/2026: artigo da Central de Ajuda do Kanban "Compra e Venda" (tela da migration 20261222211926).
insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Ligar quem quer comprar a quem quer vender (Compra e Venda)',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Compra e Venda',
  'Menu lateral → Vendas → Compra e Venda (/admin/compra-venda)',
  'operacional',
  $t$Um quadro com duas colunas, "Quem quer comprar" e "Quem quer vender". O sistema compara os dois lados e mostra os pares. O carro de quem vende continua com o dono e não entra no Estoque nem nos portais.$t$,
  $t$Aproveitar o cliente que procura um carro que a loja não tem e o cliente que quer vender, mas não pode deixar o carro na loja. A loja intermedeia e recebe a comissão.$t$,
  $t$Quando o cliente procura um carro que não está no estoque, ou quando o dono quer vender e precisa continuar usando o carro.$t$,
  $t$1. Abra Vendas → Compra e Venda e clique em "Criar lead". Escolha "Quer comprar" ou "Quer vender".
2. Preencha telefone, nome e canal de origem. Se o telefone já for de um lead seu, clique em "Usar o lead que já existe". Se for de outro vendedor, peça ao gerente para transferir.
3. Quer comprar: marca, modelo, a partir de que ano e valor máximo.
4. Quer vender: marca, modelo, ano, quilometragem, quanto o dono quer receber e a comissão da loja (de 10% a 15%). O sistema mostra o preço para o comprador. Exemplo: dono quer R$ 80.000,00 e a comissão é de 10%, o preço fica em R$ 88.888,89.
5. Faça ao cliente a pergunta que aparece na tela e, se ele disser sim, ligue a autorização e informe como ele autorizou. Sem autorização o card fica salvo, mas não entra na busca de pares. Ela vale 90 dias.
6. Se o cliente quer trocar, ligue "Ele também quer vender o carro dele" (ou "comprar outro carro"). Ele aparece nas duas colunas.
7. Card com borda vermelha tem par forte: mesmo modelo, ano dentro do pedido e preço dentro do valor máximo. "Par possível" pede conferência: modelo parecido, preço até 10% acima ou alguma informação faltando.
8. Clique no card para ver o par. Se houver carro parecido no estoque da loja, ele aparece primeiro: ofereça esse antes.
9. Se o outro cliente for de um colega, a tela mostra o nome do colega. Combine com ele.
10. Registre cada passo em "Registrar andamento". "Não serve" pede o motivo e tira o par da lista. "Vendido" tira os dois cards do quadro; o registro da venda é feito em Leads (CRM).
11. Não passe o nome nem o telefone de um cliente ao outro sem ele autorizar na hora.
12. Se o cliente desistir da autorização, abra o card e clique em "Cliente cancelou". Para retirar o card, use "Tirar do quadro": o lead continua no CRM.
Nenhuma mensagem vai para o cliente por esta tela.$t$,
  $t$Usuário com acesso ao setor Vendas. O vendedor vê o nome dos próprios clientes; administrador e gerente veem todos.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Ligar quem quer comprar a quem quer vender (Compra e Venda)');

-- ROLLBACK
--   delete from public.ajuda_conteudos where titulo = 'Ligar quem quer comprar a quem quer vender (Compra e Venda)';
