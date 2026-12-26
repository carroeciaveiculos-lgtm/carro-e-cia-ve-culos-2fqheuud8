-- 26/12/2026: Central de Ajuda acompanha o texto novo do consultor (telefone da equipe e pergunta
-- final) e a nova tentativa quando a IA falha. Se o artigo foi editado no painel, para sem alterar nada.
do $mig$
begin
  update public.ajuda_conteudos
     set como_utilizar = replace(replace(como_utilizar,
       '4. O cliente já recebeu: "Quem fala com você sobre isso é um dos nossos consultores. Estou chamando ele agora...". Com a loja fechada, a mensagem diz quando ela volta a atender.',
       '4. O cliente já recebeu: "Descontos e negociação final são somente com o nosso consultor. Já estou chamando ele para falar com você." A mensagem passa os telefones da loja, (34) 3315-9400 e (34) 99289-3615, para ele ligar ou aguardar o retorno, e termina com "Posso te ajudar com algo mais?". Com a loja fechada, ela diz quando a loja volta a atender. Por isso, ele pode ligar: atenda sabendo que a conversa está no Conversador.'),
       'ela pede de novo que ele aguarde, sem repetir o aviso à equipe por 24 horas.',
       'ela repete a orientação, sem mandar outro aviso à equipe por 24 horas.')
   where id = 'a7d5d2b8-b0e1-459d-af87-30028b0cf4bd'
     and md5(como_utilizar) = '40aca5d4b8500e0384c07cc057431d4a';
  if not found then
    raise exception 'artigo da negociação mudou; refazer a migration';
  end if;
  update public.ajuda_conteudos
     set como_utilizar = como_utilizar || $t$

QUANDO A IA FALHA
23. Se a IA principal não responder, a Clara usa uma IA reserva na hora. Se todas falharem, o sistema registra a causa e tenta de novo sozinho a cada 10 minutos, até 3 vezes por mensagem do cliente. Ele não tenta se alguém da equipe já respondeu, se a Clara está desligada para aquele cliente ou se a mensagem tem mais de 22 horas. Se o cliente continuar sem resposta por mais de 30 minutos, a equipe recebe o alerta no WhatsApp, como já acontecia: responda pelo Conversador.$t$
   where id = 'fc2637e9-8d42-4021-b01c-00108961512a'
     and md5(como_utilizar) = '00b38bcefccb8aa768569003273a21d3';
  if not found then
    raise exception 'artigo do Conversador mudou; refazer a migration';
  end if;
end
$mig$;
