-- Central de Ajuda (12/12/2026): de onde vêm os leads, o que chega em cada origem e o que fazer quando falta telefone ou passou de 24 h.
-- Só insere uma linha em ajuda_conteudos (idempotente por título). Escrito a partir do código e de consultas ao banco; SEM teste logado.
-- Plano de volta: delete from public.ajuda_conteudos where titulo = 'De onde vêm os leads e o que fazer quando falta telefone';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'De onde vêm os leads e o que fazer quando falta telefone',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm)',
  'operacional',
  $t$Os leads entram sozinhos no painel por várias portas: formulários do site (Contato e página inicial), Google Ads, Facebook e Instagram (anúncios que abrem o WhatsApp), WhatsApp direto, NaPista, Webmotors, OLX e Mercado Livre. Cada porta entrega dados diferentes. O WhatsApp traz nome e telefone, mas nunca e-mail. Os portais e formulários trazem, em geral, nome, telefone e e-mail.$t$,
  $t$Saber o que esperar de cada origem, entender por que um lead às vezes chega sem telefone e saber o que fazer nesses casos.$t$,
  $t$Quando um lead chegar incompleto, quando a Clara não abrir conversa, ou quando o botão de enviar mensagem mostrar o aviso de 24 horas.$t$,
  $t$1. Veja a origem do lead no cartão (ícone) e em "Canal de origem" no painel da direita.
2. Formulários do site (Contato e página inicial): chegam com nome, telefone e e-mail. A Clara abre a conversa pelo WhatsApp, a equipe recebe o aviso e o cliente recebe as boas-vindas.
3. OLX: o aviso por e-mail traz o telefone quando o cliente deixou. Mensagens de chat da OLX passaram a chegar também pelo chat da própria OLX com nome, e-mail e telefone. Se o cliente não deixar contato, o lead entra sem telefone.
4. Mercado Livre: contatos pedindo telefone chegam completos. Perguntas feitas no anúncio podem chegar só com o nome de quem perguntou.
5. Lead SEM telefone: a Clara não consegue chamar no WhatsApp. Ela deixa uma nota interna "Sugestão da Clara (lead sem telefone)" com uma resposta pronta. Copie o texto e responda pelo próprio portal (OLX ou Mercado Livre).
6. Passou de 24 horas desde a última mensagem do cliente: o campo de enviar continua aberto, mas aparece um aviso discreto. O WhatsApp só aceita um template aprovado para retomar. Clique em "Retomar conversa" (já abre o template com o nome do cliente) ou em "Ver templates", confira e envie.
7. Lead de teste ou duplicado: se o mesmo telefone ou e-mail já tem um lead ativo, o sistema reaproveita esse lead e anota o novo contato, em vez de criar outro.$t$,
  $t$Nenhuma para ler. Para a Clara abrir conversa, o lead precisa ter telefone e o interruptor "Assistente Clara (IA)" ligado. Para o chat da OLX, a conta OLX precisa estar conectada em Portais.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'De onde vêm os leads e o que fazer quando falta telefone');
