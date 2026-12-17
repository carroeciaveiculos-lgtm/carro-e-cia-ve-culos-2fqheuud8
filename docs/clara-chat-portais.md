# Clara no chat dos portais

Plano completo (decisões da Adriana, regras por canal, LGPD): documento "Clara no modo chat: leads sem
telefone" (Claude Docs, 13 a 17/12/2026). Este arquivo registra só o que está no código.

## Fase 1: resposta da Clara pelo chat da OLX (17/12/2026)

**Por quê.** Leads da OLX com telefone ficaram sem resposta porque a Meta recusou a abertura da Clara
pelo WhatsApp (erros 131049 e 130472, em 10, 12, 16 e 17/12). Leads da OLX sem telefone também ficavam
só com a nota de sugestão. Regra da Adriana: nenhum lead sem a Clara. Em 17/12 ela autorizou a Clara a
responder esses leads pelo chat do portal.

**O que faz.** Uma mensagem fixa, uma vez por conversa do chat da OLX, quando:
- o lead não tem telefone; ou
- a última mensagem da Clara pelo WhatsApp foi recusada com 131049 ou 130472.

Não responde se a IA do lead está desligada, se um atendente já escreveu, se o cliente já respondeu
no WhatsApp ou se a Clara já respondeu naquela conversa.

Texto (sem link, sem telefone, sem convite para sair da OLX, como mandam os termos do chat da OLX de
29/10/2024; ao cliente a IA se apresenta como "Adriana", regra de 15/12/2026, com a abertura padrão de
16/12/2026): "Olá, {nome}! Aqui é a Adriana, da Carro e Cia. Vi seu interesse no {veículo}, anunciado na
OLX. Será um prazer conversar com você! Me conta: o que você gostaria de saber sobre esse veículo?"
A resposta seguinte do cliente fica com a equipe, pelo chat da OLX (fase 1 não conversa).

**Onde.** `supabase/functions/olx-chat-webhook/` (`index.ts` + `resposta-clara.ts`), tabela
`olx_chats` (chatId ↔ lead; RLS sem policy, só service role). Dois gatilhos:
1. chegada de mensagem do comprador no chat da OLX;
2. chamada interna `POST olx-chat-webhook` com `Authorization: Bearer <service role>` e
   `{"acao":"whatsapp_recusado","lead_id":"..."}`, feita por quem recebe a recusa da Meta (a recusa
   chega pelo webhook de status, segundos depois do envio).

**Liga/desliga.** Segredo `OLX_CHAT_RESPOSTA_CLARA=ativa` ou `olx_credenciais.resposta_clara_ativa = true` envia. Sem ele: ENSAIO (nota interna com o
texto, nada vai à OLX). A equipe vê uma nota interna no Conversador em todos os casos.

**Não testado.** O envio `POST /autoservice/v1/chat/send` (campos `textMessage`, `messageId`,
`chatId`) nunca foi chamado. A documentação não diz o que é `messageId`; usamos o id da mensagem do
comprador. O código HTTP do primeiro envio fica em `olx_chats.clara_resposta_http` e em
`logs_integracao` (portal `olx_chat`).

## Becos sem saída / atenção

- 17/12/2026: o erro 131049 NÃO volta na resposta do envio do WhatsApp; vem depois, pelo webhook de
  status (`receive-leads`). Por isso a checagem na chegada da mensagem do chat não basta.
- Lead que chegou só pelo e-mail de aviso da OLX não tem `chatId`: não há como responder pelo chat.
