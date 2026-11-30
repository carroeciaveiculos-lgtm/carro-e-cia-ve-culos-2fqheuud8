# Plano — simulador vira lead + 3 posts orgânicos por dia (27/11/2026)

Pedido da Adriana (27/11/2026): "autorizo começar pelo simulador vira lead, e pelos tipos de anúncios
orgânicos, planeje automatizar a publicação dos anúncios de todos os veículos em estoque sendo 3 por dia
sem repetir usando o modelo padrão de 3 imagens e incluir no rodapé da imagem o WhatsApp da Clara,
imagem padrão + CTA WhatsApp Clara + legenda".

Status: **plano, nada implementado.** Legenda: **[V]** verificado (fonte e hora), **[I]** inferido,
**[?]** precisa da Adriana.

---

## Parte A — Simulador de financiamento vira lead

### Como é hoje [V] (código e banco, 27/11/2026)

- Dois simuladores: página `/financiamento` (`src/pages/FinanciamentoAuto.tsx`) e o botão
  "Simular Financiamento" na página do veículo (`src/pages/Veiculo.tsx`).
- Ao clicar em "Enviar simulação pelo WhatsApp": grava uma linha em `simulacoes` **sem nome e sem
  telefone** e abre o WhatsApp da Clara com o texto da simulação já escrito.
- O lead só nasce se o cliente **apertar enviar** no WhatsApp (`receive-leads`, origem `site_whatsapp`).
- Números: 14 simulações desde julho (2–4 por mês). **Nenhum** lead com campanha de simulação: os 5
  leads `site_whatsapp` em 90 dias vieram de `bottom_nav`, `botao_veiculo` e `floating_whatsapp`.
  **[I]** quem simula, em geral, não envia a mensagem — e some sem deixar contato.
- Correção do que eu disse antes: o simulador **já** leva ao WhatsApp da Clara; o que falta é guardar o
  contato de quem desiste no caminho. O volume é pequeno (≈3 por mês), então o ganho é modesto.

### Como fica (proposta)

1. Antes do botão, dois campos: **Nome** e **WhatsApp** (obrigatórios) + frase "Nossa equipe te manda
   a simulação".
2. Ao clicar: o site envia nome, telefone, veículo e a simulação para `receive-leads` (o mesmo caminho
   que o formulário de contato usa: já evita lead duplicado pelo telefone) com origem **`site_simulador`**.
   A linha em `simulacoes` passa a guardar `cliente_nome` e `cliente_telefone` (as colunas já existem).
3. Depois, abre o WhatsApp da Clara como hoje. Se o cliente enviar, a conversa cai no mesmo lead.
4. O Pedro recebe o aviso de lead novo que já existe (`aviso-lead-novo`), com o rótulo "Site (simulador)".

Arquivos: `FinanciamentoAuto.tsx`, `Veiculo.tsx`, um service novo (`src/services/simulacao-lead.ts`),
rótulo em `aviso-lead-novo` e `daily-report-cron`, rótulo no painel de leads. **Sem migração de banco**
(a coluna `origem` não tem trava de valores — conferido em 27/11).

### Limites e riscos

- **A Clara não pode mandar a primeira mensagem** para quem não falou com ela: a Meta exige um modelo
  de mensagem aprovado para isso. Por isso o texto diz "nossa equipe", e quem chama é o Pedro. Fazer a
  Clara chamar sozinha = etapa própria (modelo novo na Meta + mexer no prompt, que exige "autorizo").
- Formato do telefone: o formulário normaliza o número; o WhatsApp grava o número como a Meta manda.
  **[I]** pode sobrar 9º dígito diferente e virar 2 leads. Teste obrigatório antes do merge.
- Campo obrigatório reduz quem simula. Alternativa: campos opcionais (só vira lead quem preencher).

---

## Parte B — 3 posts orgânicos por dia, todos os veículos, sem repetir

### O que já existe [V] (código e banco, 27/11/2026)

