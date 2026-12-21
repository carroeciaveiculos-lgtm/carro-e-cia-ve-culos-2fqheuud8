-- 21/12/2026: Central de Ajuda do registro de vendas e da conciliação. Pode rodar de novo sem duplicar.
insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Registrar a venda com valor e conciliar vendas sem lead',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Leads',
  'Leads (/admin/crm), Estoque (/admin/estoque) e tela inicial (/admin)',
  $t$A janela "Registrar venda", que guarda o carro, o valor negociado, a forma de pagamento, a troca e o lead que comprou. E a janela "Conciliar vendas", para completar as vendas antigas.$t$,
  $t$Saber quais contatos e anúncios viraram venda, e por quanto cada carro foi vendido de verdade.$t$,
  $t$Sempre que um carro for vendido. A conciliação é usada por administradores e gerentes quando há venda sem lead ou sem valor.$t$,
  $t$Registrar a venda pelo lead:
1. Clique em "Venda Fechada" na ficha, ou mude a etapa para Vendas, ou arraste o cartão para essa coluna.
2. Escolha o carro. Se ele nunca esteve no estoque (0 km intermediado, consórcio, seguro), clique em "O carro não é do nosso estoque" e escreva o que foi vendido.
3. Preencha o valor negociado e a forma de pagamento. O preço anunciado aparece só como referência. Embaixo do campo aparece o valor que o sistema entendeu: confira.
4. Se entrou carro na troca, escreva qual e por quanto.
5. Clique em "Confirmar venda". O carro sai do site e dos portais e o lead vai para Vendas. "Cancelar" não muda nada.

Registrar a venda pelo Estoque:
1. Na aba "Ativos", clique no botão verde "Marcar como Vendido". Abre a mesma janela, com o carro já escolhido.
2. Em "Quem comprou?", busque o lead por nome, telefone ou carro. Se o cliente não veio de um lead, escolha o motivo: Passou na loja, Indicação, Cliente antigo ou Outro motivo.
3. Preencha valor e pagamento e confirme.

Conciliar vendas (administradores e gerentes):
1. Na tela inicial (/admin), clique em "Conciliar vendas".
2. "Pendentes" mostra os carros vendidos que ainda não têm lead nem motivo. Clique num carro para abrir.
3. O sistema sugere leads que perguntaram pelo mesmo modelo. É só sugestão: confira o nome e a data antes de clicar. Dá para buscar qualquer outro lead.
4. Confira a data da venda, preencha o valor (se souber) e clique em "Salvar conciliação". O lead vai para Vendas com a data real, e a Meta não recebe aviso de compra.
5. Errou? Abra "Conciliadas", clique no carro, corrija e salve de novo.

Quem vê o valor: administradores e gerentes veem todas as vendas; o vendedor vê só as que ele registrou.
Se o cliente desistir, use "Desfazer Venda" no Estoque: o registro da venda é cancelado sozinho. Depois mude a etapa do lead.$t$,
  $t$Usuário ativo no painel. O vendedor só encontra na busca os leads que são dele. Escreva só o necessário: não coloque CPF nem endereço nos campos da venda.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Registrar a venda com valor e conciliar vendas sem lead');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Anotar o que o cliente quer, a cidade e o orçamento',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Leads',
  'Leads (/admin/crm) ou Conversas, painel do lead, quadro "Ficha de Negociação"',
  $t$Quatro campos da ficha: o que o cliente quer (compra, troca, venda ou consignação), cidade, faixa de orçamento e forma de pagamento.$t$,
  $t$Separar quem quer comprar de quem quer vender ou consignar, e saber de onde vêm e quanto pretendem gastar os clientes.$t$,
  $t$Quando o cliente contar uma dessas informações.$t$,
  $t$1. Abra o lead e vá até "Ficha de Negociação".
2. Escolha a opção em cada lista. O campo salva sozinho.
3. Em "Cidade", escreva só a cidade, sem rua nem bairro.
4. Em "Faixa de orçamento", use o que o cliente disse que pretende gastar. Não use renda nem salário.
5. Se não souber, deixe como "Não identificada" ou "Não informada".
A Clara também preenche esses campos quando o cliente menciona. Ela não faz perguntas só para preencher. Se ela anotar errado, corrija na lista.$t$,
  $t$Usuário ativo no painel, com acesso ao lead.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Anotar o que o cliente quer, a cidade e o orçamento');

-- Artigos que descreviam a janela antiga.
update public.ajuda_conteudos
set como_utilizar = replace(
  split_part(como_utilizar, E'\n\nEscolher o carro vendido (desde 15/12/2026):', 1),
  'Não há confirmação nem campo de valor, e não existe botão de desfazer. Se marcou por engano, arraste o cartão de volta para a coluna certa no Kanban.',
  'Antes de gravar, abre a janela "Registrar venda", que pede o carro, o valor negociado e a forma de pagamento (veja o artigo "Registrar a venda com valor e conciliar vendas sem lead").')
where titulo = 'Registrar venda fechada ou lead perdido (e o motivo)';

update public.ajuda_conteudos
set como_utilizar = replace(replace(como_utilizar,
  'veem o link "Ligar vendas antigas aos leads" (veja o artigo "Registrar venda fechada ou lead perdido (e o motivo)").',
  'veem o link "Conciliar vendas" (veja o artigo "Registrar a venda com valor e conciliar vendas sem lead").'),
  '(a data usada é a da última alteração do lead, por isso é aproximada)',
  '(pela data da venda registrada; nas vendas antigas sem registro, pela última alteração do lead, por isso é aproximada)')
where titulo = 'Ler o painel inicial (Visão Executiva)';
