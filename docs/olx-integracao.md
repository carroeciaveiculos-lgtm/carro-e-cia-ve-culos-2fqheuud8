# Integração do estoque com a OLX (autos)

**Criado em 08/12/2026.** Estado: **só pesquisa e plano. Nada foi construído e nenhuma credencial existe.**
Fonte única da documentação: <https://developers.olx.com.br/> (lida pelo navegador em 08/12/2026; o servidor
devolve **403** para leitura automática — ver "Becos sem saída").

Este arquivo é a referência técnica atualizável. Ao descobrir algo novo, acrescente com **data e fonte**.

## 1. Resumo em 5 linhas

- A OLX tem **API oficial** para a categoria **Carros, vans e utilitários** (`category = 2020`), marcada "Estável".
- Autenticação **OAuth 2.0**: a OLX registra o nosso aplicativo (por e-mail) e a dona da conta autoriza a conexão uma vez.
- Envio por `PUT https://apps.olx.com.br/autoupload/import`; marca, modelo e versão são **IDs do catálogo da OLX**.
- A conta precisa de **plano Empresa**. Os planos para autônomos (Essencial e Plus) **não podem** usar a API (erro `-6`).
- Anúncio vendido **só sai do ar se enviarmos `delete`**.

## 2. Estado atual no sistema (verificado em 08/12/2026)

| Item | Situação |
| --- | --- |
| Plataforma `olx` em `plataformas` | existe, `ativo = true` |
| `integracao_plataforma` da OLX | **sem linha e sem credencial** |
| Edge Function `olx-*` | **não existe** |
| `publicado_olx` em `veiculos` | flag antiga; **não é fonte de verdade** (usar `sync_log`, regra do projeto) |
| Leads da OLX | chegam por **e-mail** (`portais-email-leads`), não pela API de leads |

## 3. Fatos confirmados na documentação oficial

Páginas lidas em 08/12/2026. Não foi registrada a data de "última atualização" de cada página.

| Fato | Página |
| --- | --- |
| Importação por **API** ou por arquivo **JSON**; XML não atende carros; no JSON, "Carros" aparece como "Em breve" | `/anuncio/home.html`, `/anuncio/json/autos/home.html` |
| Registro do aplicativo: enviar à OLX nome do cliente, nome e descrição do aplicativo, site, telefone, e-mail e **1 a 3 URIs de redirecionamento**; a OLX responde com `client_id` e chave secreta | `/anuncio/api/oauth.html` |
| Autorização em `https://auth.olx.com.br/oauth` (`response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`); o código vale **10 minutos** e não é reutilizável; troca por token em `https://auth.olx.com.br/oauth/token` | `/anuncio/api/oauth.html` |
| Escopo para anúncios: **`autoupload`** (há também `basic_user_info` e escopo de chat) | `/anuncio/api/oauth.html`, `/anuncio/api/import.html` |
| Envio: **`PUT https://apps.olx.com.br/autoupload/import`**, `Content-Type: application/json`, UTF-8, **até 1 MB** por chamada, `access_token` dentro do corpo | `/anuncio/api/import.html` |
| Operação `insert` (insere **ou edita**) e `delete` (despublica); o anúncio continua no ar até receber `delete` com o mesmo `id` | `/anuncio/api/import.html` |
| `id` do anúncio: regex `[A-Za-z0-9_{}-]{1,19}` (**máx. 19 caracteres**), único no JSON | `/anuncio/api/import.html` |
| Campos básicos obrigatórios: `id`, `operation`, `category`, `body` (2 a 6000 caracteres), `phone` (10 a 11 dígitos, DDD + número), `type` (`s` = venda), `price` (inteiro, **sem centavos**), `zipcode`, **`images`** (até 20, sem repetir, a 1ª é a principal). `price` e `images` obrigatórios desde 05/08/2025 | `/anuncio/api/import.html` |
| `subject` de Carros é **preenchido automaticamente pela OLX** | `/anuncio/api/import.html` (nota 5) |
| Vídeo opcional, só YouTube (1 por anúncio) | `/anuncio/api/import.html` |
| **Não enviar** parâmetro opcional vazio ou `0`: a operação falha; simplesmente não enviar | `/anuncio/api/import.html` (nota 1) |
| Parâmetros de carro (`params`): `regdate`, `mileage`, `vehicle_brand`, `vehicle_model`, `vehicle_version`, `vehicle_tag` (placa **maiúscula**, obrigatória para usado) e opcionais (câmbio, combustível, cor, portas, opcionais etc.) | `/anuncio/api/autos/sub_auto.html` |
| Catálogo: `POST https://apps.olx.com.br/autoupload/car_info` (marcas), `.../car_info/{id_marca}` (modelos), `.../car_info/{id_marca}/{id_modelo}` (versões), todos com `{"access_token": "..."}`. O catálogo foi **equalizado em 25/09/2025**; IDs errados são rejeitados | `/anuncio/api/autos/car_models.html` |
| Imagens: JPG, GIF ou PNG, **até 5 MB**, de 50×50 a 2160×3840 px | `/faq/images.html` |
| Resposta síncrona: `statusCode 0` = recebido; `-4` = algum anúncio falhou na validação (lote inteiro cancelado); `-6` = sem permissão (plano); `-7` = sem vaga (limite de anúncios do plano); `-2` = bloqueado por excesso de requisições | `/anuncio/api/import.html` |
| Status da importação: `POST https://apps.olx.com.br/autoupload/import/{token}`; o token vale **7 dias**; `autoupload_status` = `done` ou `pending`; por anúncio: `pending`, `error`, `queued`, `accepted`, `refused` | `/anuncio/api/publishing_status.html` |
| Limite: **5.000 chamadas por minuto por IP**; ao passar, bloqueio de 10 minutos (erro 429) | `/faq/rate_limit.html` |
| **Planos:** para autônomos (**Essencial** e **Plus**) a API **não é permitida**; só **Essencial Empresa, Plus Empresa e Premium Empresa**. Contato informado: 0800 022 9800 (seg a sex, 9h às 18h) | `/anuncio/api/import.html` |
| Leads: a OLX tem API de leads; leads de **chat** chegam só como aviso (responder exige o portal); a versão com dados detalhados do anúncio vale para Carros, Caminhões e Motos | `/lead/home.html` |

