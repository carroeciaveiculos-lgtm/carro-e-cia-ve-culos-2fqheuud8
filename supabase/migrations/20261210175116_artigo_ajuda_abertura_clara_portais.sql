-- Central de Ajuda (10/12/2026): abertura automática da Clara a lead de portal. Só mexe em ajuda_conteudos (idempotente).
-- Escrito a partir do código e de envios reais conferidos no histórico (5 envios, entregue/lido); sem teste logado.
-- Plano de volta:
--   delete from public.ajuda_conteudos where titulo = 'A Clara abre a conversa sozinha com o lead de portal';
--   e voltar o passo 7 do artigo 'Receber os leads dos portais (NaPista, Webmotors, OLX) e conferir o que chegou' ao texto antigo.

update public.ajuda_conteudos
set como_utilizar = replace(
  como_utilizar,
  '7. Hoje a Clara ainda não manda mensagem automática a esses leads: quem chama o cliente é a equipe, pelo Conversador (Vendas → Conversador).',
  '7. Desde 10/12/2026 a Clara abre a conversa sozinha com o lead novo que tem telefone (veja o artigo "A Clara abre a conversa sozinha com o lead de portal"). Lead sem telefone, como o aviso de chat da OLX, continua sendo atendido pela equipe.'
)
where titulo = 'Receber os leads dos portais (NaPista, Webmotors, OLX) e conferir o que chegou'
  and como_utilizar like '%7. Hoje a Clara ainda não manda mensagem automática%';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'A Clara abre a conversa sozinha com o lead de portal',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Conversas',
  'Menu lateral → Vendas → Conversas (/admin/conversas) → conversa do lead',
  'operacional',
  $t$A primeira mensagem automática que a Clara manda no WhatsApp quando entra um lead novo de portal (NaPista, Webmotors, OLX ou Mercado Livre) que tem telefone. Como o cliente ainda não escreveu, o WhatsApp só deixa abrir a conversa com um modelo aprovado pela Meta, o "boas_vindas_portal_adriana".$t$,
  $t$Responder todo lead de portal na hora, a qualquer horário, sem depender de alguém da equipe chamar primeiro.$t$,
  $t$Quando um lead de portal aparece em Vendas → Leads. Você não precisa fazer nada: a mensagem sai sozinha. Consulte este artigo para entender o que o cliente recebeu e o que fazer se não chegou.$t$,
  $t$1. A mensagem é: "Olá, [primeiro nome]! Aqui é a Adriana, da Carro e Cia. Vi seu interesse no [veículo] que anunciamos na [portal]. Posso te ajudar?".
2. Usa só o PRIMEIRO nome do cliente. Se o portal não trouxe um nome de verdade (vazio, "Lead...", e-mail, "tudo bem" ou parecido), a saudação vira "Olá, seja bem-vindo!".
3. Para ver o que foi enviado, abra Vendas → Conversas e a conversa do lead. A mensagem aparece como da Clara, com o status de envio (enviado, entregue, lido).
4. Se o cliente responder, a Clara continua a conversa como nos outros canais. A equipe pode assumir quando quiser (desligue a IA do lead, ou responda pelo Conversador).
5. A abertura NÃO sai quando: o lead não tem telefone (como o aviso de chat da OLX); o telefone é de alguém da equipe; a IA está desligada no lead; ou o lead já tem conversa.
6. Sai uma única vez por lead, na hora em que ele é criado. Lead antigo não recebe depois.
7. Se aparecer "Não entregue" na mensagem, o número do cliente provavelmente não tem WhatsApp (ou o app está desatualizado). Nesse caso ligue ou procure o cliente pelo portal.
8. Todo lead vale ser atendido, inclusive empresa. Se o nome vier de uma empresa, o atendimento segue o mesmo.
9. O interruptor fica no Supabase (segredo CLARA_ABERTURA_PORTAL, valor "ativa" liga; qualquer outro valor volta ao modo de ensaio, que não envia nada). Quem mexe é o setor de Desenvolvimento e TI.$t$,
  $t$Lead de portal com telefone e modelo "boas_vindas_portal_adriana" aprovado na Meta. Conta do WhatsApp Business sem pendência de pagamento.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'A Clara abre a conversa sozinha com o lead de portal');
