-- Central de Ajuda (16/12/2026): artigos das funções ativadas do menu (como no Skalo):
-- retorno agendado com aviso, chave geral da IA e "Iniciar nova conversa". Só texto.
-- Pode rodar de novo sem duplicar.

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Agendar retorno com o cliente (follow-up)',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Conversador',
  'Menu lateral → Vendas → Conversador (/admin/conversas), ícone de calendário ao lado da caixa de mensagem',
  $t$O botão "Agendar Follow-up" da conversa: você escolhe o dia e a hora em que vai voltar a falar com o cliente, e o sistema te avisa nessa hora.$t$,
  $t$Não esquecer nenhum retorno combinado ("me chama amanhã às 10h", "vou ver com minha esposa e te falo"). O aviso chega no sino do painel e, se você ativou os avisos no aparelho, também no celular ou no computador.$t$,
  $t$Sempre que o cliente pedir para você voltar a falar com ele depois, ou quando você quiser lembrar de cobrar uma resposta.$t$,
  $t$1. No Conversador, abra a conversa do cliente.
2. Clique no ícone de calendário ao lado da caixa de mensagem.
3. Escolha o dia no calendário e digite a hora no campo "Hora" (ex.: 10:00).
4. Clique em "Agendar Retorno". A mensagem "Retorno agendado" confirma o dia e a hora. Se algo der errado, aparece uma mensagem vermelha e nada é gravado: tente de novo.
5. O retorno aparece no quadro "Tarefas" da ficha do lead (botão "Dados").
6. Na hora marcada (com até 5 minutos de diferença), chega o aviso "Retorno agendado para agora" no sino e no aparelho. O aviso mostra só o código do lead (ex.: #1a2b3c4d), sem nome nem telefone. Toque no aviso do celular para abrir a conversa, ou busque o código no Conversador.
7. Depois de falar com o cliente, marque o retorno como feito na caixinha do quadro "Tarefas".
Observações: data e hora que já passaram não são aceitas. O aviso vai para quem agendou. Retorno com mais de 3 dias de atraso não gera aviso.$t$,
  $t$Usuário ativo no painel. O lead precisa estar no CRM. Para o aviso no celular ou no computador, ativar os avisos no sino do painel nesse aparelho.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Agendar retorno com o cliente (follow-up)'
);

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Parar ou liberar a IA (Clara) para todos os leads',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Conversador',
  'Menu lateral → Vendas → Conversador (/admin/conversas), botão "IA Liberada" / "IA Parada" no topo da lista de conversas',
  $t$A chave geral da Clara. "IA Liberada" (verde) quer dizer que ela atende normalmente. "IA Parada" (vermelho) quer dizer que ela não responde nenhum cliente, não manda saudação e não faz follow-up, para todos os leads de uma vez.$t$,
  $t$Parar a Clara numa emergência (ela respondendo algo errado, preço desatualizado, problema no sistema) sem precisar desligar lead por lead.$t$,
  $t$Só em situação excepcional. A regra da loja é que a Clara atende todos os leads 24 horas; com a chave parada, a equipe precisa responder todo mundo.$t$,
  $t$1. No Conversador, veja no topo da lista de conversas o botão "IA Liberada" ou "IA Parada".
2. Para parar: clique em "IA Liberada", escreva o motivo se quiser (ex.: manutenção) e confirme em "Parar IA". Uma faixa vermelha avisa a todos que a Clara está parada.
3. Para liberar: clique em "IA Parada" e confirme em "Liberar IA".
O que muda com a IA parada: a Clara não responde mensagens novas, não manda a boas-vindas para lead de portal nem de formulário do site, não retoma conversas pausadas e não manda o follow-up diário. Os lembretes de agendamento para o cliente continuam.
Ao liberar: a Clara volta a atender os leads que estão com a IA ativa. As mensagens que chegaram enquanto ela estava parada NÃO são respondidas automaticamente: a equipe responde essas.
A chave de cada lead ("IA ativa/pausada" no cabeçalho da conversa) continua funcionando separada desta.
Quem pode: todos veem o estado; só administrador e gerente mudam. Quem mudou e quando fica registrado.$t$,
  $t$Usuário ativo no painel. Para mudar a chave: cargo administrador ou gerente.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Parar ou liberar a IA (Clara) para todos os leads'
);

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Iniciar nova conversa no Conversador',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Conversador',
  'Menu lateral → Vendas → Conversador (/admin/conversas), botão de balão com "+" no topo da lista',
  $t$O botão "Iniciar nova conversa": você digita o nome e o WhatsApp de um cliente que ainda não está no CRM (ex.: cliente de porta, ligação, indicação) e a conversa dele abre no Conversador.$t$,
  $t$Começar a atender pelo WhatsApp da loja um cliente que chegou por fora do site e dos portais, já com o lead criado e com você como responsável.$t$,
  $t$Quando o cliente passou na loja, ligou ou foi indicado, e você quer falar com ele pelo WhatsApp da loja.$t$,
  $t$1. No Conversador, clique no botão de balão com "+" no topo da lista.
2. Preencha o nome do cliente, o WhatsApp com DDD (ex.: 34 99999-8888) e, se souber, o veículo de interesse.
3. Clique em "Abrir conversa".
4. Se o número já for um lead ativo seu (ou se você for gerente/administrador), o sistema abre a conversa que já existe, sem criar outra. Se o número for lead de outro vendedor, aparece o aviso para pedir ao gerente a transferência.
5. Se o número for novo, o lead é criado (canal "Manual", etapa "Novo", com você como responsável) e a conversa abre.
6. Nenhuma mensagem é enviada nesse momento. Para a primeira mensagem, use "Enviar Template" na conversa: o WhatsApp só permite falar com quem nunca escreveu para a loja usando um modelo aprovado pela Meta.
Depois que o cliente responder, a conversa segue normal e a Clara atende, como nos outros leads.$t$,
  $t$Usuário ativo no painel (administrador, gerente ou operador). Modelos de mensagem aprovados pela Meta para a primeira mensagem.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Iniciar nova conversa no Conversador'
);
