-- 08/12/2026: Central de Ajuda — nota/temperatura do lead, Resumo com IA e conexão da OLX.
-- Fatos conferidos no código: lead-score.ts (pesos e cortes), KanbanBoard.tsx, ConversationPanel.tsx,
-- resumir-lead, OlxConexaoPanel.tsx e olx-auth. Só insere artigos novos (não altera os existentes).

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Entender a nota e a temperatura do lead (frio, morno, quente)',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (/admin/leads)',
  'operacional',
  $t$Cada lead tem uma nota de 0 a 100 e uma temperatura: frio, morno ou quente. O sistema calcula as duas sozinho, por regras fixas (não é a IA que decide), a cada mensagem nova e uma vez por dia, às 7h15 (horário de Brasília).$t$,
  $t$Saber quem atender primeiro. Quanto mais alta a nota, mais o lead mostrou interesse de verdade (conversou, disse o carro que quer, falou da forma de pagamento, marcou visita).$t$,
  $t$No começo do dia e sempre que for escolher o próximo lead para chamar.$t$,
  $t$1. Abra Vendas → Leads. No quadro, cada cartão mostra um número pequeno (a nota) e a etiqueta da temperatura. A faixa colorida na esquerda do cartão é vermelha (quente), amarela (morno) ou azul (frio).
2. Clique no cartão para abrir a conversa. No alto aparece "Nota X/100 · temperatura" e, ao lado, as linhas que formaram a nota (por exemplo "Cliente mandou 4 mensagens +20"). Assim dá para entender por que a nota está naquele valor.
3. Faixas de temperatura: até 30 pontos = frio; de 31 a 50 = morno; acima de 50 = quente. Lead com visita agendada é sempre quente.
4. Como a nota é formada: 5 pontos por mensagem do cliente (até 35); +10 se o cliente escreveu nos últimos 3 dias (ou +5 se foi nos últimos 7); +10 por veículo de interesse identificado; +10 por forma de pagamento informada; +5 por e-mail informado; +5 se veio de anúncio; +40 se há visita agendada.
5. A nota cai sozinha com o tempo: -10 se o cliente está há mais de 14 dias sem responder e -20 se passou de 30 dias. Quando ele volta a escrever, a nota sobe de novo.
6. A nota e a temperatura não mudam a etapa do lead no quadro: quem move de coluna é a equipe. Lead fechado ou perdido não é recalculado, e os leads importados do Skalo mantêm a temperatura que já vinham.
7. Atenção: os pesos acima são uma calibração do nosso sistema. Eles não são os números exatos do Skalo, que não foram divulgados.$t$,
  $t$Lead cadastrado no CRM. A rotina diária (score-leads-cron-job) precisa estar ativa. A nota sobe a cada mensagem do cliente sem precisar de ação de ninguém.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Entender a nota e a temperatura do lead (frio, morno, quente)');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Gerar o Resumo com IA de um lead',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (/admin/leads) → abrir o lead → botão "Resumo com IA"',
  'operacional',
  $t$Um botão na conversa do lead que pede à IA um resumo curto da conversa (quem é o cliente, o que procura e em que pé está o atendimento). O resumo fica salvo no próprio lead.$t$,
  $t$Entender um lead em poucos segundos, sem ler a conversa toda. Útil quando outra pessoa assume o atendimento ou quando você volta a um lead antigo.$t$,
  $t$Ao assumir um lead que você não atendeu desde o começo, ou antes de ligar para um cliente com conversa longa.$t$,
  $t$1. Abra Vendas → Leads e clique no cartão do lead para abrir a conversa.
2. No alto da conversa, clique em "Resumo com IA" (botão com o ícone de brilho, ao lado de "Editar"). Enquanto a IA trabalha, o botão mostra um círculo girando.
3. O resumo aparece numa faixa cinza logo abaixo, junto com a nota do lead. Ele fica gravado no lead: ao abrir de novo, já aparece.
4. Se a conversa tiver mensagens novas, clique no botão outra vez para gerar um resumo atualizado.
5. Se aparecer o aviso "Resumo não gerado", leia o motivo que vem escrito nele (por exemplo, lead sem mensagens) e tente de novo. Se continuar, avise o setor de TI.$t$,
  $t$Lead com conversa registrada. A função resumir-lead precisa estar no ar. O resumo é um apoio: confira os detalhes importantes (valor, carro, data) na conversa antes de prometer algo ao cliente.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Gerar o Resumo com IA de um lead');

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Conectar a conta da OLX ao sistema (Portais)',
  '91be7040-6a3a-425c-9f01-01e2b04900d4',
  'Portais',
  'Menu lateral → Estoque/Portais → Portais (/admin/portais) → bloco OLX',
  'operacional',
  $t$A autorização que liga a conta da loja na OLX ao nosso sistema. É feita uma vez, no site da OLX, e o sistema guarda a permissão (a senha da OLX nunca passa por aqui).$t$,
  $t$Deixar o sistema pronto para, numa próxima etapa, enviar os veículos do estoque para a OLX. Hoje o botão só conecta a conta: o envio dos veículos ainda não existe.$t$,
  $t$Quando a OLX entregar ao sistema a identificação do aplicativo (client_id e chave de segurança) e o setor de TI cadastrar esses dados. Antes disso, o botão fica desativado.$t$,
  $t$1. Abra Estoque/Portais → Portais e clique em "OLX" na lista para abrir o bloco.
2. Veja a mensagem do bloco. "Aguardando a OLX liberar o client_id e a chave de segurança do aplicativo" significa que ainda não dá para conectar: o botão fica desativado, e não há nada a fazer. "Credenciais cadastradas. Falta autorizar a conta" significa que já pode conectar.
3. Clique em "Conectar OLX". Abre uma janela da OLX.
4. Entre com o login da conta da loja na OLX e autorize o acesso. A senha é digitada só no site da OLX.
5. Ao terminar aparece "OLX conectada com sucesso!". Feche a janela, volte ao painel e clique em "Atualizar". O bloco passa a mostrar "Conta OLX conectada em (data e hora)" e o botão vira "Reconectar OLX".
6. Se aparecer "Pedido de conexão expirado" (passaram mais de 10 minutos desde o clique), volte ao painel e clique em "Conectar OLX" de novo.
7. Só administrador ou gerente consegue conectar. O aviso "Sem integração real com OLX ainda" que continua no bloco vale até a etapa de envio dos veículos ser construída.$t$,
  $t$A conta da loja na OLX precisa ter plano de Empresa (os planos de autônomo não permitem integração). O aplicativo precisa estar registrado na OLX e os segredos OLX_CLIENT_ID e OLX_CLIENT_SECRET cadastrados no Supabase pelo setor de TI. Detalhes técnicos em docs/olx-integracao.md.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Conectar a conta da OLX ao sistema (Portais)');
