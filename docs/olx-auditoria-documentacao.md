# Auditoria da documentação OLX x nosso CRM

**Data da auditoria:** 09/12/2026. **Fonte:** `https://developers.olx.com.br/`, lido pelo Chrome da Adriana
(o WebFetch recebe HTTP 403 nesse site). Cada fato traz a página e a data de "Última atualização"
que o próprio portal mostra. **Complementa** `docs/olx-integracao.md` (que tem o histórico, o de/para de
campos e o formato do envio); aqui está o mapa completo da documentação e a comparação com o que existe.

Rótulos: **[CONFIRMADO]** = escrito na documentação oficial · **[INTERPRETAÇÃO]** = conclusão minha ·
**[A CONFIRMAR COM A OLX]** = a documentação não responde ou se contradiz.

---

## 1. Mapa do portal (o que existe)

| Área | Página | Atualizada em | Lida? |
|---|---|---|---|
| Importação de anúncios (visão geral) | `/anuncio/home.html` | 09/09/2024 | Sim |
| OAuth | `/anuncio/api/oauth.html` | — | **Parcial**: o texto veio cortado antes da seção "Chave de acesso" (troca do código pelo token e validade). Essa parte foi lida em sessão anterior, não nesta |
| Listagem de publicações | `/anuncio/api/published_ads.html` | 12/08/2025 | Sim |
| Status da importação | `/anuncio/api/publishing_status.html` | — | Lida em sessão anterior (seção 13 do outro doc) |
| Status do anúncio por `list_id` | `/anuncio/api/published_ads_status.html` | 01/07/2026 | Sim |
| Destaques (aplicar) | `/destaque/bumps_put.html` | — | Sim |
| Destaques (consultar) | `/destaque/bumps_get.html` | — | **Não lida** |
| Saldo e limites | `/destaque/balance_ads.html` | 06/09/2023 | Sim |
| Leads: como integrar | `/lead/how_to.html` | 03/06/2025 | Sim |
| Leads: formato | `/lead/leads.html`, `/lead/leads_enriched.html` | 07/04/2026 | Sim |
| Leads: contato/homologação | `/lead/support.html` | 09/09/2024 | Sim |
| Chat | `/chat/home.html`, `oauth_chat`, `receive_message`, `send_message` | 25/09/2024 | Sim |
| Webhooks | `/webhooks/*` (4 páginas) | 24/06/2024 a 29/05/2025 | Sim (a página de configuração veio cortada no fim: "Tipos de Notificação") |
| Histórico Veicular | `/hv/home.html` | — | Só a página inicial. **Não li** "via importação" nem "administração do HV" |
| Renovação de anúncios | `/renewals/home.html` | — | Sim (cortada no final, em "Observações") |
| FAQ (rate limit, categoria, imagens, inferência) | `/faq/*` | 06/09 e 06/10/2023 | Sim |
| Novidades | `/novidades/home.html` | 30/03/2026 | Sim: "Nenhuma novidade" |

Contato oficial citado em todo o portal: `suporteintegrador@olxbr.com`.

---

## 2. Estoque: o que a documentação diz

### 2.1 Autenticação (OAuth)
- **[CONFIRMADO]** Aplicativo registrado por e-mail à OLX; autorização em `https://auth.olx.com.br/oauth`;
  `scope` separado por espaço. Escopos: `basic_user_info`, `autoupload` (estoque), `autoservice`
  (configurar recebimento de leads e webhooks), `chat`. O código de autorização expira em 10 min e não
  pode ser reutilizado.
- **[CONFIRMADO]** Limite de taxa: 5.000 requisições por minuto **por IP** em `apps.olx.com.br`; estourou,
  bloqueio de 10 min com HTTP 429 (`/faq/rate_limit.html`, 06/10/2023).

### 2.2 Envio
- **[CONFIRMADO]** Importação por API `PUT /autoupload/import`; exclusão por `operation: "delete"`;
  consultar o lote por token (vale 7 dias, depois 404); consultar o anúncio por `list_id` não expira
  (`/anuncio/api/ads.html`, 11/09/2024).
- **[CONFIRMADO]** Uma vez inserido numa categoria, o anúncio **não troca de categoria**; para mudar, retira e
  envia de novo (`/faq/category.html`).
- **[CONFIRMADO]** Imagens: até 5 MB, JPG/GIF/PNG, **mínimo 50×50 e máximo 2160×3840 px**
  (`/faq/images.html`, 06/09/2023).
