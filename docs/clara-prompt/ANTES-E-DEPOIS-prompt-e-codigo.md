# Antes × depois: Clara hoje, Clara com o prompt v2 e o que falta em código (09/12/2026)

**ATUALIZAÇÃO 09/12/2026 (noite): persona trocada para "Adriana" (decisão e "autorizo" da Adriana).** `ai_prompts_config`
(slug `sdr_whatsapp`) passou do `v2-persona-clara` (md5 `326159fde380633a94f56cbb8922bf8b`, 34486 bytes) para o
`v2-persona-adriana` (md5 `06b5bdc1b088a44f4196a71d7675db74`, 34544 bytes), por `replace` de "Clara"/"CLARA" com trava de
hash; resultado conferido contra o arquivo. **Rollback:** gravar o texto de `v2-persona-clara.txt` (sem o `\n` final).
Código: constante `PERSONA` no `ai-sdr` (PR #113). Abertura de portal usa o template `boas_vindas_portal_adriana`
(o `boas_vindas_portal`, com "Clara", ficou PENDING e sem uso). **Ainda dizem "Clara" ao cliente:** templates aprovados
`simulacao_site_clara` e os de reengajamento/retomada (conferir cada um antes de mudar; template aprovado não se edita, cria-se outro).

**Estado (09/12/2026): a Parte A (prompt v2, persona Clara) foi APLICADA em produção; a Parte C segue pendente, exceto o item 7
(bloco de ficha), implementado em `supabase/functions/ai-sdr/ficha.ts` no PR da branch `feat/clara-ficha-do-lead`
(sem CPF, placa, parcela nem notas internas; marcado como dado).** Complementa `PLANO-clara-igual-skalo.md`.
Legenda: ✅ resolvido · 🟡 melhora mas não fecha · ❌ não muda · 🔧 precisa de código.
Rótulos: **[verificado]** = li o texto/código em 09/12; **[observado]** = visto nas telas do Skalo (EV-006/007); **[inferido]**.

---

## Parte A — Prompt: seção por seção

| Seção | ANTES (prompt em produção) | DEPOIS (v2) | Efeito esperado |
| --- | --- | --- | --- |
| Preço e km | "só podem ser informados **se o cliente perguntar diretamente**… nunca antecipe" **[verificado]** | Quem veio por **veículo específico** (anúncio, portal, citou o modelo): informa modelo, ano, câmbio, **preço e km** já na 1ª resposta, só com o que o estoque devolver. Quem explora: continua sem preço. | ✅ iguala o Skalo (7 de 9 conversas) **[observado]** |
| 1ª resposta a anúncio | Não existia seção; a regra de apresentação mandava puxar assunto | Nova seção: vai direto ao veículo, 2–3 opcionais, fotos, termina com "condições de pagamento ou visita?"; se o carro saiu do estoque, oferece parecido | ✅ |
| Formato WhatsApp | "Emojis com moderação"; exemplos com `**negrito**` e `✅` | Texto simples, **sem `**`/`#`**, máx. 1 emoji, termina quase sempre com **uma** pergunta | 🟡 (o `**` aparece cru no WhatsApp e no painel; o Skalo também errava isso) |
| Qualificação | Espalhada no "Fluxo de compra" (guia, "não é ordem obrigatória") | Seção própria: uso → forma de pagamento → entrada, **uma pergunta por mensagem** | ✅ |
| Financiamento | Lista de 6 dados de uma vez (CPF, nascimento, cidade, telefone, entrada, CNH) + frase LGPD; **sem** regra de não calcular parcela nem de "encaminhei ao consultor" | Confirma que financia → entrada → nome → nascimento **ou** CPF → cidade → CNH, **uma por vez**; LGPD ao pedir CPF; sem entrada: "depende da análise"; **nunca** calcula parcela; não repete dado já enviado; fecha com "encaminhei ao consultor, ele chama em instantes" | ✅ (e evita a falha do Skalo de pedir a CNH de novo) |
| Troca | "Pergunte marca/modelo, ano e km" → avaliação presencial | Aceita; modelo/ano → km → **estado (conservação e pneus)** → resume → **valor pretendido** (sem confirmar nem calcular troco) → avaliação sem compromisso + test-drive, duas opções | ✅ |
| Carro não atende | Sem regra | Oferece outro; se o orçamento não alcança, **volta ao 1º e pergunta a entrada**; sem alternativa → transbordo | ✅ |
| Agendamento | "valide dia e horário"; sem regra de opções | **Sempre duas opções** de horário/período; videochamada se hesitar/for de fora/loja fechada | ✅ |
| Fora do horário | "responda normalmente, mas agende só para o próximo dia aberto" | Mesmo, mais: avisa que a loja está fechada, diz quando abre e propõe **duas opções a partir das 8h** | 🟡 pequeno |
| Mensagem ilegível | Só trata como "não marque perdido" (linha 335 do código) | Avisa com simpatia e pede para escrever; nunca finge que entendeu | 🟡 só vale se a mensagem **chegar** à Clara (ver Parte C, item 6) |
| Pergunta técnica sem resposta | Regra geral "nunca invente" | Explícito: "o consultor confirma" + transbordo, **e continua atendendo** | 🟡 a 2ª metade depende de código (Parte C, item 3) |
| Exemplos | Só os do estilo antigo | 4 exemplos fictícios (anúncio, financiamento, troca, domingo) | 🟡 ajuda o modelo a imitar o tom |
| Consignação, videochamada, transbordo, estoque, loja, tom | — | **Sem mudança** | — |

**Frases antigas ajustadas por contradizerem a regra nova:** 3 de preço, 2 de emoji.
**Mudança total:** 46 linhas removidas, 119 adicionadas, o resto do texto é idêntico.

---

## Parte B — Os 19 padrões do Skalo (EV-006) × Clara antes × depois

| # | Padrão do Skalo **[observado]** | Clara ANTES | Clara DEPOIS (só prompt) | Falta |
| --- | --- | --- | --- | --- |
| 1 | Persona "da Carro & Cia", só se apresenta sem anúncio | Apresenta-se sempre; **o código manda "se apresentando como Clara"** (`ai-sdr` init_conversation) **[verificado]** | Só se apresenta sem contexto de anúncio (resposta contínua) | 🔧 o `init_conversation` continua forçando a apresentação e o nome |
| 2 | 1ª resposta com modelo, ano, preço, km, câmbio | Proibido antecipar | ✅ | — |
| 3 | 2–4 fotos logo depois | Ferramenta `enviar_midia_veiculo` existe: **até 5 fotos + vídeos**, com trava de repetição **[verificado]** | Prompt manda chamar a ferramenta na 1ª resposta e dizer "2 a 4" | ❌ o código manda até 5, não 2–4 |
| 4 | 2–4 balões curtos | **Uma mensagem só** (`sendWhatsApp(lead.telefone, aiRes.text)`) **[verificado]** | Texto mais curto, mas continua um balão | 🔧 |
| 5 | Termina com pergunta | Parcial | ✅ | — |
| 6 | Qualifica uso/pagamento/entrada | Guia opcional | ✅ | — |
| 7 | Financiamento: entrada → nome → nascimento/CPF → CNH, LGPD, sem entrada = score | Lista única | ✅ | — |
| 8 | Não calcula parcela; "encaminhei ao consultor" | Sem regra explícita | ✅ | — |
| 9 | Troca com resumo e valor pretendido | Parcial | ✅ | — |
| 10 | Dado técnico que não tem: não inventa | Regra geral | ✅ | — |
| 11 | Oferece outro; volta ao 1º e pergunta entrada | Sem regra | ✅ | — |
| 12 | Duas opções de horário | Sem regra | ✅ | — |
| 13 | Videochamada | Já tinha | ✅ reforçado | — |
| 14 | Sabe dia/horário da loja | Já tinha (data e hora entram no prompt) | ✅ | — |
| 15 | Responde fora do horário | Não achei trava no código **[inferido]** | ✅ texto | ensaio à noite confirma |
| 16 | Áudio: 3 áudios curtos | `sendWhatsApp(..., foi_audio)` existe; comportamento não verificado | ❌ | 🔧 fora do escopo do prompt |
| 17 | Mensagem ilegível: avisa e pede para escrever | Só regra de "não perdido" | 🟡 | 🔧 depende de a mensagem chegar à Clara (não verificado no `receive-leads`) |
| 18 | "A procura está alta" (urgência leve) | Não tinha | **Não incluído** de propósito: afirmação que não dá para verificar | — |
| 19 | Pede o nome se não sabe | Já tinha | ✅ | — |

Resultado: **13 resolvidos só com prompt**, 3 parciais, **3 dependem de código** (1, 4, 16) e 1 foi deixado de fora de propósito (18).

---

## Parte C — O que o prompt NÃO resolve (precisa de código)

Cada item: como é hoje **[verificado]**, como o Skalo faz **[observado]**, o que o código teria que fazer.

### 1. Dividir a resposta em balões 🔧
- **Hoje:** uma única mensagem (`ai-sdr/index.ts`, ao final de `continue_conversation`).
- **Skalo:** 2 a 4 balões curtos por turno (9 de 9 conversas).
- **Código:** o prompt pediria um separador (uma linha só com `---`), e o `ai-sdr` dividiria nesse marcador e enviaria cada parte com ~1 s de pausa, gravando cada uma no histórico. Cuidados: não quebrar o vínculo `wamid` (status entregue/lido), a ordem de chegada e a trava anti-duplicidade de 40 s.
- **Risco:** médio (mexe no envio). **Sem isso:** a Clara responde certo, mas em bloco.

### 2. Primeira mensagem (lead de portal ou formulário) por template 🔧
- **Hoje:** `init_conversation` gera o texto com a Gemini e envia como **texto livre**; a instrução e o texto de reserva dizem "Clara" **[verificado]**. Se o cliente nunca escreveu, o WhatsApp só aceita template aprovado: o texto livre pode ser recusado.
- **Skalo:** manda uma mensagem pronta com nome, consultor e veículo; **nas 2 conversas vistas o campo do consultor saiu vazio** e uma delas não foi entregue.
- **Código:** decidir pelo critério de janela de 24 h que já existe em `clara-sugerir-abertura`: dentro da janela, texto livre; fora, template aprovado (`retomar_conversa` tem só 1 variável, o nome). Para citar o veículo, precisa de **novo template aprovado pela Meta** (prazo de aprovação externo).
- **Risco:** a confirmar no histórico real quantas aberturas hoje falham por isso.

### 3. Aviso à equipe em modelo fixo, e a IA continuar atendendo 🔧 (item mais importante)
- **Hoje:** `solicitar_atendimento_humano` **desliga a Clara** (`ai_enabled = false`) e avisa por WhatsApp, sino e e-mail com um texto simples: nome, telefone, motivo **[verificado]**.
- **Skalo:** a IA gera o aviso e **continua atendendo** (o selo segue "IA Ativa"); modelo fixo de 12 blocos (cliente, necessidade, status, visita, motivo com a frase do cliente, forma de pagamento, troca, próximo passo, dados coletados, canal, vendedor, rodapé), **3 tipos** (atendimento, agendamento, simulação) e **6 status** (Ajuda Humana Necessária, Visita Agendada, Ficha, Cliente Quente, Cliente Quente Indeciso, A Caminho).
- **Diferença de fundo:** na Clara, "pedir ajuda" **encerra** a IA nesse lead; no Skalo **não encerra**. Por isso a regra "diz que o consultor confirma e continua atendendo" do prompt v2 **não se cumpre sozinha**: depois do aviso a Clara fica muda.
- **Código:** (a) separar "avisar a equipe" de "desligar a IA" (desligar só em consignação, seguro, consórcio e frustração); (b) montar o aviso com os campos do lead; (c) ler também a ficha (forma de pagamento, carro do cliente, simulação), que a Clara hoje **não lê**.
- **Decisão sua:** a Clara continuar atendendo depois do aviso, ou parar como hoje? (No Skalo a IA continua, e vendedor que escreve pausa a IA.)

### 4. Persona fixa no código 🔧
- **Hoje:** o nome "Clara" está **no código** do `init_conversation` (instrução e texto de reserva), além do prompt. Trocar para "Adriana" só no prompt deixa a 1ª mensagem do lead novo dizendo "Clara".
- **Código:** ler o nome da persona de uma configuração única.

### 5. Retomada, resgate e lembrete ⚙️
- **Hoje:** retomada automática da Clara após 2 h sem resposta de atendente (cron a cada 10 min, ativo).
- **Skalo:** retomada **desligada** (prazo 24 h); resgate de lead sem responsável após 12 h **ligado**; lembrete de visita 2 h antes, verificado a cada 5 min.
- **Ação:** é configuração/agendamento, **não** prompt. Desligar o cron exige autorização separada.

### 6. Mensagem ilegível chegar à Clara 🔧 (não verificado)
- O prompt v2 manda avisar e pedir para escrever. Se áudio sem transcrição ou imagem sem legenda nem chegar ao `ai-sdr`, o cliente fica sem resposta e a regra nunca roda. **Precisa conferir o `receive-leads`.**

### 7. Ficha do lead no contexto 🔧
- A Clara não lê forma de pagamento, carro do cliente, resumo, observações nem simulação. Sem isso ela pode repetir pergunta que o vendedor já respondeu. Bloco "ficha" marcado como dados, em PR separado (já na minha lista).

### 8. Fotos: 2–4 × até 5 ❌ (detalhe)
- O prompt pede 2 a 4; a ferramenta manda até 5 fotos e os vídeos. Para igualar, limitar no código.

---

## Parte D — Riscos do prompt v2 (para testar)

1. **Preço na 1ª resposta:** só vale se o estoque trouxer o dado. Testar um carro sem preço cadastrado: deve dizer "o consultor confirma", não inventar.
2. **Exemplos copiados:** os carros dos exemplos são fictícios; o teste deve confirmar que a Clara não os cita como se fossem do estoque.
3. **Consignação:** a regra de nunca falar valor foi mantida; testar que a nova regra de preço **não vaza** para o fluxo de consignação.
4. **Obediência da Gemini** pode diferir da do Skalo: só o ensaio mostra.
5. **Persona "Adriana":** se escolhida, só vale por completo depois do item 4 da Parte C.

---

## Parte E — Ordem sugerida

1. **Agora (só decisão):** preço (A), nome (B), retomada de 2 h (C), fotos (D), "Clara continua após aviso?".
2. **Prompt v2** com "autorizo" específico e teste no lead Dryka Digital (roteiro no `PLANO`).
3. **PR de código 1 (pequeno e seguro):** persona lida de configuração; limite de 2–4 fotos.
4. **PR de código 2:** separar "avisar" de "desligar a IA" + aviso em modelo fixo + bloco de ficha.
5. **PR de código 3:** balões e template na 1ª mensagem (precisa de template novo aprovado na Meta).

**Confirmar com fonte oficial:** aprovação e custo de template na Meta (categoria e variáveis); o prompt real do Skalo, só o suporte dele entrega.
