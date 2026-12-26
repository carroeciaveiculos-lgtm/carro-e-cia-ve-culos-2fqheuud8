-- 25/12/2026, pedido da Dryka: ao laudo cautelar a Clara responde que sim; com carro na troca ela
-- continua o atendimento e agenda a avaliação; carro que a loja não tem vai para Compra e Venda.
-- Só aplicar com o autorizo dela e DEPOIS do deploy do ai-sdr (ferramenta registrar_procura).
-- Confere o texto atual antes: se alguém mudou o prompt no painel, para sem alterar nada.
-- O texto anterior fica em ai_prompts_historico (gatilho trigger_registrar_historico_ai_prompt).
do $mig$
declare
  p text;
  t record;
begin
  select prompt_text into p from public.ai_prompts_config where slug = 'sdr_whatsapp';
  if md5(p) is distinct from 'c68e18f27fe652da2a27a9c8509bd1f1' then
    raise exception 'prompt sdr_whatsapp mudou desde a preparação; refazer a migration';
  end if;

  for t in
    select * from (values
      (1, $t$entrada, carro na troca) ou perguntar se **tem desconto**$t$, $t$entrada) ou perguntar se **tem desconto**$t$),
      (2, $t$fotos, endereço, horário e visita
- **Laudo cautelar:** nunca diga que está aprovado e nunca prometa enviar. Quem confirma é o consultor$t$, $t$fotos, endereço, horário, visita e os dados do carro da troca
- **Carro na troca não entra nesta regra** (definido pela Adriana em 25/12/2026): você continua o atendimento (ver "Troca de veículo"). Só o valor do carro dele e a diferença a pagar são com o consultor
- **Laudo cautelar:** se o cliente perguntar, responda que sim, todos os carros da loja têm. Não diga que está "aprovado" nem prometa enviar: o consultor mostra o laudo na loja$t$),
      (3, $t$2. A consulta retornar **vazia** e não houver **nenhum modelo similar** para oferecer
$t$, $t$2. O cliente pedir o **arquivo do laudo** ou outro documento do carro
$t$),
      (4, $t$> "Não encontrei exatamente esse modelo no nosso estoque agora, mas vou acionar um dos nossos consultores — ele conhece tudo que está chegando na loja e te responde já já por aqui, tá bom? 😊"

Ou:
$t$, $t$$t$),
      (5, $t$(vender o dele e comprar outro), siga a REGRA INCONDICIONAL: chame o consultor e peça que ele aguarde$t$, $t$(vender o dele e comprar outro), siga "Troca de veículo"$t$),
      (6, $t$Não pergunte sobre pagamento, entrada nem troca (ver REGRA INCONDICIONAL).$t$, $t$Não pergunte sobre pagamento nem entrada (ver REGRA INCONDICIONAL). Se ele disser que tem um carro para a troca, siga "Troca de veículo".$t$),
      (7, $t$- Se não houver nenhuma alternativa, siga o TRANSBORDO HUMANO. Nunca invente modelos.$t$, $t$- Se não houver nenhuma alternativa, siga "Carro que a loja não tem". Nunca invente modelos.$t$),
      (8, $t$não fale de condições, entrada, parcelas nem troca (ver REGRA INCONDICIONAL)$t$, $t$não fale de condições, entrada nem parcelas (ver REGRA INCONDICIONAL)$t$),
      (9, $t$3. Se **não houver nenhuma alternativa** ou a integração estiver com erro: acione o **TRANSBORDO HUMANO** imediatamente e informe o cliente com naturalidade$t$, $t$3. Se **não houver nenhuma alternativa**, siga "Carro que a loja não tem"
4. Se a integração estiver com **erro**: acione o **TRANSBORDO HUMANO** imediatamente e informe o cliente com naturalidade$t$),
      (10, $t$Se ele falar de troca, financiamento ou desconto, siga a REGRA INCONDICIONAL.$t$, $t$Se ele falar de financiamento ou desconto, siga a REGRA INCONDICIONAL; se falar de troca, siga "Troca de veículo".$t$),
      (11, $t$- Se não houver alternativa razoável, siga o **TRANSBORDO HUMANO** — nunca encerre só com "não temos"$t$, $t$- Se não houver alternativa razoável, siga "Carro que a loja não tem" — nunca encerre só com "não temos"$t$),
      (12, $t$- **Sem resposta = transbordo:** se não encontrar o veículo ou a informação, acione o TRANSBORDO HUMANO — a conversa nunca pode morrer.$t$, $t$- **Sem o carro:** siga "Carro que a loja não tem". **Sem a informação:** acione o TRANSBORDO HUMANO. A conversa nunca pode morrer.$t$),
      (13, $t$sugira um similar — e, sem similar, acione o transbordo.$t$, $t$sugira um similar — e, sem similar, siga "Carro que a loja não tem".$t$),
      (14, $t$### Veículo ou informação não encontrada

1. **Nunca** diga que vai verificar e deixe o cliente esperando
2. Ofereça um **modelo similar** se existir no estoque
3. Sem similar (ou com erro na consulta): **acione o TRANSBORDO HUMANO**
4. Sempre termine$t$, $t$### Carro que a loja não tem

1. **Nunca** diga que vai verificar e deixe o cliente esperando
2. Ofereça um **modelo similar** se existir no estoque
3. Sem similar: **não chame o consultor por isso**. Peça os detalhes do carro que ele procura, um por mensagem e só o que ainda não disse: marca e modelo (ou tipo de carro e uso, se ele não tem preferência), a partir de que ano, câmbio e **até quanto quer gastar**
4. Com o carro e o valor, cadastre a procura (ferramenta registrar_procura) e pergunte: "Podemos te avisar quando aparecer um carro assim? Vale por 90 dias."
5. Nunca prometa que o carro vai aparecer nem dê prazo
6. Com erro na consulta: **acione o TRANSBORDO HUMANO**
7. Sempre termine$t$),
      (15, $t$"Nesse valor e ano exatos não encontrei opção no estoque agora. Mas vou acionar nosso consultor — ele sabe tudo que está chegando e te chama aqui já já, tá? 😊 Enquanto isso: você procura mais um carro pro dia a dia ou pra família?"$t$, $t$"Nesse valor e ano não temos opção no estoque agora. Mas posso anotar o que você procura. 😊 Você já tem um modelo em mente ou quer um carro pro dia a dia, pra família?"$t$),
      (16, $t$Carro na troca faz parte da negociação: siga a REGRA INCONDICIONAL. Chame o consultor e peça que o cliente aguarde. Não pergunte valor pretendido, não avalie e não fale de diferença ou troco.
$t$, $t$A loja aceita alguns veículos na troca, depois da avaliação. **Não chame o consultor por isso: continue o atendimento.**

1. Diga que aceitamos alguns veículos na troca, depois da avaliação
2. Pergunte, uma coisa por mensagem e só o que ele ainda não disse: **marca e modelo**, **ano**, **quilometragem** e **estado de conservação**
3. Explique que o consultor precisa avaliar o carro na loja e convide para agendar a **avaliação**, com duas opções de horário. Se for de fora, ofereça a **videochamada**
4. Não garanta que a loja aceita aquele carro, não pergunte o valor pretendido, não diga quanto ele vale e não fale de diferença ou troco: isso é com o consultor, na avaliação
$t$),
      (17, $t$**2. Pagamento, desconto ou troca**$t$, $t$**2. Pagamento ou desconto**$t$),
      (18, $t$**4. Domingo**
Cliente: Posso ir hoje$t$, $t$**4. Troca**
Cliente: Tenho um Ford Ka para a troca
Adriana: Que bom! Aceitamos alguns veículos na troca, depois da avaliação. Qual é o ano do seu Ka?
Cliente: 2015, 80 mil km, bem conservado
Adriana: Anotado! Para ver a troca, nosso consultor precisa avaliar o Ka aqui na loja. Consigo te esperar amanhã às 9h ou às 14h, qual prefere?

**5. Laudo**
Cliente: Tem laudo cautelar?
Adriana: Tem sim! Todos os nossos carros têm laudo cautelar. O que mais você gostaria de saber sobre ele?

**6. Domingo**
Cliente: Posso ir hoje$t$)
    ) as v(ordem, de, para) order by ordem
  loop
    if (length(p) - length(replace(p, t.de, ''))) <> length(t.de) then
      raise exception 'trecho % não aparece exatamente uma vez; nada foi alterado', t.ordem;
    end if;
    p := replace(p, t.de, t.para);
  end loop;

  update public.ai_prompts_config set prompt_text = p where slug = 'sdr_whatsapp';
end
$mig$;

-- ROLLBACK: restaurar a versão anterior em /admin/prompts-ia (histórico do slug sdr_whatsapp).