- **[CONFIRMADO, texto escrito para arquivo JSON/XML]** Se um identificador some e volta, a OLX conta como
  **nova inserção**; "é crítico que um anúncio sempre esteja disponível com o mesmo identificador"
  (`/faq/xml_json_insertion.html`). **[INTERPRETAÇÃO]** Pelo nome da página, o texto descreve a importação
  por arquivo; por API a operação é explícita (`insert`/`delete`). Mesmo assim, reenviar um id já removido
  deve consumir vaga de novo.

### 2.3 Três vocabulários de status (a documentação mistura)
| Onde | Valores | Para que serve |
|---|---|---|
| Status da **importação** (token) | `pending`, `done`; por anúncio `pending`, `queued`, `accepted`, `refused`, `error` | Jornada até publicar |
| Status do **anúncio** por `list_id` | `pending`, `accepted`, `refused`, `deleted` (+ `url`, `last_update`, `message`) | Situação depois de publicar |
| **Listagem** de publicações | `pending_review`, `published`, `deleted`, `refused` | Auditar o inventário todo |
| **Webhook** AD_STATUS | `pending_pay`, `pending_review`, `accepted`, `refused`, `published`, `published_pending_review`, `deleted`, `sold`, `deleted_sold`, `expired`, `undeleted`, `expired_reviewed` | Cada mudança, em tempo real |

- **[CONFIRMADO]** `pending_pay` = "anúncio inserido **fora do limite de contrato**" (é a aba "Acima do Limite"
  do painel). `accepted` = ativado, mas a URL "pode levar alguns minutos para aparecer no site".
- **[CONFIRMADO]** Motivos de recusa (`reason_tag`): `GENERIC_REFUSED`, `REFUSED_SUSPECT_AUTOS`,
  `REFUSED_SUSPECT_DUPLICATES`, `REFUSED_SUSPECT_PRICE`, `REFUSED_SUSPECT_FRAUD`, `REFUSED_SUSPECT_ITEMS`,
  `REFUSED_SUSPECT_LINK_TAGS`, `REFUSED_SUSPECT_USER`, `REFUSED_SUSPECT_CATEGORY`, `REFUSED_SUSPECT_CART`
  (corpo de telefone suspeito), `REFUSED_SUSPECT_EMAIL`, `REFUSED_SUSPECT_IP`, `REFUSED_DENOUNCED`,
  `AUTOS_FRAUD_MODEL`, `AWAITING_PROCESSING`, entre outros (`/webhooks/notifications_ad_status.html`, 26/06/2024).

### 2.4 Webhook de status
- **[CONFIRMADO]** Configuração: `POST https://apps.olx.com.br/autoservice/v1/notification` com
  `{method, url, media_type: "application/json", token}`; consultar/alterar/excluir em
  `/autoservice/v1/notification/{id}`. Está marcado como **beta** ("poderá sofrer modificações").
  A OLX "envia um evento para essa URL" a cada modificação feita pela OLX, pelo integrador ou pelo cliente.
- **[A CONFIRMAR COM A OLX]** Escopo exigido: a página de configuração diz `autoupload`; a página de OAuth diz que
  `autoservice` cobre "recebimento de leads e **envio de webhooks**".

### 2.5 Listagem e consulta
- **[CONFIRMADO]** `GET /autoupload/v1/published` (cabeçalho `Authorization: Bearer`), paginado por `page_token`/
  `next_token`, até 200 por página, filtro `ads_status`. Devolve `id` (o nosso), `list_id`, `status`.
  `list_id` ausente = anúncio novo, ainda em aprovação.
- **[CONFIRMADO]** `GET /autoupload/ads/{list_id}` devolve `status`, `message`, `url`, `last_update`.
- **[A CONFIRMAR COM A OLX]** A tabela dessa página lista `access_token` como cabeçalho, mas o exemplo usa
  `Bearer`. O exemplo é o que funciona nas outras APIs.

### 2.6 Plano, saldo e destaque
- **[CONFIRMADO]** `GET /autoupload/balance` devolve `ads {performed, available, total}` e
  `bumps {plan, additional}`; HTTP 410 se o plano não controla limite.
- **[CONFIRMADO]** `PUT /autoupload/v1/bump/ad/{list_id}`: 403 sem saldo, 422 se já aplicado; reaplicação só
  após 7 dias; a resposta traz `next_bumps` (de 1 a 5 datas futuras em que o destaque se repete).
- **[CONFIRMADO NO PAINEL, 09/12/2026]** O painel mostra "Destaque Ouro utilizados 0 de 6" e o `saldo` da API
  mostra 6 bumps no plano. **[INTERPRETAÇÃO]** "Destaque Ouro" é o nome comercial dos `bumps` do plano.
  A API usa o nome do plano "Plano Profissional - Veículos 30"; você contratou o "Plus Empresa" (30 anúncios, 6 destaques).
  O nome do plano na API difere do nome comercial.