| Peça | Estado |
|---|---|
| Criativo "Padrão Carro e Cia" (`src/lib/criativo-padrao.ts`) | Pronto, formatos 1:1, 4:5 e 9:16. Usa **4 fotos** (`FOTOS_DO_CRIATIVO = 4`). Rodapé hoje: "Valores e disponibilidade sujeitos a alteração sem aviso prévio". **Não tem o WhatsApp da Clara.** |
| Geração do criativo | **Só no navegador**, botão "Gerar criativos" no cadastro de cada veículo. **0 de 25** veículos disponíveis têm criativo gerado. |
| Esteira (`esteira-proximo-post`, a cada 15 min) | Ligada (`esteira_config.ativa = true`, 2 por dia, 10:00 e 18:00). Monta **carrossel de fotos**, um item por vez, e **espera aprovação**. Parada desde 10/11 com 2 rascunhos do RMY1D06. |
| Publicação (`publicar-social`, a cada 15 min) | Funciona: 7 posts publicados entre 05/11 e 25/11. |
| Rodízio sem repetir | Já previsto: origem `auto_rodizio` + `ciclo` + trava `social_posts_auto_unico` (mesmo veículo não ganha post igual no mesmo ciclo). |

### Como fica (proposta)

1. **Rodapé do criativo** ganha a linha "Chame a Clara no WhatsApp **(34) 99738-4177**" com o ícone do
   WhatsApp, em todos os formatos (no 9:16, dentro da área segura). O aviso de valores continua.
2. **Gerar o criativo de todo o estoque de uma vez**: botão no painel que roda no navegador do operador,
   veículo por veículo, usando as primeiras fotos do cadastro (capa primeiro). Quem quiser trocar fotos
   continua usando o cadastro. Sem isso, a esteira não tem o que postar (0 de 25 prontos).
3. **Esteira passa de carrossel de fotos para o criativo padrão**: 3 veículos diferentes por dia, em 3
   horários (sugestão 10:00, 14:00 e 19:00), cada um em Instagram e Facebook (feed 4:5).
4. **Sem repetir**: cada veículo disponível sai 1 vez por rodada; com 25 carros, uma rodada leva ≈9 dias
   e então recomeça (ciclo + 1). Veículo novo entra na frente. Vendido, devolvido ou sem foto sai da fila na
   hora. Antes de publicar, confere de novo status e preço (se mudou, o post não sai e a equipe é avisada).
5. **Legenda**: texto do veículo já existente (`montarLegendaSocial`) + CTA da Clara:
   - Facebook: link `wa.me` da Clara com texto "Vi no Facebook o <veículo>" (o link é clicável).
   - Instagram: **[I]** link na legenda não é clicável no Instagram. Vai o número escrito + "link na bio";
     o texto pronto do WhatsApp diz "Vi no Instagram", para a Clara gravar a origem certa.
6. **Aprovação**: começa com aprovação (o item aparece em Aprovações e a equipe aprova). Vira automático só
   depois do critério que você aprovou em 07/11 (3 posts bons + 7 dias sem correção), e você liga.

### Etapas (cada uma com antes → depois e "autorizo")

| # | Etapa | Toca em | Pedido separado? |
|---|---|---|---|
| B1 | Rodapé com WhatsApp da Clara | `criativo-padrao.ts` | não |
| B2 | Gerar criativo do estoque em lote | painel (novo botão) | não |
| B3 | Esteira usa o criativo, 3 por dia, rodízio | `esteira-proximo-post`, `_shared/esteira.ts`, `montar-post-veiculo` | **sim**: mudar `esteira_config` (3 por dia, horários) é alteração de dados; formato novo pode pedir migração |
| B4 | Legenda + CTA por rede | `_shared/legenda-social.ts` | não |
| B5 | Destravar os 2 rascunhos do RMY1D06 | painel | decisão sua |
| B6 | Artigos na Central de Ajuda | `ajuda_conteudos` | não (autorização permanente) |
| B7 | Ligar o automático | `esteira_config` | **sim** |

### Riscos

