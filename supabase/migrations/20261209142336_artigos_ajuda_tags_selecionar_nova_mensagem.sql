-- Central de Ajuda (09/12/2026): tags, Selecionar em lote, selo "Nova mensagem", quadro/Lista/tema e templates.
-- Só insere linhas em ajuda_conteudos (idempotente por título). Escrito a partir do código; SEM teste logado.
-- Plano de volta: delete from public.ajuda_conteudos where titulo in (os 5 títulos abaixo).

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Criar e usar tags nos leads',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm)',
  'operacional',
  $t$Tags são etiquetas coloridas que você cria e coloca nos leads, como "VIP" ou "Financiamento". Elas aparecem no cartão do lead no quadro, na Lista e nas conversas.$t$,
  $t$Separar e encontrar leads por um critério seu, sem depender da etapa do funil.$t$,
  $t$Quando você quiser destacar um grupo de leads (por exemplo, quem pediu financiamento) ou filtrar o quadro só por eles.$t$,
  $t$1. Abra Vendas → Leads (CRM) e clique em "Gerenciar Tags".
2. Digite o nome (até 40 letras), escolha uma das 8 cores e clique em "Criar tag". Não pode haver duas tags com o mesmo nome.
3. Para mudar uma tag, edite o nome (ao sair do campo ele salva) ou clique em outra cor. A lixeira apaga a tag e ela sai de todos os leads (os leads continuam).
4. Para marcar um lead: clique no cartão dele, e no painel da direita, no bloco "Tags", clique na tag. Tag marcada fica com contorno; clique de novo para tirar.
5. Para filtrar: abra "Filtros" e escolha a "Tag" (o campo só aparece depois que existir ao menos uma tag).
6. Para marcar vários leads de uma vez, use "Selecionar" (veja o artigo "Mudar vários leads de uma vez").$t$,
  $t$Nenhuma. Qualquer usuário logado no painel usa as tags.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Criar e usar tags nos leads');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Mudar vários leads de uma vez (Selecionar)',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm)',
  'operacional',
  $t$O botão "Selecionar" liga um modo em que você marca vários leads e aplica uma mudança em todos de uma vez: mover de etapa, trocar o responsável e/ou colocar uma tag.$t$,
  $t$Ganhar tempo quando muitos leads precisam da mesma mudança, por exemplo passar uma lista de leads para um vendedor.$t$,
  $t$Ao redistribuir leads entre vendedores ou organizar um grupo de leads de uma campanha.$t$,
  $t$1. Abra Vendas → Leads (CRM) e clique em "Selecionar". O botão fica destacado.
2. Clique nos cartões (no quadro) ou nas linhas (na Lista) dos leads. Os marcados ficam com contorno. Nesse modo o cartão não abre nem arrasta.
3. Na barra que aparece, escolha o que mudar: "Mover para etapa", "Atribuir a" (ou "Sem responsável") e/ou "Aplicar tag".
4. Clique em "Aplicar" e confirme. Uma mensagem avisa quantos leads foram atualizados.
5. Para sair sem mudar nada, clique em "Cancelar" (ou no botão "Selecionar" de novo).
6. Atenção: em lote não existe "Fechado" nem "Perdido". "Fechado" avisa a Meta de uma compra e "Perdido" pede o motivo, então esses dois são feitos lead por lead.
7. Cuidado: a mudança grava no lead de verdade. Confira a quantidade antes de confirmar.$t$,
  $t$Leads no CRM. Para aplicar tag, é preciso já ter criado a tag (artigo "Criar e usar tags nos leads").$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Mudar vários leads de uma vez (Selecionar)');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Saber quais leads mandaram mensagem nova',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm) e Conversas (/admin/conversas)',
  'operacional',
  $t$Um selo verde "Nova mensagem" no cartão do lead (quadro) e ao lado do nome (Lista). No Conversador, a conversa não lida aparece em negrito com uma bolinha azul.$t$,
  $t$Ver de relance quem escreveu e ainda não foi atendido por uma pessoa.$t$,
  $t$Ao começar o dia ou voltar ao quadro, para responder primeiro quem está esperando.$t$,
  $t$1. Abra Vendas → Leads (CRM). Leads com o selo verde "Nova mensagem" têm a última mensagem vinda do cliente.
2. Clique no lead e abra a conversa. Ao abrir, o sistema registra que uma pessoa viu e o selo some.
3. O selo não aparece quando a última mensagem foi sua ou da Clara (IA).
4. O selo atualiza sozinho quando chega mensagem nova, sem recarregar a tela.
5. Atenção: o sistema olha as 1000 mensagens mais recentes de todos os leads. Em um lead muito antigo o selo pode não aparecer.$t$,
  $t$Nenhuma.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Saber quais leads mandaram mensagem nova');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Quadro, Lista, tela cheia e tema escuro no CRM',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm) e Conversas (/admin/conversas)',
  'operacional',
  $t$Os controles do alto da tela de Leads e do Conversador: alternar entre Quadro e Lista, filtros, "Focar pipeline" (tela cheia), "Atualizar" e o botão sol/lua do tema claro ou escuro.$t$,
  $t$Trabalhar do jeito mais confortável e achar rápido o lead certo.$t$,
  $t$Sempre que usar o CRM, principalmente com muitos leads ou em ambiente de pouca luz.$t$,
  $t$1. Quadro/Lista: o alternador mostra os leads em colunas por etapa ou em uma tabela (nome, contato, veículo, etapa, canal, responsável, nota, entrada).
2. Busca: procura por nome, telefone ou e-mail. "Filtros" combina tipo, vendedor, canal, temperatura, tag e "Ocultar perdidos"; "Limpar filtros" zera tudo.
3. "Focar pipeline" abre o quadro em tela cheia. Tecle Esc para sair.
4. "Atualizar" recarrega os dados sem trocar a tela.
5. "Novo Lead" cria um lead de verdade, e o "+" no alto de cada coluna cria já naquela etapa. Atenção: lead criado dispara os avisos normais de lead novo.
6. Sol/lua (canto superior direito): troca entre tema claro e escuro. A escolha fica salva no seu navegador e vale só para o CRM e o Conversador.
7. Em cada coluna do quadro, "Carregar mais" mostra os próximos cartões.$t$,
  $t$Nenhuma.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Quadro, Lista, tela cheia e tema escuro no CRM');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Ver os templates do WhatsApp no Conversador',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Conversas',
  'Menu lateral → Vendas → Conversas (/admin/conversas)',
  'operacional',
  $t$Uma janela de consulta, aberta pelo botão de documento no alto da lista de conversas, com os modelos de mensagem (templates) do WhatsApp: nome, categoria, texto e se estão aprovados.$t$,
  $t$Saber quais modelos existem e quais já foram aprovados pela Meta antes de usar um.$t$,
  $t$Antes de escrever para um cliente que não responde há mais de 24 horas, quando só templates aprovados podem ser enviados.$t$,
  $t$1. Abra Vendas → Conversas e clique no botão com o ícone de documento ("Ver templates do WhatsApp").
2. Leia a lista. "Aprovado" pode ser enviado; os demais ainda esperam a Meta.
3. Esta janela só mostra. Para enviar, abra a conversa do lead e use "Enviar Template".
4. Nada é enviado ao clicar aqui.$t$,
  $t$Templates cadastrados e sincronizados com a Meta.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Ver os templates do WhatsApp no Conversador');