### 2.7 Renovação e Histórico Veicular
- **[CONFIRMADO]** `PATCH /autoupload/v1/ads/renewals` com `{list_ids: [...]}` (1 a 100) reativa anúncios
  **expirados**, mantendo o histórico e o id. Erros por anúncio: `AD_NOT_FOUND`, `AD_NOT_EXPIRED`.
  **[A CONFIRMAR COM A OLX]** Em quantos dias um anúncio expira: não achei nas páginas lidas.
- **[CONFIRMADO]** O Histórico Veicular (multas, IPVA, gravame etc.) pode ser ativado na importação ou por rotas
  próprias; dá um selo ao anúncio. **Não li** os detalhes nem o custo.

---

## 3. Leads e chat: o que a documentação diz

### 3.1 Leads por API (`/lead/*`)
- **[CONFIRMADO]** Para integrar não precisa abrir chamado: configuramos a URL por API,
  `POST https://apps.olx.com.br/autoservice/v1/lead` com `{url, token?}` e escopo **`autoservice`**.
  A OLX exige **um endpoint único por anunciante** (ex.: `.../olx/lead/TOKEN`).
  Alternativa: pedir à OLX, com endpoint pronto, anunciante de teste e CNPJ (`/lead/support.html`).
- **[CONFIRMADO]** Cada lead chega como `POST` JSON, **um por vez**. Campos obrigatórios: `source`
  (`whatsapp`, `telefone`, `chat`, `financing`, `olx`), `listId`, `linkAd`, `name`, `email`, `message`,
  `createdAt`. Opcionais: `adId` (o **nosso** id; vazio se o anúncio foi criado direto no portal), `phone`
  (até 13 dígitos, com ou sem DDD), `adsInfo` (detalhes do anúncio, para Autos 2020/2040/2060),
  `buyerHistory` (histórico do comprador e carro de troca), `externalId`.
- **[CONFIRMADO]** Entrega: HTTP 2xx = recebido; 3xx/4xx/5xx = erro. **Timeout de 5 segundos.**
  **"A OLX não tem política de reenvio ou reprocessamento"** de lead não recebido. Recomenda devolver um `responseId`.
- **[CONFIRMADO]** Cada conta recebe lead por e-mail **ou** por chat, conforme a configuração dela.

### 3.2 Chat (`/chat/*`)
- **[CONFIRMADO]** Escopo `chat`. A OLX envia cada mensagem do comprador por webhook (`POST` com `chatId`,
  `message`, `senderType`, `origin` buyer/seller, `name`, `email`, `phone`, `listId`, `messageId`). Cadastro:
  `POST https://apps.olx.com.br/autoservice/v1/chat` com `{webhook}` (**máximo 100 caracteres**).
  IP de saída da OLX para liberar no firewall: **54.162.151.93**.
- **[CONFIRMADO]** Resposta do CRM para o comprador: `POST /autoservice/v1/chat/send` com
  `{textMessage, messageId, chatId}`.
- **[A CONFIRMAR COM A OLX]** Contradição: a página de leads (22/04/2024) diz que o lead de chat é "apenas
  uma notificação" e que "para responder, o anunciante deverá acessar o portal"; a página de chat (25/09/2024)
  documenta a resposta pela API. A de chat é a mais nova, mas não testei.

---

## 4. Comparação com o nosso CRM

Verificado lendo o código em 09/12/2026 (`supabase/functions/olx-auth`, `olx-sync`,
`_shared/lead-portal.ts`, `portais-email-leads`, `ai-sdr`).