- Geração no navegador: o lote precisa do painel aberto até terminar (25 carros ≈ alguns minutos).
- O criativo usa preço: se o preço mudar, o criativo fica velho. A trava do item 4 impede publicar com
  preço diferente; o painel avisa para gerar de novo.
- Limite da Meta para publicar pela API no Instagram (por 24 h): **[?] conferir na documentação oficial**
  antes da B3; 6 publicações por dia (3 no Instagram e 3 no Facebook) devem ficar bem abaixo do limite.

---

## Andamento (28/11/2026)

- **Parte A implementada na branch `feat/simulador-vira-lead`** (sem commit em 28/11): campos Nome e
  WhatsApp **obrigatórios** (proposta do plano), service `src/services/simulacao-lead.ts`, componente
  `SimulacaoContatoCampos`, entrada de formulário do `receive-leads` aceita `observacoes`, `veiculo_id`,
  `campanha` e grava o telefone do simulador como a Meta (55 + DDD + 8 dígitos; procura também a forma
  com o 9 antes de criar). Essa entrada passou a devolver só o `lead_id` (antes devolvia a linha inteira do
  lead a quem mandasse um telefone). Selo "Simulador" no Kanban; rótulo no aviso ao Pedro.
  Lint e build OK; regra do telefone testada à parte. **Falta: teste na tela e, depois do merge, 1 lead de
  teste real** (avisa o Pedro de verdade).
- **2 rascunhos do RMY1D06 descartados** em 28/11 (mesmo efeito do botão "Pular veículo"; backup das
  linhas guardado antes). A esteira prepara o próximo carro como rascunho (nada sai sem aprovação).
- **Data de saída dos 32 carros antigos: NÃO preenchida.** [V] 28/11: o histórico de status começa em
  29/09/2026 e não tem nenhum deles; `updated_at` foi mexido em lote (20/07, 05/08, 04/09); a retirada dos
  portais (`sync_log` close) existe só para 17 e às vezes é anterior ou muito posterior à última edição.
  Preencher seria inventar data. Opções: a equipe informar as datas reais (planilha com as 32 placas) ou
  deixar "—" como está.

- **Tela local testada em 28/11** (`/financiamento-auto`, porta 8090): campos Nome e WhatsApp aparecem, botão
  fica travado até preencher e destrava depois. O envio NÃO foi clicado (criaria lead real e avisaria o Pedro).
- **Modelo `simulacao_site_clara` enviado à Meta em 28/11** (id 1476292330585679, Utilidade, em revisão),
  autorizado pela Adriana. Texto: "Olá, {{1}}! Aqui é a Clara, da Carro e Cia Veículos. Recebemos a simulação
  de financiamento que você fez no nosso site para o {{2}}. ..." + botões "Quero continuar" / "Não tenho
  interesse". **Ainda não é enviado por nada.** Regra confirmada pela Adriana: esperar **5 minutos** e só mandar
  se o cliente não tiver escrito. Pré-requisito: corrigir a falta de senha do `send-whatsapp` (próximo PR).
- **29/11/2026:** modelo aprovado; envio automático em 5 min **ligado** (PR #60, cron `simulador-clara-cron-job`). Fecha as
  pendências de 28/11 acima ("ainda não é enviado", "pré-requisito send-whatsapp" — PR #59 no ar).
- **30/11/2026:** artigo da Central de Ajuda atualizado (envio ligado). Nenhum envio real ainda (0 leads do simulador desde 29/11
  17:00 UTC); nenhuma chamada real ao `send-whatsapp` nos logs desde a trava. Ambos a conferir na próxima sessão.

## Decisões da Adriana [?]

1. "Modelo padrão de **3 imagens**": quer dizer **3 fotos dentro do criativo** (hoje são 4), **3 formatos**
   (1:1, 4:5, 9:16) ou **um carrossel com 3 criativos**?
2. Simulador: Nome e WhatsApp **obrigatórios** ou **opcionais**?
3. Horários dos 3 posts (sugestão 10:00, 14:00, 19:00) e se vai também o Stories (9:16) no Instagram.
