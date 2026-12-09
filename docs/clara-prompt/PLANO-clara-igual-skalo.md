# Clara igual à IA do Skalo — proposta de prompt (09/12/2026)

**Estado (atualizado em 09/12/2026): v2 APLICADO em produção, persona Clara.** Autorizado pela Adriana em 09/12/2026.
`ai_prompts_config`, slug `sdr_whatsapp`: de 26.884 caracteres (md5 `c10ebb0b…`, de 10/11/2026) para 33.272
(md5 `326159fd…`, conferido no banco depois da gravação). **Plano de volta:** regravar `atual-2026-12-09.txt`
(sem a quebra de linha final) nessa mesma linha. Ainda **sem teste com cliente real**: falta o ensaio no lead Dryka Digital.
Antes de gravar, corrigi um defeito do v2 que eu mesmo introduzi: os exemplos de apresentação ainda tinham `**negrito**`
e o prompt proibia asteriscos duplos; os arquivos `v2-persona-*.txt` já refletem a correção.

## 1. De onde vêm os dados (e o quanto confiar)

O prompt real do Skalo **não existe para nós**: o fluxo da IA roda fora do CRM (n8n, mantido pelo
suporte) e a tela de configuração da IA está vazia para o Administrador (R-016, R-018, EV-003, EV-004).
Por isso esta proposta é uma **reconstrução a partir do comportamento observado**, não uma cópia.

| Fonte (projeto Nina, `docs/escalo-vendas/re-skalo-v2`) | O que deu | Confiança |
| --- | --- | --- |
| `EV-006-ia-em-conversa.md` — 9 conversas reais da aba VENDA.IA, 04 a 07/12/2026 | 19 padrões de comportamento da IA | Observado, amostra pequena (9 conversas, 4 dias): serve para padrão, não para frequência |
| `EV-007-avisos-ia-e-notificacoes.md` — 30 avisos da IA à equipe | Modelo do aviso, 6 status, gatilhos | Observado |
| `EV-004-configuracoes.md` — chaves da tela Configurações | Retomada desligada, resgate 12 h, lembrete 5 min | Observado |
| `EV-002-manual.md` — manual do Skalo | Existem Prompt/voz/pausa/horário, mas o Administrador não os vê | Documentação do fornecedor |
| `lacunas-skalo-x-nina-2026-12.md` — regras R-050 a R-070 | Regras já extraídas, com a comparação com a Nina | Observado/inferido, conforme cada linha |
| Levantamento do site `docs/skalo-achados-07-12.md` | Persona "Adriana", troca (km e estado), horário | Observado em 07/12 |

**Não pude confirmar:** o texto do prompt do Skalo, a voz, a pausa entre mensagens e o horário da IA.
Pedir ao suporte do Skalo é o único jeito (item "Fase 0" do `plano-paridade-skalo.md`).

## 2. O que a IA do Skalo faz → onde isso é resolvido

| # | Comportamento observado no Skalo | Resolvido por | Estado na v2 |
| --- | --- | --- | --- |
| 1 | Persona com nome próprio ("Adriana, da Carro & Cia"); só se apresenta se o cliente escreve sem contexto de anúncio | Prompt | Feito (seção PRIMEIRA RESPOSTA) |
| 2 | 1ª resposta ao anúncio traz modelo, ano, **preço, km, câmbio** e confirma disponibilidade (7 de 9 conversas) | Prompt | Feito, **depende da decisão A** |
| 3 | Manda 2 a 4 fotos logo depois | Prompt + ferramenta de mídia | Pedido no prompt; quantidade de fotos **não verificada** no código |
| 4 | Resposta em 2 a 4 balões curtos | **Código** (hoje a Clara manda uma mensagem só) | Prompt pede mensagens curtas; separar em balões exige mudança no `ai-sdr` |
| 5 | Termina quase todo turno com pergunta | Prompt | Feito (seção FORMATO) |
| 6 | Qualifica: uso, forma de pagamento, entrada | Prompt | Feito (QUALIFICAÇÃO) |
| 7 | Financiamento: entrada → nome completo → nascimento ou CPF → CNH, cita LGPD, sem entrada explica que depende do score | Prompt | Feito |
| 8 | **Não calcula parcela nem proposta**; "encaminhei ao consultor, ele chama em instantes" | Prompt | Feito |
| 9 | Troca: aceita, modelo/ano, km, estado (conservação e pneus), resume, pergunta valor pretendido, convida p/ avaliação | Prompt | Feito |
| 10 | Informação técnica que não tem: não inventa, diz que o consultor confirma | Prompt | Feito |
| 11 | Carro não serve: oferece outro; se o orçamento não alcança, volta ao 1º e pergunta a entrada | Prompt | Feito |
| 12 | Agendamento: **sempre duas opções** | Prompt | Feito |
| 13 | Videochamada (outra cidade, domingo, cliente hesita) | Prompt | Já existia; reforçado |
| 14 | Sabe dia e horário da loja; domingo avisa e propõe segunda | Prompt | Já existia; reforçado |
| 15 | Responde também fora do horário comercial | Código | Não achei trava de horário no `ai-sdr`, `receive-leads` nem `_shared` (busca por termos em 09/12; **inferido**, só o ensaio de um recado à noite confirma) |
| 16 | Áudio: respondeu com áudios curtos | Código | Fora do escopo do prompt |
| 17 | Mensagem ilegível: avisa e pede para escrever | Prompt + código | Prompt feito; se o `receive-leads` chega a acionar a Clara nesses casos **não verificado** |
| 18 | "Urgência leve" ("a procura está alta") | — | **Não incluído**: é uma afirmação que não dá para verificar |
| 19 | Pede o nome quando não sabe | Prompt | Já existia |
| — | Aviso à equipe com modelo fixo (necessidade, status, visita, motivo, próximo passo, dados coletados, canal) e **a IA continua atendendo** | Código (`solicitar_atendimento_humano` e avisos) | Fora do prompt; comparar com o aviso atual |
| — | 1ª mensagem a lead de portal por template aprovado | Código | Fora do prompt; hoje `init_conversation` manda texto livre |
| — | Retomada automática desligada; resgate 12 h; lembrete a cada 5 min | Cron/config | Fora do prompt; hoje retomada de 2 h **ligada** |