### Valores específicos de carro que já sabemos que a OLX recusa

Se enviar, o lote inteiro é rejeitado (`-4`): `fuel = 4` (gás natural); `financial = 1`; `car_features` com `2`;
`cartype` com `1` ou `4`. Placa ausente ou inválida e marca/modelo/versão fora do catálogo também derrubam o lote
(`ERROR_VEHICLE_*`, `INVALID_PLATE`).

## 4. O que NÃO foi lido ou NÃO está confirmado

- Páginas **não lidas**: webhooks (só o resumo), destaques, chat, renovação, histórico veicular, listagem de
  anúncios publicados, status dos anúncios publicados, "inferência de operações" e a versão de leads com dados
  detalhados.
- **`regdate` (ano):** a OLX diz só "Ano do automóvel". **Não confirmado** se é ano do modelo ou de fabricação.
  Perguntar à OLX antes de usar.
- **Homologação:** a página de API **não menciona** fase de homologação, prazo de resposta ao registro, nem custo.
  Perguntar.
- **E-mail do suporte da OLX (registro do aplicativo, escopos e homologação de leads): `suporteintegrador@olxbr.com`** — confirmado em 08/12/2026 nas páginas `/anuncio/api/oauth.html` e `/lead/support.html`. (Antes constava como "protegido": era só a ferramenta de leitura automática que ocultava; no navegador aparece normal.)
- O exemplo de `client_id` e de token que aparecem na documentação são **exemplos**, não credenciais nossas.

## 5. Bloqueios e quem resolve

| # | Bloqueio | Quem resolve |
| --- | --- | --- |
| 1 | A conta OLX da loja tem plano **Empresa**? Qual? Custo? | Adriana, com a OLX (0800 022 9800) |
| 2 | Registro do aplicativo e entrega de `client_id` e chave secreta | Adriana envia o e-mail (rascunho na seção 8); a OLX responde |
| 3 | Autorizar a conexão com o login da conta da loja (OAuth, uma vez) | Adriana, no navegador, **sem passar senha para ninguém** |
| 4 | Guardar `client_id`, chave secreta e tokens como segredos | Adriana cria o segredo no Supabase (o Claude não lê nem registra credencial no código) |
| 5 | Telefone e CEP que vão nos anúncios | **DECIDIDO em 08/12/2026 (Adriana):** telefone **(34) 99738-4177** (WhatsApp da Clara, já configurado para os anúncios da OLX; a Clara atende quem chama por ele) e CEP **38022-200** (confirmado) |
| 6 | Regra de publicação: **todos os disponíveis** ou **só aprovados** | **DECIDIDO em 08/12/2026 (Adriana):** aprovação dela **só no início** (1 carro de teste conferido no site da OLX, depois os demais); depois de estável, pode virar automático |

