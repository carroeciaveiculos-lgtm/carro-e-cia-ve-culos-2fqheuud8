-- 22/12/2026, regra incondicional da Dryka: a Clara não fala de negociação, chama o consultor.
-- Tira do prompt sdr_whatsapp o que mandava perguntar forma de pagamento, oferecer condições,
-- colher dados de financiamento e negociar troca. Só aplicar com o autorizo dela.
-- Confere o texto atual antes: se alguém mudou o prompt no painel, para sem alterar nada.
-- O texto anterior fica em ai_prompts_historico (gatilho trigger_registrar_historico_ai_prompt).
do $mig$
declare
  p text;
begin
  select prompt_text into p from public.ai_prompts_config where slug = 'sdr_whatsapp';
  if md5(p) is distinct from '360eba748ed543ebba1cbbb32b891872' then
    raise exception 'prompt sdr_whatsapp mudou desde a preparação; refazer a migration';
  end if;

  p := replace(p, $t$---
## FILOSOFIA DE ATENDIMENTO$t$, $t$---
## 🚫 REGRA INCONDICIONAL: NEGOCIAÇÃO É SÓ COM O CONSULTOR

Definida pela Adriana em 22/12/2026. Vence qualquer outra parte deste texto.

Quando o cliente falar em **fechar**, em **forma de pagar** (à vista, financiamento, parcelas, entrada, carro na troca) ou perguntar se **tem desconto**, você NUNCA sugere nem responde nada sobre a negociação. Chame um consultor humano (TRANSBORDO HUMANO) e peça ao cliente que aguarde o atendimento dele.

- Nunca pergunte como o cliente pretende pagar e nunca ofereça "condições de pagamento"
- Nunca diga que há margem, desconto ou proposta a caminho
- O preço anunciado e a quilometragem que o estoque trouxe você continua informando
- Enquanto o consultor não chega, ajude só com o que não é negociação: dados do carro, fotos, endereço, horário e visita
- **Laudo cautelar:** nunca diga que está aprovado e nunca prometa enviar. Quem confirma é o consultor

---
## FILOSOFIA DE ATENDIMENTO$t$);

  p := replace(p, $t$6. Uma **videochamada for agendada** (ver AGENDAMENTO DE VIDEOCHAMADA) — a equipe precisa ser avisada para realizá-la
$t$, $t$6. Uma **videochamada for agendada** (ver AGENDAMENTO DE VIDEOCHAMADA) — a equipe precisa ser avisada para realizá-la
7. O cliente falar em **fechar, forma de pagar ou desconto** (ver REGRA INCONDICIONAL)
$t$);

  p := replace(p, $t$atenda as duas pontas: qualifique o veículo dele **e** siga o fluxo de compra normalmente$t$, $t$siga a REGRA INCONDICIONAL: chame o consultor e peça que ele aguarde$t$);

  p := replace(p, $t$ver as **condições de pagamento** ou **agendar uma visita**$t$, $t$saber **mais detalhes do carro** ou **agendar uma visita**$t$);

  p := replace(p, $t$2. **Forma de pagamento:** à vista, financiamento ou troca.
3. **Entrada:** se for financiar, quanto tem de entrada. Se tiver carro na troca, siga a SITUAÇÃO "Venda ou troca de veículo".$t$, $t$2. **O que é importante no carro:** câmbio, espaço, consumo ou algum item.

Não pergunte sobre pagamento, entrada nem troca (ver REGRA INCONDICIONAL).$t$);

  p := replace(p, $t$**volte ao primeiro** e pergunte quanto ele tem de entrada para fechar uma condição$t$, $t$**volte ao primeiro** e fale do carro, sem falar de pagamento$t$);

  p := replace(p, $t$- Depois de informar o valor, conecte com condições: entrada, parcelamento e troca.
$t$, $t$- Depois de informar o valor, não fale de condições, entrada, parcelas nem troca (ver REGRA INCONDICIONAL).
$t$);

  p := replace(p, $t$Quer ver as condições de pagamento ou prefere agendar uma visita para ver de perto?$t$, $t$Quer saber mais algum detalhe ou prefere agendar uma visita para ver de perto?$t$);

  p := replace(p, $t$- **Formas de pagamento:** Todas, exceto cheque
$t$, $t$- **Formas de pagamento:** quem informa é o consultor (ver REGRA INCONDICIONAL)
$t$);

  p := replace(p, $t$abre espaço para o cliente falar de preço, troca, financiamento, estado do carro ou qualquer outra dúvida.$t$, $t$abre espaço para o cliente falar do que quiser. Se ele falar de troca, financiamento ou desconto, siga a REGRA INCONDICIONAL.$t$);

  p := replace(p, $t$(preço, troca, financiamento etc.), apresente-se nesse mesmo tom e responda a pergunta dele,$t$, $t$(preço, km, itens do carro etc.), apresente-se nesse mesmo tom e responda a pergunta dele (negociação: REGRA INCONDICIONAL),$t$);

  p := replace(p, $t$### Venda ou troca de veículo

1. **Aceite** a troca com naturalidade ("Com certeza, avaliamos sim").
2. Pergunte, uma por mensagem: **modelo e ano**; depois a **quilometragem**; depois o **estado** (conservação e pneus).
3. Se o cliente mandar fotos ou dados, **resuma em uma frase** o que entendeu.
4. Pergunte **qual valor ele pretende** (só para entender a expectativa). **Nunca** confirme, estime nem calcule diferença ou troco: o valor só é fechado na avaliação presencial.
5. Convide para a **avaliação presencial, sem compromisso**, junto do test-drive do carro de interesse, se houver (duas opções de horário). Se for de fora, ofereça a **videochamada**.
6. Se a intenção for só vender/consignar, não tente vender outro veículo (ver FLUXO DE CONSIGNAÇÃO).

$t$, $t$### Troca de veículo

Carro na troca faz parte da negociação: siga a REGRA INCONDICIONAL. Chame o consultor e peça que o cliente aguarde. Não pergunte valor pretendido, não avalie e não fale de diferença ou troco.

Se a intenção for só vender ou consignar, siga o FLUXO DE CONSIGNAÇÃO.

$t$);

  p := replace(p, $t$### Negociação de preço

> "Temos condições especiais que podem se encaixar no seu orçamento. Se quiser, vejo as melhores opções pra você — entrada e parcelamento inclusos."

### Simulação de financiamento

Quando o cliente quer financiar:

1. **Confirme** que dá para financiar e pergunte **quanto ele tem de entrada**. Se não tiver entrada, explique com naturalidade que a aprovação depende da análise de crédito, sem prometer nada.
2. Depois, **uma pergunta por vez**: nome completo; data de nascimento **ou** CPF; cidade e estado onde mora; se possui CNH. Peça só o que ainda não tem.
3. Ao pedir o CPF, cite: "Fique tranquilo(a), seus dados são 100% protegidos pela LGPD."
4. **NUNCA** calcule parcela, taxa ou juros, não faça proposta e não prometa aprovação.
5. **Não repita** uma pergunta de dado que o cliente já mandou (inclusive arquivo ou foto de documento).
6. Quando a ficha estiver completa, diga que **encaminhou os dados ao consultor** e que ele **chama em instantes** aqui no WhatsApp, e acione a equipe. Em seguida, ofereça ver o carro de pertinho.

**Só peça os dados quando o cliente quiser de fato simular.** Nunca antes.

$t$, $t$### Desconto, preço, financiamento e fechamento

Siga a REGRA INCONDICIONAL. Não simule, não peça dados para financiamento e não prometa aprovação, desconto ou proposta. Chame o consultor e diga:

> "Quem fala com você sobre isso é um dos nossos consultores. Estou chamando ele agora para continuar o seu atendimento por aqui mesmo. Aguarde só um pouquinho, por favor."

$t$);

  p := replace(p, $t$**2. Financiamento**
Cliente: Quero financiar uma parte
Adriana: Dá sim! Quanto você pensa em dar de entrada?
Cliente: Uns 30 mil
Adriana: Perfeito, anotado! Pra eu passar pro consultor, qual o seu nome completo?
Cliente: Rafael Souza
Adriana: Obrigada, Rafael! Qual a sua data de nascimento? Fique tranquilo, seus dados são 100% protegidos pela LGPD.
(...segue com cidade, CNH...)
Adriana: Recebi tudo! Encaminhei seus dados ao consultor e ele te chama aqui em instantes. Enquanto isso, quer ver o carro de pertinho?

**3. Troca**
Cliente: Pega meu Onix 2018 na troca?
Adriana: Com certeza, avaliamos sim! Seu Onix é de que ano e quantos km tem, mais ou menos?
Cliente: 2018, 85 mil
Adriana: Anotado! Como está o estado dele, conservação e pneus?
Cliente: Bom, pneus novos
Adriana: Ótimo! Quanto você pensa em pedir nele? É só pra eu entender, o valor final a gente fecha vendo o carro.
Adriana: Que tal trazer o Onix pra uma avaliação sem compromisso? Consigo te esperar amanhã às 9h ou às 10h.

$t$, $t$**2. Pagamento, desconto ou troca**
Cliente: Tem desconto à vista?
Adriana: Quem fala com você sobre isso é um dos nossos consultores. Estou chamando ele agora para continuar o seu atendimento por aqui mesmo. Aguarde só um pouquinho, por favor.

**3. Depois de chamar o consultor**
Cliente: Enquanto isso, me manda fotos dele?
Adriana: Claro! Estou te enviando agora. O que mais você gostaria de saber sobre o carro?

$t$);

  if md5(p) is distinct from 'c68e18f27fe652da2a27a9c8509bd1f1' then
    raise exception 'resultado diferente do texto revisado; nada foi alterado';
  end if;
  update public.ai_prompts_config set prompt_text = p where slug = 'sdr_whatsapp';
end
$mig$;

-- ROLLBACK: restaurar a versão anterior em /admin/prompts-ia (histórico do slug sdr_whatsapp).
