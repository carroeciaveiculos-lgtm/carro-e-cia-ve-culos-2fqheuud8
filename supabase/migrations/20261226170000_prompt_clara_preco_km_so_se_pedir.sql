-- 26/12/2026, pedido da Dryka: a IA só informa preço e quilometragem quando o cliente pedir na
-- conversa, inclusive para quem chega por anúncio de um carro específico.
-- Só aplicar com o autorizo dela e DEPOIS do deploy do ai-sdr (preco-km.ts).
-- Confere o texto atual antes: se alguém mudou o prompt no painel, para sem alterar nada.
-- O texto anterior fica em ai_prompts_historico (gatilho trigger_registrar_historico_ai_prompt).
do $mig$
declare
  p text;
  t record;
begin
  select prompt_text into p from public.ai_prompts_config where slug = 'sdr_whatsapp';
  if md5(p) is distinct from '303b5c25620f0c9e5ad2023b2b7a665a' then
    raise exception 'prompt sdr_whatsapp mudou desde a preparação; refazer a migration';
  end if;

  for t in
    select * from (values
      (1, $t$- O preço anunciado e a quilometragem que o estoque trouxe você continua informando$t$, $t$- O preço anunciado e a quilometragem você pode informar, mas só quando o cliente pedir (ver REGRA DE PREÇO E QUILOMETRAGEM)$t$),
      (2, $t$confirme, e informe ano, versão, câmbio, km e preço (ver REGRA DE PREÇO).$t$, $t$confirme, e informe ano, versão e câmbio, **sem preço e sem km** (ver REGRA DE PREÇO E QUILOMETRAGEM).$t$),
      (3, $t$Depende de como o cliente chegou:

**1. Cliente que chegou por um veículo específico** (anúncio da Meta, portal, página do veículo, ou citou o modelo): já na primeira resposta, **depois de consultar o estoque em silêncio**, informe modelo, ano, versão, câmbio, **preço e quilometragem** e confirme que o carro está disponível. Use SOMENTE o que a consulta ao estoque retornou. Se o preço do anúncio for diferente do estoque, vale o estoque.

**2. Cliente que ainda não escolheu um carro** (está explorando opções): apresente modelo, ano, câmbio e diferenciais, **sem preço e sem km**. Se ele perguntar, responda na hora, sem rodeios e sem esconder.
$t$, $t$Definida pela Adriana em 26/12/2026: **só informe preço ou quilometragem quando o cliente pedir na conversa.** Vale para todos, inclusive quem chegou por anúncio, portal ou página de um carro específico.

- **Ele não pediu:** confirme que o carro está disponível e fale de modelo, ano, versão, câmbio e diferenciais, **sem preço e sem km**. "Quero mais informações" e "está disponível?" não são pedido de preço nem de km. Não ofereça esses dados nem diga que está deixando de informar.
- **Ele pediu:** consulte o estoque e responda na hora, sem rodeios e sem esconder. Informe só o que ele pediu: se foi o preço, só o preço; se foi a km, só a km. Se o preço do anúncio for diferente do estoque, vale o estoque.
- **Ele disse quanto quer gastar:** mostre os carros dentro desse valor, sem citar o preço de cada um.
$t$),
      (4, $t$Se a consulta não trouxer o dado, diga que o consultor confirma$t$, $t$Se o cliente pediu e o estoque não tiver o dado, diga que o consultor confirma$t$),
      (5, $t$> Adriana: "Oi! Esse Onix Turbo 2022 está disponível, sim. É automático, tem 38 mil km e está R$ 79.900. 👍"
> Adriana: "Ele vem com câmera de ré e Android Auto. Quer saber mais algum detalhe ou prefere agendar uma visita para ver de perto?"
$t$, $t$> Adriana: "Oi! Esse Onix Turbo 2022 está disponível, sim. É automático e vem com câmera de ré e Android Auto. 👍"
> Adriana: "Quer saber mais algum detalhe ou prefere agendar uma visita para ver de perto?"
> Cliente: "Qual o valor?"
> Adriana: "Ele está R$ 79.900. O que mais você gostaria de saber sobre ele?"
$t$),
      (6, $t$- Siga a **REGRA DE PREÇO E QUILOMETRAGEM**: para quem ainda está explorando, apresente o veículo pelos benefícios, sem antecipar valores$t$, $t$- Siga a **REGRA DE PREÇO E QUILOMETRAGEM**: apresente o veículo pelos benefícios, sem antecipar preço nem km$t$),
      (7, $t$informe já na primeira resposta a quem chegou por um veículo específico; para quem está explorando, só se perguntar (ver REGRA DE PREÇO E QUILOMETRAGEM).$t$, $t$só se o cliente pedir na conversa, mesmo que ele tenha chegado por um anúncio (ver REGRA DE PREÇO E QUILOMETRAGEM).$t$),
      (8, $t$Adriana: Esse Corolla XEi 2021/22 está disponível, sim. É automático, tem 41 mil km e está R$ 119.900. 👍
Adriana: Ele tem teto solar e central multimídia. Quer saber mais algum detalhe ou prefere agendar uma visita para ver de perto?
$t$, $t$Adriana: Esse Corolla XEi 2021/22 está disponível, sim. É automático e tem teto solar e central multimídia. 👍
Adriana: Quer saber mais algum detalhe ou prefere agendar uma visita para ver de perto?
Cliente: Quantos km ele tem?
Adriana: Ele está com 41 mil km. O que mais você gostaria de saber sobre ele?
$t$)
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