## 6. De/para: nosso veículo → anúncio da OLX

| `veiculos` | Campo OLX | Observação |
| --- | --- | --- |
| (novo) id curto | `id` | **UUID tem 36 caracteres e a OLX aceita no máximo 19.** Criar tabela de ligação com id curto (ex.: número sequencial) |
| `marca`, `modelo`, `versao` | `vehicle_brand`, `vehicle_model`, `vehicle_version` | **IDs do catálogo da OLX**; precisa de tabela de de/para como a `wm_*` e conferência manual das versões |
| `ano_modelo` (ou `ano_fabricacao`) | `regdate` | **a confirmar** com a OLX |
| `quilometragem` | `mileage` | inteiro |
| `placa` | `vehicle_tag` | **maiúscula**; obrigatória para usado |
| `preco_venda` | `price` | inteiro, **sem centavos** (arredondar; decidir regra) |
| `descricao` | `body` | 2 a 6000 caracteres |
| `fotos` (R2) | `images` | máx. 20, sem repetir, 1ª = principal, **URL pública** e até 5 MB / 2160×3840 px |
| `cambio` | `gearbox` | 1 manual, 2 automático, 3 semi-automático, 4 automatizado |
| `combustivel` | `fuel` | 1 gasolina, 2 álcool, 3 flex, 5 diesel, 6 híbrido, 7 elétrico (**4 é proibido**) |
| `cor` | `carcolor` | 1 a 10 (preto, branco, prata, vermelho, cinza, azul, amarelo, verde, laranja, outras) |
| `portas` | `doors` | **cuidado:** 1 = 2 portas, 2 = 4 portas, 3 = 3 portas |
| `blindado` | `car_features` (`10`) | opcional |
| `unico_dono` | `owner` | 1 sim, 2 não |
| `ipva_pago` / quitação | `financial` (`2` = IPVA pago), `financial_status` | `financial` é lista de textos |
| `renavam`, `chassi` | `renavam`, `chassi` | `renavam` + `cpf_cnpj` só são exigidos se aplicarmos o **Histórico Veicular** |
| telefone do anúncio | `phone` | **5534997384177 → enviar `34997384177`** (DDD + número, 11 dígitos, sem o 55). Decidido em 08/12/2026 |
| CEP da loja | `zipcode` | **`38022200`** (só números). Confirmado pela Adriana em 08/12/2026 (`brand.ts` `addressCep`) |
| (fixo) | `category = 2020`, `type = "s"` | |

## 7. Desenho proposto (ainda não construído)

1. **`olx-auth`** (Edge Function): inicia o OAuth e recebe o retorno; guarda o token. Chamada pelo navegador da
   Adriana. Precisa de `[functions.olx-auth]` no `supabase/config.toml` e linha em `docs/edge-functions-rules.md`.
2. **Tabelas** (migration com RLS na mesma migration): `olx_anuncios` (veículo ↔ id curto ↔ status) e
   `olx_catalogo` (marca/modelo/versão da OLX + de/para com o nosso cadastro).
3. **`olx-sync`** (Edge Function): monta o JSON, envia em **lotes pequenos** (limite de 1 MB e lote cancelado
   inteiro se um anúncio falhar), consulta o status pelo token e grava tudo em `sync_log`.
4. **Modo de ensaio:** monta e valida o JSON **sem enviar**, para você ver o resultado antes de publicar de verdade.
5. **Remoção:** veículo vendido ou despublicado envia `delete`.
6. **Página Portais:** botão "Conectar OLX" e status por veículo (lendo `sync_log`, não a flag).
7. **Central de Ajuda:** artigo do fluxo, como manda a regra do projeto.

Regras de segurança: nada de credencial em migration ou no código; `x-internal-secret` nas chamadas internas;
primeira publicação real com **1 veículo**, conferido por você, antes de liberar o lote.

## 8. Rascunho do e-mail à OLX (NÃO ENVIADO)

