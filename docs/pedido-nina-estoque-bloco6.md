# Pedido — bloco 6 da etapa 2: publicar pela Nina (função `nina-estoque`)

Versão revisada em 01/12/2026. Base conferida: `origin/main` do site, commit `efa8f4d` (PR #66).
Decisões da Adriana em 01/12: fotos no R2 do site (D4: de b para a); "Publicar" igual ao admin; consulta
de placa pela ponte; teste com carro real, apagando a fila do ML na hora; aviso de "veículo novo" pode
disparar sem avisar a equipe.

> **[REVISÃO]** marca o que mudou ou entrou em relação ao texto original.

---

## Contexto

`supabase/functions/nina-estoque/index.ts` (PR #66) já tem `ler` e `gravar`. A Nina chama entre servidores
com o cabeçalho `x-nina-estoque-secret`. Hoje `gravar` cria o carro só como `rascunho`, com
`exibir_no_site=false`, e nunca leva a `disponivel`.

Agora a Nina precisa publicar um carro do mesmo jeito que o "Validar e Salvar" do admin
(`src/pages/admin/VehicleFormModal.tsx`, `handleValidarESalvar`), com fotos, consulta de placa e mapeamento
Webmotors/NaPista. A tela de confirmação do mapeamento fica na Nina.

## Regras gerais

- Branch própria + **um PR só** com as 8 ações. Nada direto na `main`. Siga o CLAUDE.md (oxfmt só nos arquivos
  mexidos, commits em português, bun).
- **Não mudar o comportamento** de `wm-mapear-veiculo`, `wm-confirmar-mapeamento`, `napista-mapear-veiculo`,
  `napista-confirmar-mapeamento`, `consultar-placa` e `get-r2-presigned-url` (todas `verify_jwt = true`, só o
  painel logado chama). Para reaproveitar, mover o miolo para `_shared/` e as duas portas chamarem o mesmo código.
- **[REVISÃO]** `checarAtributosPortais` (`src/services/catalogos-portais.ts`) e `ensureMLListings`
  (`src/services/plataformas.ts`) são código do **navegador**, não das functions. Para a ponte, precisam ser
  portados para `_shared/` (Deno). O admin continua usando a versão de `src/` neste PR; anotar no doc que as
  duas cópias precisam andar juntas (risco de divergência).
- Mexer em `_shared/` faz o deploy publicar **todas** as functions. **Avisar a Adriana antes do merge.**
- Autenticação: só `x-nina-estoque-secret` contra `NINA_ESTOQUE_SECRET`. Nada de service role de fora nem
  `INTERNAL_SERVICE_SECRET`.
- Dados pessoais: nenhuma ação lê ou grava `proprietario_*`.
- Erros no formato da ponte, `{ ok: false, erros: [...] }`, com o HTTP certo:
  - 401 segredo errado · 404 carro não encontrado · 409 placa repetida · 422 regra de negócio
  - **[REVISÃO]** 503 serviço externo não configurado (ex.: sem `API_BRASIL_TOKEN`)
  - **[REVISÃO]** 502 serviço externo falhou (ApiBrasil, catálogo Webmotors/NaPista fora do ar)
- Atualizar a linha da `nina-estoque` em `docs/edge-functions-rules.md` com as ações novas e corrigir a linha
  da `consultar-placa` (doc diz "Server-to-Server"; `config.toml` diz `verify_jwt = true` — vale o config).

## Ações novas

### 1. `url_foto` — enviar foto para o R2 do site

- Entrada: `{ acao: 'url_foto', nome_arquivo, content_type }`. Aceitar só `image/jpeg`, `image/png`, `image/webp`.
- Saída: `{ ok, url_envio, url_publica }`.
- **[REVISÃO]** Mesmo bucket e padrão de chave da `get-r2-presigned-url`: `media/<timestamp>_<nome sanitizado>`;
  `url_envio` (PUT assinado) vale **10 min** (600 s, igual ao admin); `url_publica` =
  `https://imagens.carroeciamotors.com.br/<chave>`.
- O navegador da Nina envia o arquivo direto ao R2.
- Limite de 20 fotos por carro (já garantido pelo gatilho do banco).
- **[REVISÃO] CORS do bucket:** primeiro **ler a regra em vigor** (o JSON de `docs/R2_CORS_CONFIGURATION.md`
  está marcado como desatualizado). Depois **acrescentar** `http://localhost:8080` e
  `https://crm.carroeciamotors.com.br` com `PUT`, **mantendo todas as origens atuais do site/painel** — o
  comando de CORS substitui a regra inteira, então uma lista incompleta derruba o envio de fotos do admin.
  Mudança em produção: pedir autorização à Adriana antes e atualizar o doc depois.
- **[REVISÃO] Do lado da Nina (não é deste repo):** a CSP do CRM precisa liberar o endereço de envio do R2 no
  `connect-src`. Sem isso o navegador bloqueia o PUT com "Failed to fetch" (aconteceu com o painel do site em
  04/11/2026).

### 2. `consultar_placa`

- Entrada: `{ acao: 'consultar_placa', placa }`.
- Saída: o mesmo `data` da `consultar-placa` (placa, chassi, renavam, marca, modelo, versao, anos, combustivel,
  cor, preco_fipe, mes_referencia, codigo_fipe, url_fipe, historico_fipe, categoria) + `cached: true|false`.
- Consultar `veiculos_cache` primeiro; só chamar a ApiBrasil se a placa não estiver lá.
- Sem `API_BRASIL_TOKEN`: **503**, sem dados falsos e sem gravar no cache.
  **[REVISÃO]** Confirmado no código: a `consultar-placa` do admin hoje gera um "mock" (dados inventados) quando
  falta o token e grava no cache (`index.ts:67` e `:261`). Neste PR o admin **não muda** (regra acima);
  decisão separada da Adriana se o admin também deve parar de inventar dados.

### 3. `gravar` (ajuste)

- Aceitar também `url_fipe` e `historico_fipe`, gravados em `info_personalizadas` como o admin
  (`VehicleFormModal.tsx` 1035–1040). O resto igual.

### 4. `mapear`

- Entrada: `{ acao: 'mapear', id, forcar?: boolean }`.
- Roda o mapeamento Webmotors e NaPista como `wm-mapear-veiculo` e `napista-mapear-veiculo`, com o mesmo `force`.
- Saída: o mesmo conteúdo da ação 5.

### 5. `ler_mapeamento`

- Entrada: `{ acao: 'ler_mapeamento', id }`.
- Saída: um bloco por plataforma (`webmotors`, `napista`) com `status_sincronizacao`, `confirmado_manualmente`,
  `erro_msg`; modelo e versão escolhidos com o nome legível (os mesmos do `MapeamentoCatalogoDialog`);
  `candidatos_modelo` e `candidatos_versao` com nomes. Mais `requires_review` e `lugares` do carro.

### 6. `opcoes_mapeamento` — lista do "Trocar"

- Entrada: `{ acao: 'opcoes_mapeamento', id, plataforma, modelo_id? }`.
- Sem `modelo_id`: modelos da marca. Com `modelo_id`: versões válidas para o ano do carro.

### 7. `confirmar_mapeamento`

- Entrada: `{ acao: 'confirmar_mapeamento', id, plataforma, modelo_id?, versao_id?, forcar? }`.
- Mesmo efeito de `wm-confirmar-mapeamento` / `napista-confirmar-mapeamento`: grava `confirmado_manualmente`,
  recusa versão de outro ano, libera `requires_review` só com as duas plataformas sem pendência.
- Saída: conteúdo da ação 5, atualizado.

### 8. `publicar`

- Entrada: `{ acao: 'publicar', id, sem_webmotors?: boolean, sem_napista?: boolean }`.
- Conferir antes: as regras de `gravar`; as do admin que a ponte não tem (cor, câmbio e combustível existentes
  nos catálogos Webmotors/NaPista — `checarAtributosPortais` — e câmbio obrigatório); mapeamento confirmado por
  pessoa nas duas plataformas. `sem_webmotors`/`sem_napista` só vale se a plataforma não tem nenhum candidato
  (regra do "Seguir sem" do admin).
- Se passar: `status='disponivel'` e `exibir_no_site=true` no **mesmo update**; criar `ml_listings`
  `pending_create` se ainda não existir (como `ensureMLListings`). Motivo: o gatilho do ML só cria a fila no
  INSERT com `exibir_no_site=true`, e a ponte cria o carro com `false`.
- Não mexer em `estoque_publicacoes` da Webmotors/NaPista (continuam pela tela Portais do admin).
- Saída: `{ ok, veiculo: { id, status, exibir_no_site }, pendencias: [...], avisos: [...] }`; sem publicar,
  `ok: false` + o que falta.

## Acréscimos da Adriana (aprovação do texto, 01/12/2026)

1. **Antes do teste com carro real (item C):** listar tudo que reage quando um carro vira `disponivel` +
   `exibir_no_site=true` — esteira de postagens (`esteira-proximo-post`/`publicar-social`),
   `crm-inventory-feed`, catálogos/feeds (Meta, Google), sitemap e qualquer outro. Para cada um, dizer como o
   teste evita ou limpa o efeito, junto com o plano de limpeza do ML.
2. **Depois do merge (item D):** conferir o admin no uso real, sem criar carro: "Remapear" num carro já
   mapeado, consulta de placa de uma placa que já está no cache e envio de 1 foto num rascunho. Mostrar que o
   comportamento ficou igual.
3. Os dados falsos da `consultar-placa` do admin ficam **fora deste PR** (decisão depois).
4. A Nina hoje **não tem CSP**. Só devolver o endereço do `connect-src`, como já está no texto.

## Como testar antes do merge

Carro de teste. Criar o carro (mesmo rascunho) dispara o aviso de "veículo novo" no WhatsApp
(`trigger_notify_new_vehicle`) — **Adriana autorizou disparar sem avisar a equipe (01/12)**.

Roteiro: `gravar` (rascunho) → `url_foto` com 8 fotos → `consultar_placa` numa placa já no cache (sem custo) →
`mapear` → `confirmar_mapeamento` nas duas → `publicar`.

**[REVISÃO] Limpeza (decisão: apagar a fila na hora).** O `ml-sync-cron-job` roda a cada 10 min
(`*/10`). Rodar o `publicar` logo depois de uma virada (ex.: hh:x1) e, em seguida, voltar o carro para
`excluido` (status existe na regra do banco) e apagar a linha de `ml_listings`. Conferir em seguida que a linha
sumiu e que nenhum anúncio foi criado no ML. Apagar as fotos de teste do R2.

Conferir também: segredo errado → 401; `publicar` sem mapeamento confirmado → 422 com a pendência; `url_foto`
com `application/pdf` → recusado; **[REVISÃO]** `consultar_placa` sem token → 503 sem gravar no cache (testar
só se der para simular sem mexer no secret real — senão, conferir pelo código).

## O que devolver

- Link do PR, commit do merge e a lista das functions que o deploy publicou.
- O formato final de cada ação, se mudar algo.
- Se o CORS do R2 precisar de mudança no painel da Cloudflare, o passo a passo.
- **[REVISÃO]** O endereço exato que a Nina deve pôr na CSP (`connect-src`) para o envio de fotos. **Resposta (01/12/2026): `https://*.r2.cloudflarestorage.com`** (mesmo valor do `public/_headers` do site).
