-- Central de Ajuda (17/12/2026): chat da OLX no Conversador, resposta automática e aviso de propaganda.
-- Só texto. Pode rodar de novo sem duplicar.

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Leads do chat da OLX e aviso de possível propaganda',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Conversador',
  'Menu lateral → Vendas → Conversador (/admin/conversas), conversa do lead de origem OLX',
  $t$Como aparecem no painel as mensagens que o cliente manda pelo chat da OLX, a resposta automática da Adriana por esse chat e a faixa laranja "Possível propaganda de fornecedor".$t$,
  $t$Ver no Conversador o que o cliente escreveu na OLX, saber quando a Adriana já respondeu por lá e não perder tempo com mensagens de empresas vendendo serviço.$t$,
  $t$Sempre que abrir um lead de origem OLX.$t$,
  $t$1. Cada mensagem do cliente no chat da OLX aparece no Conversador como nota amarela "Mensagem do cliente no chat da OLX". Responda pelo chat da OLX (app ou site da OLX), e não pela caixa de mensagem do painel, que envia por WhatsApp.
2. Se o lead não tem telefone, ou se o WhatsApp recusou a mensagem de boas-vindas, a Adriana responde UMA vez pelo chat da OLX, sem link e sem telefone. Uma nota amarela diz o que ela enviou. Depois disso, a conversa na OLX é com a equipe.
3. Se a mensagem tem link ou texto de venda de serviço (ex.: "escalar seu estoque sem aumentar sua equipe"), aparece no topo da conversa a faixa laranja "Possível propaganda de fornecedor" e a Adriana não responde.
4. Confira a mensagem. Se for mesmo propaganda, marque o lead como perdido. Se for um comprador, responda normalmente pelo chat da OLX.
Observação: o lead que chega só pelo e-mail de aviso da OLX não tem chat ligado, então a Adriana não consegue responder por lá.$t$,
  $t$Conta da OLX conectada em /admin/portais com o chat ativado. A resposta automática só funciona depois de ligada pela administração.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Leads do chat da OLX e aviso de possível propaganda'
);