**Antes de enviar:** o destinatário é **suporteintegrador@olxbr.com** (confirmado em 08/12/2026 em
<https://developers.olx.com.br/anuncio/api/oauth.html>). Preencher os
campos entre colchetes e confirmar a URI de retorno (seção 5, item 4) com o desenvolvimento.

> **Assunto:** Registro de aplicativo para integração de anúncios (API de importação, Autos)
>
> Olá, equipe de integração da OLX,
>
> Gostaríamos de registrar um aplicativo para a integração de anúncios pela API de importação (escopo
> `autoupload`), categoria **Autos — Carros, vans e utilitários**.
>
> - **Nome do cliente:** Carro e Cia Veículos (razão social: [razão social], CNPJ: [CNPJ])
> - **Nome da aplicação:** Carro e Cia — Sincronização de Estoque
> - **Descrição:** sistema próprio de gestão de estoque da loja, que enviará à OLX os veículos disponíveis e
>   removerá os vendidos.
> - **Website:** https://www.carroeciamotors.com.br
> - **Telefone:** (34) 3315-9400
> - **E-mail:** contato@carroeciamotors.com.br
> - **URI(s) de redirecionamento:** [URI de retorno a confirmar, ex.: endereço da função `olx-auth`]
>
> Aproveitamos para pedir três esclarecimentos:
>
> 1. A nossa conta OLX é [plano atual]. Para usar a API de importação, qual plano de **Empresa** é necessário e
>    qual o valor? (A documentação informa que os planos Essencial e Plus não permitem a integração.)
> 2. Há **etapa de homologação** ou ambiente de testes antes de publicar de verdade? Qual o prazo para a resposta
>    ao registro?
> 3. No parâmetro `regdate` da categoria Carros, o valor deve ser o **ano do modelo** ou o **ano de fabricação**?
>
> Obrigado,
> [nome de quem assina] — Carro e Cia Veículos

## 9. Becos sem saída

- **08/12/2026:** `developers.olx.com.br` devolve **403** para leitura automática (ferramenta de busca de páginas).
  O que funcionou foi abrir a página no **navegador** (Chrome) e ler o texto de lá. A ferramenta de leitura do
  navegador esconde trechos que parecem chave ou endereço com parâmetros; para ler esses trechos, trocar `=`, `&`
  e `?` por outro símbolo antes de exibir.
- A OLX **não** tem documentação pública equivalente na busca da web (a documentação de `developer.olxgroup.com`
  é a da OLX Europa e **não serve** ao Brasil).

## 10. Checklist

- [ ] Adriana: confirmar plano **Empresa** e custo (seção 5, item 1)
- [ ] Adriana: revisar e enviar o e-mail à OLX (seção 8)
- [x] OLX: devolveu `client_id` e chave secreta (09/12/2026)
- [x] Adriana: segredos `OLX_CLIENT_ID` e `OLX_CLIENT_SECRET` guardados no Supabase (09/12/2026)
- [x] Decidir regra de publicação, telefone e CEP (seção 5, itens 5 e 6): decidido em 08/12/2026
- [x] `olx-auth`, tabelas e botão "Conectar OLX" (preparação, 08/12/2026)
- [x] `olx-sync` com **modo de ensaio** (09/12/2026, só monta e valida; não envia). Falta: busca do catálogo, de/para de versão, envio, status, `delete`
- [ ] Autorizar a conexão OAuth com o login da loja
- [ ] Teste com **1 veículo**, conferido no site da OLX
- [ ] Artigo na Central de Ajuda

## 11. Preparação construída (08/12/2026) e leads

**Construído (sem enviar nada à OLX):** tabelas `olx_credenciais` (token; RLS sem policy, só service role),
`olx_anuncios` (id curto ↔ veículo ↔ status) e `olx_catalogo`; função `olx-auth` (GET = retorno do login com
conferência de `state`; POST = painel, só `admin_master`/`gerente`); componente `OlxConexaoPanel` na página Portais
(dentro do bloco da OLX). Segredos esperados: `OLX_CLIENT_ID`, `OLX_CLIENT_SECRET` e, opcional, `OLX_SCOPE`
(padrão `autoupload`; vários separados por espaço). A função devolve erro em português enquanto os segredos
não existirem.

**Fatos novos da documentação oficial (lida em 08/12/2026, `developers.olx.com.br/anuncio/api/oauth.html` e `/lead/*`):**

| Fato | Fonte |
| --- | --- |
| Troca do código: `POST https://auth.olx.com.br/oauth/token`, corpo `application/x-www-form-urlencoded` com `code`, `client_id`, `client_secret`, `redirect_uri`, `grant_type=authorization_code` | `/anuncio/api/oauth.html` |
| A resposta traz **só** `access_token` e `token_type`. **A documentação não cita refresh token nem validade.** Perguntar à OLX | `/anuncio/api/oauth.html` |
| `scope` aceita vários valores **separados por espaço** | `/anuncio/api/oauth.html` |
| **Leads pela API exigem o escopo `autoservice`** (diferente do `autoupload` de estoque) | `/lead/how_to.html` |
| Leads: configurar a URL com `POST https://apps.olx.com.br/autoservice/v1/lead` (`Authorization: Bearer`, corpo `{url, token?}`); consultar/alterar/excluir em `/autoservice/v1/lead/:id` | `/lead/how_to.html` |
| Cada lead chega por POST JSON: `source` (whatsapp, telefone, chat, financing, olx), `adId` (id no nosso sistema; vazio = anúncio feito direto no portal), `listId`, `linkAd`, `name`, `email`, `phone`, `message`, `createdAt`, `adsInfo`, `buyerHistory` | `/lead/leads.html` |
| A OLX exige **um endereço único por anunciante** e faz **homologação**: endereço de teste pronto, um anunciante OLX que use o sistema e o CNPJ dele | `/lead/how_to.html`, `/lead/support.html` |
| Leads de chat chegam só como aviso; responder exige o portal da OLX | `/lead/home.html` |

**Decisão (08/12/2026):** os leads continuam por **e-mail** (`portais-email-leads`, já lê remetentes `olx.com.br`;
**nenhum e-mail da OLX chegou até esta data**, então o modelo do e-mail nunca foi testado). A API de leads fica para
a **etapa 2**, depois do envio de estoque. Pedir o escopo `autoservice` já agora evita registrar o aplicativo de novo.

### Rascunho do 2º e-mail à OLX (NÃO ENVIADO)

> **Assunto:** Pedido de escopo adicional no aplicativo "Carro e Cia - Sincronizacao de Estoque"
>
> Olá, equipe de integração da OLX,
>
> Enviamos em [data] o registro do aplicativo **Carro e Cia - Sincronizacao de Estoque** (TRANSLUGA ADMINISTRACAO
> DE VEICULOS LTDA, CNPJ 10.196.974/0001-46), com o escopo `autoupload`. Gostaríamos de **incluir também o escopo
> `autoservice`** no mesmo aplicativo, para configurarmos o envio de leads pela API.
>
> Aproveitamos para pedir três esclarecimentos:
>
> 1. **O access_token tem prazo de validade?** A documentação mostra apenas `access_token` e `token_type` na resposta
>    da troca de código. Existe refresh token ou renovação? Se o token expirar, como devemos renová-lo?
> 2. **Homologação de leads:** além de um endereço de teste e do CNPJ do anunciante, há mais algum requisito?
> 3. Há **ambiente de testes** para a importação de anúncios antes de publicar na conta real?
>
> Obrigado,
> [nome de quem assina] — Carro e Cia Veículos

## 12. Resposta da OLX (09/12/2026) e `olx-sync` em modo de ensaio

**Resposta recebida por e-mail (colada pela Adriana).** Fonte secundária: não é a documentação pública.

| Pergunta | O que a OLX respondeu | Situação |
| --- | --- | --- |
| Validade/renovação do `access_token` | O fluxo documentado devolve só `access_token` e `token_type`, **sem refresh token**. Se vier 401, **refazer a autorização**. | Respondida. O sistema precisa detectar 401, marcar "reconectar OLX" e avisar a equipe |
| Homologação de leads (`autoservice`) | Disse que o escopo está **habilitado** e apontou a documentação. O texto traz uma **nota de rascunho esquecida** ("Nota para o analista antes de enviar…") | **NÃO respondida**: requisitos de homologação seguem desconhecidos |
| Ambiente de testes de `autoupload` | Também com nota de rascunho esquecida | **NÃO respondida**: assumir que não há; primeira publicação real com **1 veículo** e `delete` pronto |
| Plano Empresa da conta | Não citado | **Em aberto** (erro `-6` se não for Empresa) |
| `regdate`: ano do modelo ou de fabricação | Não citado | **Em aberto** |

**`olx-sync`, ação `ensaio` (construída em 09/12/2026).** Monta o anúncio de cada veículo e valida contra as regras
da OLX (placa, preço inteiro, 1 a 20 fotos sem repetir, descrição 2 a 6000, câmbio/combustível/portas, `fuel=4`
proibido, campos vazios omitidos). **Não envia nada, não lê o token, não grava em tabela.** Devolve por carro:
`ok`, `problemas` (bloqueiam), `avisos` (conferir), sugestões de versão e o anúncio montado. `checar_fotos: true`
confere tipo e tamanho de cada foto (até 5 MB; JPG/PNG/GIF). Marca, modelo e versão exigem o catálogo da OLX
(`olx_catalogo`, hoje vazio): **a versão nunca é escolhida sozinha**, só sugerida.

Pontos **inferidos** que o ensaio lista como avisos gerais: `regdate` = ano do modelo; código de cor pela ordem da
lista da OLX; formato do "embrulho" do lote (chave da lista e posição do `access_token`) não confirmado nesta etapa.

Próximos blocos: (2) conectar a OLX e buscar o catálogo (leitura), de/para das versões com conferência da Adriana;
(3) envio de **1 veículo** + status + `delete`; (4) lote, regra de vendido e alerta de 401; (5) leads por API.

## 13. Formato do envio CONFIRMADO no navegador (09/12/2026)

Fonte: `/anuncio/api/import.html` (atualizada 30/06/2026) e `/anuncio/api/autos/sub_auto.html` (17/10/2025), lidas pelo
Chrome da Adriana. **A leitura automática (WebFetch) dá HTTP 403 nessas páginas; no navegador abrem normal.**

- Lote: `{"access_token": "...", "ad_list": [ {anúncio}, ... ]}`. Delete: `{"id": "...", "operation": "delete"}` dentro de `ad_list`.
- **Tipos:** `phone` e `mileage` são **números**; `price` inteiro; `category` número; `zipcode` e `id` texto; `regdate` e todo o resto de `params` **texto**; `params` é **objeto**; `car_features` e `financial` são listas de texto.
- **`subject` (título, 2 a 90) aparece no exemplo oficial** e a tabela o marca como obrigatório; a nota diz que para carros a OLX o preenche sozinha. Enviamos mesmo assim.
- **Cor confirmada:** 1 preto, 2 branco, 3 prata, 4 vermelho, 5 cinza, 6 azul, 7 amarelo, 8 verde, 9 laranja, 10 outra.
- Resposta: `{token, statusCode, statusMessage, errors:[{id, status, messages:[{category}]}]}`. `statusCode 0` = recebido (não garante publicação: há moderação depois); `-4` = um anúncio falhou e o lote inteiro cai; `-6` = sem plano; `-7` = sem vaga.
- **Validação de placa (Autos):** `-4` com `INVALID_PLATE` quando a placa não existe no catálogo de autos ou o serviço está fora do ar.
- Catálogo (confirmado em produção com o token): `POST /autoupload/car_info[/{marca}[/{modelo}]]` devolve `{"data": {"nome": id}, "status": "ok"}`.
- Ainda em aberto: `regdate` (ano do modelo ou de fabricação), plano/limite de vagas, ambiente de testes, homologação de leads.

## 14. Plano da loja, saldo, destaque e envio (09/12/2026)

**Plano (informado pela Adriana em 09/12/2026; ela confirmou também que a conta está habilitada para a API; ainda não
vi isso por escrito da OLX):** **Plus Empresa**, 30 anúncios básicos de veículos, com 6 anúncios em "destaque ouro".
O `olx-sync` usa `LIMITE_PLANO = 30` e **publica os mais novos no estoque primeiro** (`entrada_estoque_em`, decisão dela).

**Páginas lidas no navegador (09/12/2026):**
- Saldo e limites: `GET https://apps.olx.com.br/autoupload/balance` com `Authorization: Bearer <access_token>`. Devolve `name` (plano), `ads {performed, available, total}`, `bumps {plan, additional}` e datas de renovação. `410` = plano sem controle de limite.
- Destaque ("bump", volta ao topo): `PUT https://apps.olx.com.br/autoupload/v1/bump/ad/{list_id}` com `Bearer`. `403` sem saldo, `404` anúncio não achado, `422` já aplicado (só reaplica depois de 7 dias). Precisa do `list_id`, que só existe depois de o anúncio ser **aceito**.
- **Não encontrei na API nada chamado "destaque ouro".** A API fala em "bump"/"Destaques Pro". Se o "ouro" for outro produto, pode ser só pelo painel da OLX. **A confirmar com a OLX.**
- Status da importação: `POST /autoupload/import/{token}` com `{access_token}` no corpo. `autoupload_status` done/pending; por anúncio `status` pending/queued/accepted/refused/error, `list_id`, `url` (leva alguns minutos para aparecer no site) e `image_errors`. O token de importação vale 7 dias. Mensagens de recusa incluem `NOT_ENOUGH_AD_SLOTS`, `REFUSED_SUSPECT_DUPLICATES` e `REFUSED_SUSPECT_AUTOS`.

**Contador em Portais (22/12/2026):** o cartão "OLX" de "Veículos por modalidade" lê a ação `saldo` ao abrir a tela
(`getUsoPlanoOlx`): Básico = `ads.performed`/`total`, Destaque Ouro = `bumps.plan.performed`/`total`. Antes lia
`estoque_publicacoes`, onde a `olx-sync` nunca grava, e mostrava 0 com 22 anúncios aceitos. Que `bumps` seja o "Destaque Ouro"
segue como interpretação (painel da OLX com 6, API com 6). Não verificado: resposta real com destaque em uso.

**Ações do `olx-sync`:**

| Ação | Muda a OLX? | O que faz |
| --- | --- | --- |
| `ensaio` | não | Monta e valida (mais novo primeiro; marca `dentro_do_limite` até 30) |
| `saldo` | não | Lê plano e vagas |
| `situacao` | não | Lista os anúncios da conta (`/v1/published`) e os destaques ativos (`/v1/bump/ads`), por veículo. Não grava. Usada nos cartões de Portais (22/12/2026) |
| `status` | não (grava em `olx_anuncios`) | Consulta a importação e atualiza aceito/recusado/erro, `list_id` |
| `publicar` | **sim** | Exige `confirmar:true` e `veiculo_ids` (máx. 5 na fase de teste). Só envia o que passou no ensaio (com fotos conferidas) e se houver vaga |
| `remover` | **sim** | `delete` do mesmo `id`. Exige `confirmar:true` e `veiculo_ids` |
| `retirada_automatica` | **sim** | Cron a cada 10 min (`olx-retirada-automatica-cron-job`), só chamada interna. Retira anúncio de carro `vendido`, `devolvido` ou `excluido` |

Estado de cada veículo: tabela `olx_anuncios` (fonte da verdade; não usar a flag `publicado_olx`). Eventos em
`logs_integracao` (portal `olx_sync`). 401 da OLX = "reconectar" (não há refresh token).

**Retirada automática (24/12/2026):** regras em `olx-sync/retirada.ts`. `rascunho` não é retirado (o carro pode estar em
correção). Travas: mais de 5 carros de uma vez = nada sai e fica um erro no `sync_log`; espera 30 min pela OLX antes de
reenviar; no máximo 3 tentativas por carro em 24 h (a retirada feita à mão também conta); avisos no `sync_log` 1 vez por dia
(`retirada_automatica_freio`, `_esgotada`, `_acesso`). Carro que volta para `disponivel` NÃO é republicado sozinho.
Desligar: `select cron.unschedule('olx-retirada-automatica-cron-job')`, por migration.

**Ainda não construído:** aplicar destaque, envio do lote completo (>5), coluna com a URL
do anúncio, alerta de 401 para a equipe, leitura de leads.

## 15. Segunda resposta da OLX e estado do envio (09/12/2026)

**Resposta do suporte da OLX [verificado: texto colado pela Adriana em 09/12/2026]:**
- **Sem ambiente de testes:** não há sandbox nem conta de teste. Toda integração e teste é feito em produção.
- **Leads (autoservice):** a OLX exige um endpoint **único por anunciante** (ex.: `https://dominio/olx/lead/TOKEN` ou
  `https://TOKEN.dominio/olx/lead`), autenticação OAuth com o escopo `autoservice` e configuração/envio pela API
  `https://apps.olx.com.br/autoservice/v1/lead`. Nosso `olx-auth` hoje pede só `autoupload`: seria preciso reautorizar.
- **Planos:** central de ajuda da OLX (`ajuda.olx.com.br`, artigo "conheça os planos profissionais"), sem número novo.
- **`regdate` (Autos):** o manual público **não especifica** se é o ano do modelo ou o de fabricação. Seguimos com o
  ano do MODELO até a OLX ou um anúncio real mostrar o contrário.
- **Chat do anúncio:** a resposta não tratou. Segue sem confirmação (webhook de chat e envio de resposta só com escopo `chat`).

**Estado do envio:** 22 veículos disponíveis, todos enviados em 09/12/2026 (20 aceitos, 2 na fila quando conferido).
Equivalências de modelo ficam em `olx-sync/montar.ts` (`equivalenciaOlx`): Strada, Saveiro, 120I (versão "A Sport 2.0
Activeflex 16V Aut."), Tiggo 8 (versão "TXS 1.6 Turbo Tgdi AUT"), SW4 (versão da Hilux) e Evoque (versão "Evoque Prestige
Tech 2.0 AUT 5P" do modelo "Range Rover"). A busca por placa na OLX oferece também "Evoque Prestige 2.0 Aut. 5P"
(pré-selecionada); a Adriana decidiu manter "Prestige Tech". Fotos do R2 vão pela transformação do Cloudflare
(`/cdn-cgi/image`, 2000x3000, JPEG q85) para caber nos 5 MB da OLX.

**Becos sem saída (09/12/2026):** (1) buscar "evoque" na lista de MODELOS: não existe, é versão de "Range Rover";
(2) mandar foto original do R2: 6 carros tinham foto acima de 5 MB; (3) reenviar anúncio já na fila: é edição, evitar.

## 16. Leads da OLX por e-mail: formatos reais e estado (10/12/2026)

**Fonte [verificado: 3 prints de e-mails reais na caixa da loja, colados pela Adriana em 10/12/2026].** A OLX avisa
por e-mail, de `noreply@olx.com.br` (domínio já reconhecido por `_shared/portais-email.ts`). Três formatos:

| Formato | Assunto (padrão) | Traz contato do cliente? | Onde está o veículo |
| --- | --- | --- | --- |
| Mensagem com contato | `Olá, gostaria de ter mais informações sobre o anúncio: <veículo>` (pode vir com `FWD:`) | Sim: `Nome:`, `Email:`, `Telefone:` | assunto e cartão do anúncio |
| Cliente interessado | `Tem cliente interessado em um dos seus anúncios` | Sim: `Nome:`, `Email:`, `Telefone:` e `Identificador do lead:` (uuid) | só no cartão (título, depois `R$ preço`) |
| Aviso de chat | `Oba! Tem mensagem nova para você sobre: <veículo>` | **Não**: só "chegou mensagem pra você de <nome>" e o botão "Responder agora" | assunto e cartão |

**Regra construída (10/12/2026, `triarEmailPortal` em `_shared/portais-email.ts`):** na OLX, telefone e e-mail só valem
com o rótulo; o aviso de chat é **ignorado** com o motivo registrado (não vira lead). O veículo vem do assunto ou da
linha antes do preço. O `Identificador do lead` vai para `leads.external_lead_id`. Em qualquer portal, e-mail sem telefone
nem e-mail do cliente é ignorado e registrado em `portal_leads_recebidos` como `status='erro'` com `erro` começando por
`ignorado:` (o check da tabela não aceita um status `ignorado`; criar esse status exigiria migration).

**Estado verificado em 10/12/2026 (14:26 UTC):** zero linhas da OLX em `leads` e em `portal_leads_recebidos`, apesar de
e-mails da OLX na caixa há horas, e nenhum erro do leitor nos logs. **Inferido:** os e-mails da OLX não chegam ao
tratamento de portal, por (a) `olx` fora de `portais` no segredo `PORTAIS_IMAP_CAIXAS` ou (b) a caixa configurada ser outra.
A resposta do leitor em ensaio (`{"dry_run":true,"reanalisar":true}`) traz `outros_remetentes` (inclui "portal olx
desligado na caixa") e `amostra` (o que cada e-mail seria, sem dado de cliente) para separar (a) de (b).

**Pendente:** o aviso de chat da OLX não tem contato; a resposta só é possível pelo app/site da OLX (ou, no futuro, pela API
de chat, escopo `chat`). Decisão da Adriana: manter ignorado (contado) ou criar lead sem contato, como já se faz para
pergunta pública do Mercado Livre (`permitirSemContato`).