| Tema | Documentação | Nosso sistema hoje | Situação |
|---|---|---|---|
| Escopos do OAuth | `autoupload`, `autoservice`, `chat` | `olx-auth` pede só `autoupload` (padrão de `OLX_SCOPE`) | **Falta** `autoservice` (leads/webhook) e `chat` |
| Envio / exclusão | `PUT /import`, `operation` | Implementado e **testado em produção** (Corolla aceito: `statusCode 0`) | OK |
| Formato do anúncio | `phone`/`mileage` numéricos, `subject`, `params` | Corrigido na PR #101 | OK |
| Saldo | `GET /balance` | Ação `saldo` (30/30 vagas, 6 bumps) | OK |
| Status | 3 consultas + webhook | Só a consulta do lote (`import/{token}`), agora com resposta bruta (PR #103) | **Parcial** |
| Anúncio do Corolla | Fica `pending` até a OLX processar | **Resolvido em 09/12/2026:** `pending` por ~28 min, depois `accepted` e publicado (list_id 1559784106). Nunca esteve travado | OK |
| Webhook AD_STATUS | Dá status, `reason_tag` e URL em tempo real | **Não configurado**; não existe função receptora | **Falta** |
| Listagem `/v1/published` | Auditoria do inventário todo | **Não usamos** | **Falta** |
| Consulta por `list_id` | `url`, `last_update`, `message` | **Não usamos**; não há coluna para a URL | **Falta** |
| Limite do plano | 30 vagas; excedente vira `pending_pay` | Limite fixo 30 no código + conferência do saldo antes de enviar; mais novo primeiro | OK para o teste |
| Tamanho das fotos | máx. 2160×3840 px, 5 MB | `conferirFotos` checa só acessibilidade, tipo e bytes (HEAD). **Não checa dimensões** | **Falta** (risco de recusa) |
| Foto duplicada/limite | até 20 | Deduplica e corta em 20 | OK |
| Tratamento de 429 | bloqueio de 10 min | **Não conferi** se há tratamento | A verificar |
| Idempotência / reenvio | id sumiu e voltou = nova inserção | `olx_anuncios.id` é fixo por veículo; `publicar` usa upsert sem duplicar | OK; atenção ao reenviar após `remover` |
| Retirada ao vender | exclusão por `delete` | Existe `remover` manual; **sem automação** quando o carro é vendido | **Falta** |
| Expiração e renovação | `PATCH /renewals` | **Não implementado** | **Falta** |
| Destaque | `PUT /v1/bump/ad/{list_id}` | Só o saldo; **sem ação de aplicar** (decisão de quais 6 pendente) | **Falta** |
| Histórico Veicular | selo, ativação por importação | Não usado | Opcional |
| Leads | API: 1 POST por lead, `adId`+`listId`, timeout 5 s, sem reenvio | **Por e-mail** (`portais-email-leads`, leitura IMAP): sem `adId`; o carro vem por texto | Funciona, mas é frágil |
| Lead aciona a Clara? | — | **Não.** `lead-portal.ts` diz "Não manda mensagem ao cliente"; só avisa a equipe. Somente `receive-leads` chama a `ai-sdr` | **Falta** |
| Chat OLX | webhook + resposta pela API | Não integrado | **Falta** |

---

## 5. Considerações (ordem sugerida)

1. ~~Descobrir por que o Corolla não saiu de `pending`.~~ **Resolvido (09/12/2026):** era só a fila da OLX. Envio às 19:08 UTC,
   `accepted` e publicado às ~19:36 UTC (cerca de 28 min), sem erro. Conclusão antiga ("travado") estava errada.
   Lição: contar ~30 min de fila antes de suspeitar; `pending` com `message: []` é normal.
2. **Fotos: validar dimensões antes do lote.** O limite é 2160×3840 px e não o conferimos. Foto grande demais
   pode virar recusa só depois do envio. Medir as fotos do R2 (cabeçalho da imagem) antes de publicar.
3. **Configurar o webhook de status** (escopo a confirmar). Resolve de uma vez o "limbo" do `pending`: passamos
   a receber `published`, `refused` + motivo e a URL, sem consultar. Precisa de uma função receptora nova com
   `verify_jwt = false` e o `token` combinado validado no cabeçalho, mais uma linha em `docs/edge-functions-rules.md`.
4. **Leads pela API em vez do e-mail.** Ganha o `adId` (liga o lead ao carro exato), dados do comprador e
   o `source` (whatsapp/telefone/chat/financiamento). Cuidados: responder 2xx em menos de 5 s, **gravar o corpo bruto primeiro**
   (a OLX não reenvia) e deduplicar por `externalId`. Exige refazer a conexão OAuth com `autoservice` (a conexão atual só tem `autoupload`).
   Manter a leitura por e-mail como reserva até validar.
5. **Decisão sua: a Clara atende lead da OLX?** Hoje não atende, só a equipe é avisada (regra de 07/12/2026 em `lead-portal.ts`).
   Quando o lead da OLX chegar com telefone, a Clara poderia abrir a conversa no WhatsApp. A janela de 24 h do
   WhatsApp exige modelo aprovado para a primeira mensagem (item 5 da lista de código da Clara).
6. **Chat da OLX com resposta da Clara** é a opção mais forte (responde onde o cliente perguntou), mas depende de a OLX confirmar
   a resposta pela API, do escopo `chat` e de uma função nova. Não construir antes dessas respostas.
7. **Ciclo de vida:** retirada automática de vendidos, reconciliação diária com `/v1/published` e renovação de expirados.
   Sem isso o estoque da OLX diverge do nosso sem ninguém ver.
8. **Destaque:** são 6 para 30 carros, e o destaque só se reaplica após 7 dias. Definir a regra (ex.: os mais novos ou os de maior margem)
   antes de construir a ação.

## 6. Perguntas para a OLX (a 1 já foi respondida) (`suporteintegrador@olxbr.com`)

1. ~~Prazo de processamento~~ respondido pela prática: ~28 min entre o envio e a publicação (09/12/2026). Não precisa perguntar.
2. Qual escopo cria o webhook de status: `autoupload` ou `autoservice`?
   **Resposta da OLX (11/12/2026, colada pela Adriana): PARCIAL.** Só repetiu as definições: `autoservice` = configuração de
   recebimento de leads e envio de webhooks (de leads/chat); `autoupload` = integração de anúncios; a página "Configuração de
   Notificações" trata de status de anúncios importados. **Leitura minha (inferida): o webhook de STATUS do anúncio cai em
   `autoupload`**, que é o escopo que já pedimos. Não foi dito com todas as letras.
3. O chat tem resposta pela API (`/chat/send`), ou só notificação, como diz a página de leads?
   **Resposta da OLX (11/12/2026): PARCIAL.** Confirmou que `POST https://apps.olx.com.br/autoservice/v1/chat/send` está
   documentado ("Respondendo a um chat, CRM → OLX") com `Authorization: Bearer`, e que o escopo `chat` dá acesso à configuração
   e ao recebimento das mensagens. **Não explicou** a contradição com a página de leads nem as regras de liberação dos escopos
   para o envio. Continua NÃO testado: só dá para saber enviando uma resposta real com as credenciais.
   As perguntas 4 a 7 **provavelmente nunca foram enviadas**: as notas de 10/12 dizem que o e-mail cobria a 2 e a 3 (não
   conferi o texto enviado). Corrigido em 11/12: antes esta linha dizia "não foram respondidas", o que sugeria descaso da OLX.
4. Em quantos dias um anúncio de carro expira?
   **Pesquisado no portal em 11/12/2026 (lido pelo Chrome, `/renewals/home.html` e `/anuncio/api/ads.html`): NÃO consta.** Só
   há o prazo do token de importação (7 dias; depois a consulta dá 404; a consulta de status do anúncio não expira).
   Só se descobre observando o anúncio do Corolla (publicado em 09/12) ou perguntando.
5. `regdate` é o ano do modelo ou o de fabricação?
   **Pesquisado em 11/12/2026 (`/anuncio/api/autos/sub_auto.html`): a documentação diz só "Ano do veículo"** (faixas antigas
   por década, exemplos "1988" e "2001"). Não distingue fabricação de modelo. Hoje enviamos o ano do MODELO (`montar.ts`).
   **FECHADO em 11/12/2026: a Adriana confirmou que é o ano do MODELO** (informado por ela no chat, vindo da OLX; não vi o
   e-mail). O que enviamos já está certo. Obs.: o aviso "Perguntar à OLX antes de publicar" em `olx-sync/montar.ts`
   (`AVISOS_GERAIS`) ficou desatualizado; remover na próxima mexida em `supabase/functions/olx-sync` (mexer lá redeploya só ela).
6. Existe ambiente de testes ou homologação para o `autoupload` e para os leads?
   **Respondido pelo portal em 11/12/2026 (`/lead/support.html`):** para LEADS não precisa abrir chamado: a URL se configura por
   API. Para homologação a OLX pede: endpoint de homologação pronto, um anunciante que use o sistema (ele recebe leads de teste
   na conta dele; **o anunciante somos nós**) e o CNPJ dele. Para `autoupload` o portal não cita ambiente de testes (o Corolla
   foi testado direto em produção, 09/12).
7. "Destaque Ouro" do painel é o mesmo `bump` da API?
   **Interpretação já registrada na seção 2.6** (painel "6 de 6" = saldo de 6 bumps da API). Pode ser confirmado na prática
   aplicando 1 destaque; a OLX não precisa responder.

## 7. Limites desta auditoria

- Não testei nenhum endpoint de leitura nem de escrita novo; tudo acima vem da **leitura** da documentação e do código.
- Páginas **não lidas ou cortadas:** troca do código pelo token no OAuth, `bumps_get`, HV (importação e administração),
  fim da página de renovação, fim da página de configuração de webhooks.
- A documentação pode estar atrasada em relação à API real (várias páginas têm data de 2023 e 2024).
- Nenhum dado de cliente foi usado neste documento.
