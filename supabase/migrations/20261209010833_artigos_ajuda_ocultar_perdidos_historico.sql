insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Ocultar os leads perdidos no quadro de Leads',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm)',
  'operacional',
  $t$Um interruptor "Ocultar perdidos" no alto da tela de Leads. Ligado, ele esconde só os leads que estão na etapa Perdido; todos os outros continuam aparecendo.$t$,
  $t$Deixar o quadro mais limpo para trabalhar só com quem ainda pode comprar.$t$,
  $t$Quando a coluna Perdido estiver cheia e atrapalhando a leitura do quadro.$t$,
  $t$1. Abra Vendas → Leads (CRM).
2. No alto da tela, ao lado do filtro de tipo, ligue o interruptor "Ocultar perdidos".
3. No quadro, a coluna Perdido some. Na lista, os leads perdidos deixam de aparecer.
4. Para ver os perdidos de novo, desligue o interruptor. Ele nasce desligado e volta a ficar desligado sempre que você abre a tela.
5. Ocultar não apaga nem muda nenhum lead. É só um filtro de visualização.$t$,
  $t$Nenhuma. Está disponível para quem acessa o setor Vendas.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Ocultar os leads perdidos no quadro de Leads');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Ver o histórico de um lead',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm) → abrir o lead → painel da direita',
  'operacional',
  $t$Uma linha do tempo no painel do lead, chamada "Histórico do lead", com os principais acontecimentos: quando o lead foi criado e por qual canal, mudanças de etapa, mudanças de temperatura (frio, morno, quente) e quando a IA foi pausada ou reativada.$t$,
  $t$Entender o que aconteceu com o lead sem perguntar para os colegas, e saber quem ou o que mudou cada coisa.$t$,
  $t$Ao assumir um lead de outra pessoa, ou quando a temperatura ou a etapa mudou e você quer saber por quê.$t$,
  $t$1. Abra Vendas → Leads (CRM) e clique no cartão do lead.
2. No painel da direita, role até o fim, abaixo do "Simulador de Financiamento". Aparece o "Histórico do lead".
3. Cada linha mostra o tipo (Criado, Etapa, Temperatura, IA), o texto do que mudou, a data e hora (horário de Brasília) e quem fez. "Sistema" significa que foi automático.
4. Os eventos mais recentes aparecem primeiro, até 50 por lead.
5. Atenção: o histórico começou a ser gravado há pouco tempo. Leads antigos podem ter poucos eventos ou nenhum. A mensagem "Nenhum evento registrado ainda" é normal nesse caso.$t$,
  $t$Lead cadastrado no CRM. Leitura liberada para qualquer usuário logado.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Ver o histórico de um lead');