Falhas que o Skalo teve e **não devem ser copiadas** (EV-006): repetiu a pergunta da CNH depois de
receber o arquivo; respondeu duas vezes a mensagens em sequência; o campo do consultor saiu vazio no
modelo de boas-vindas ("aqui é o -"). A v2 manda não repetir pergunta de dado já enviado.

## 3. O que mudou no texto (46 linhas removidas, 119 adicionadas; o resto é o prompt atual)

Arquivo: `v2-persona-clara.txt` / `v2-persona-adriana.txt` (mesmo texto, só muda o nome).
Comparar com `atual-2026-12-09.txt` (cópia do prompt em produção hoje, para desfazer).

- **Novas seções:** FORMATO DAS RESPOSTAS NO WHATSAPP; PRIMEIRA RESPOSTA A LEAD DE ANÚNCIO OU PORTAL;
  QUALIFICAÇÃO DO CLIENTE DE COMPRA; QUANDO O VEÍCULO NÃO ATENDE; AGENDAMENTO: SEMPRE DUAS OPÇÕES;
  MENSAGEM QUE VOCÊ NÃO CONSEGUE LER; EXEMPLOS DE RESPOSTA IDEAL (4 casos fictícios).
- **Seções reescritas:** REGRA DE PREÇO E QUILOMETRAGEM; Simulação de financiamento; Venda ou troca de
  veículo; Horário fora do expediente.
- **Frases antigas ajustadas** por contradizerem a regra nova de preço (3) e de emoji (2).
- **Mantido sem mudança:** campanha de consignação, videochamada, transbordo, trava de estoque, informações
  da loja, regra de agendamento, tom e filosofia.
- **Bug do WhatsApp corrigido no texto:** o prompt manda não usar `**`, que aparece cru no WhatsApp e no
  painel (o próprio Skalo mostra asteriscos crus; observado na EV-006).
- **Nome:** nas duas variantes os "Adriana:" soltos dos exemplos antigos ficam coerentes com o nome escolhido.

## 4. Decisões que são da Adriana

- **A. Preço e km na 1ª resposta:** o Skalo informa já na primeira resposta a quem veio de um veículo
  específico; o prompt atual proíbe. A v2 segue o Skalo **só para quem chegou por um veículo específico**
  (anúncio, portal, citou o modelo) e mantém "só se perguntar" para quem está explorando. Para voltar à
  regra antiga, usar `atual-2026-12-09.txt` nessa seção.
- **B. Nome da persona:** "Clara" (como o site e o número 5534997384177) ou "Adriana" (decisão de 07/12 para
  ficar como o Skalo). Dois arquivos prontos.
- **C. Retomada automática de 2 h (cron `clara-retomada-cron-job`, ativo):** o Skalo mantém desligada.
  Você pediu a retomada em 11/11 e a paridade em 07/12: os dois pedidos se contradizem.
- **D. Fotos automáticas:** pedir 2 a 4 fotos na 1ª resposta, como o Skalo (parte foi recusada pelo WhatsApp
  lá). Está no prompt; dá para tirar o item 3 da seção PRIMEIRA RESPOSTA.

## 5. O que o prompt NÃO resolve (precisa de código, em outro PR)

1. Separar a resposta em balões (hoje uma mensagem só). Se for feito, acrescentar ao prompt: "separe as
   mensagens com uma linha contendo apenas `---`" e o `ai-sdr` dividir nesse marcador.
2. Bloco de ficha do lead no contexto (forma de pagamento, carro do cliente, resumo, observações, simulação).
3. Primeira mensagem de portal por template aprovado (fora da janela de 24 h o texto livre é recusado).
4. Aviso à equipe no modelo fixo do Skalo, e a Clara continuar atendendo depois do aviso.
5. Retomada, resgate de 12 h, rodízio e lembrete de visita a cada 5 min.

## 6. Como testar antes de aplicar (ensaio, sem enviar nada a clientes)

1. Aplicar a v2 só depois do "autorizo", guardando o texto atual (`atual-2026-12-09.txt`) como plano de volta.
2. Testar com o lead "Dryka Digital" (número da Adriana, autorizado), avisando antes de cada envio real.
3. Roteiro mínimo, conferindo contra a EV-006: (a) frase de anúncio → preço, km e pergunta de escolha;
   (b) "quero financiar" → entrada, nome, nascimento/CPF, CNH, LGPD, sem parcela; (c) troca → modelo/ano,
   km, estado, valor pretendido, avaliação; (d) mensagem no domingo → aviso + duas opções;
   (e) pergunta técnica sem resposta → "o consultor confirma"; (f) cliente de outra cidade → videochamada.
4. Só então ligar para todos. Plano de volta: regravar o texto de `atual-2026-12-09.txt` na mesma linha.

## 7. Limites desta proposta

- Reconstruída de 9 conversas e 30 avisos de 4 dias; pode faltar comportamento que não apareceu na amostra
  (por exemplo, follow-up depois de silêncio: não apareceu em dezembro, mas houve 2 a 3 em novembro, R-065).
- A Gemini pode obedecer de forma diferente do modelo do Skalo: só o ensaio mostra.
- O texto de cliente real não está em nenhum arquivo daqui; os exemplos são fictícios.
