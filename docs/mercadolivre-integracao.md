# Mercado Livre — referência técnica

**Como usar este documento.** Vá direto à seção do seu assunto. A seção
_Becos sem saída_ lista o que já foi testado e falhou — **não repita**. Ao
descobrir algo novo, acrescente aqui com data e fonte, em vez de deixar só no
histórico de conversa.

Última atualização: 2026-12-24.

## O caminho de um veículo até o anúncio

```
veiculos (CRM)
  └─ sync-plataforma          monta o payload e chama a API do ML
     │                        (1 veículo por vez — não existe endpoint de
     │                        "sincronizar tudo" pra essa plataforma)
     ├─ POST /items           veículo novo (sem ml_item_id ainda)
     └─ PUT /items/{id}       veículo já publicado (ml_listing_type existente)
  └─ ml_listings              1 linha por veículo, status active/error
  └─ sync_log                 histórico de tentativas (plataforma_id = ML)
```

O robô automático (cron `ml-sync`) usa o mesmo código de montagem de payload
(`_shared/ml-client.ts`) — qualquer bug nesse arquivo afeta os dois caminhos
(manual e automático).

## Conferência diária da situação real (24/12/2026)

O `ml-sync` só fala com o Mercado Livre quando há algo na fila. Se o anúncio é encerrado do lado de lá
(prazo, pausa, exclusão no painel), nada avisava o CRM: em 24/12/2026, 6 carros constavam como publicados
com o anúncio `closed`. A function `ml-conferir-anuncios` (cron `ml-conferir-anuncios-diario`, 07:30 de
Brasília) lê `GET /items/{id}` um a um (o lote `/items?ids=` responde 410 desde pelo menos 24/12/2026) e grava em `ml_listings`: `situacao_ml` (texto cru do ML), `motivo_ml`
(em português), `encerrado_em` (o `stop_time` quando venceu o prazo; senão, o `last_updated` do ML) e `conferido_em`.
Também corrige `status` e `veiculos.publicado_mercadolivre`. **Nunca republica nem edita anúncio.**

- Ensaio: chamar com `{"dry_run": true}` e `x-internal-secret`. Cada rodada fica em `logs_integracao`,
  `portal = 'mercadolivre_conferencia'`, com os pacotes (`classifieds_promotion_packs`; o `classifieds_quota/MLB1744` responde 404).
- Primeira leitura (24/12/2026): 8 anúncios `closed (expired)`, ou seja, o prazo venceu, e 1 `under_review
  (forbidden)`. `pack_quota_assigned` aparece em todos e é só informativo.
- O motivo da recusa do `ml-sync` fica em `logs_integracao` (`portal = 'mercadolivre_sync'`), não em `sync_log`.
- Republicar um anúncio encerrado cria um anúncio NOVO, com outro número (documentação do ML).

## Fatos confirmados

| Fato | Como se sabe |
|---|---|
| Categoria (`VEHICLE_BODY_TYPE`) do ML aceita só: SUV, Pick-Up, Hatch, Sedã, Van, Coupé | `GET /categories/MLB1744/attributes` ao vivo, 12/08/2026 |
| `FUEL_TYPE` não tem valor "Flex" — o correto pra carro flex é **"Gasolina e álcool"** | mesma consulta; "Flex" só existe como "Híbrido/Flex", pra híbridos |
| `COLOR` usa "Prateado" (não "Prata") e "Bordô" (não "Vinho") | mesma consulta |
| `TRANSMISSION` usa "Automática CVT" (não "CVT") e "Semiautomática" (não "Automatizada") | mesma consulta |
| `KILOMETERS` e `ENGINE_DISPLACEMENT` vão como **texto simples** (`"92000km"`), não como `value_struct` estruturado | doc oficial `developers.mercadolivre.com.br/pt_br/publicacao-de-automoveis`, exemplo de POST real |
| `PLATE_FINAL_DIGIT` não existe como atributo da categoria MLB1744 — sempre descartado pelo ML | erro real do ML, `item.attributes.invalid`, 12/08/2026 |
| Localização vai em `location.city.id` (aninhado), não em `location.city_id` (campo solto) | doc oficial, mesmo exemplo de POST |
| ID de cidade do ML é um valor opaco tipo `TUxCQ1VCRWE3Nzcz` — **não é sequencial nem fácil de adivinhar**, tem que vir da API (`/classified_locations/states/BR-MG`) | consulta ao vivo, 12/08/2026 |
| O cache `ml_cities_cache` para Uberaba estava com o ID errado desde que foi criado (22/07/2026) — nunca tinha sido conferido contra a API real | comparação direta, 12/08/2026 |
| Em UPDATE (PUT, veículo já publicado), o ML parece ser mais tolerante — não bloqueia a sincronização toda por um atributo opcional errado (fica com o valor antigo). Em CREATE (POST, veículo novo) ele bloqueia. | 12 veículos flex já ativos continuaram sincronizando normalmente mesmo com o bug do "Flex" no ar; só o City (uma publicação nova) travou |
| A cilindrada no cadastro (`veiculos.cilindrada`) virou campo numérico só em litros (26/08/2026) — antes era texto livre e vinha misturado (litro "1.5" ou cc direto "1598") | correção real, pedido da Adriana |

## Anúncio duplicado e preço que "não atualiza" (achado 09/10/2026, Yaris RTX3J06)

**Sintoma:** Adriana mudou o preço no cadastro (R$ 81.897 → 84.897) e o ML continuou mostrando 81.897, mesmo com o
`sync_log` dizendo "updated com sucesso" e a página pública do nosso anúncio já em 84.897.
**Causa:** o ML tinha DOIS anúncios ativos do mesmo carro (`MLB7769296652`, criado 13:04:59.686, e `MLB7769296654`, 13:04:59.710
de 08/10). A publicação foi processada duas vezes ao mesmo tempo pelo `sync-plataforma` (log: dois "created com sucesso" com 19 ms
de diferença; a NaPista também criou 2 ofertas e a Webmotors fez update + create no mesmo segundo). Cada execução leu "sem
`ml_item_id`" e deu POST; o `upsert` por `veiculo_id` no fim da segunda sobrescreveu o vínculo e o `…652` virou órfão — com o preço
antigo, que nada mais atualizava. Quem olhava o ML via o órfão.
**Como diagnosticar (não confiar no `sync_log` nem na página pública):** ler `GET /items/{id}` na API do ML com a credencial de
`ml_credentials`, de dentro do banco (`net.http_get` + `select net._http_response`, o token não aparece na resposta), e listar
`GET /users/80878594/items/search` comparando com `ml_listings.ml_item_id` — anúncio ativo que o banco não conhece é órfão. Em
08/10 havia 95 anúncios na conta e 48 fora do banco (42 em revisão de julho, 4 fechados, o duplicado e um Volvo XC60 a R$ 424.897).
**Correção no código (10/10/2026):** `_shared/ml-claim.ts` — reserva atômica (`UPDATE ... status='creating'` condicional) ANTES de
todo POST de criação, nos dois caminhos (`sync-plataforma` e `ml-sync`); quem não reserva não cria. Reserva vence em 5 min (e o cron
devolve `creating` com mais de 10 min para `pending_create`). Também: o PUT devolve o anúncio, então `sync-plataforma` e `ml-sync`
agora comparam o preço devolvido com o enviado e gravam `sync_log` com status `warning` se divergir (zero chamada extra).
**Limites / não feito:** (1) o banco só tem `pg_net` (GET/POST), então NÃO dá para pausar/fechar anúncio (precisa de PUT) por SQL — o
duplicado `MLB7769296652` tem que ser pausado no painel do ML ou por uma function; (2) a NaPista registra `create` repetido para
vários veículos (≥14 com 2+ "create" em `sync_log`) — não investigado; (3) verificação diária de órfãos (função + cron +
lista de anúncios antigos a ignorar) ficou para depois; (4) `seller_custom_field` não foi usado como chave de idempotência porque
a busca por ele não foi testada e não se deve mandar campo não testado no POST de produção.

## Becos sem saída — não repetir

- **Mandar o preço e ver "sucesso" no log não prova nada.** Conferir sempre o anúncio pela API (`GET /items/{id}`), e olhar
  se não há outro anúncio do mesmo veículo na conta.
- **`WebFetch` na API do Mercado Livre sempre dá 403.** A ferramenta de busca
  de página do Claude Code é bloqueada pelo ML (provavelmente por User-Agent
  ou IP de datacenter). Usar `curl -A "Mozilla/5.0" ...` via Bash funciona.
- **`GET /sites/MLB/search` exige autenticação hoje** — antes era público.
  Não dá pra usar pra inspecionar anúncios de exemplo sem token.
- **Consultar `GET /items/{id}` sem token, várias vezes seguidas, dispara
  bloqueio do `PolicyAgent` do ML** (`PA_UNAUTHORIZED_RESULT_FROM_POLICIES`).
  Espaçar as chamadas ou usar token de autenticação.
- **Não confiar no `success: true` do backend sem checar o item real** — a
  função pode reportar sucesso mesmo quando o anúncio não existe de fato
  (visto antes com o Haval, causa era outra, mas o hábito de checar
  `curl -I` na URL do anúncio ou o `og:title` vale sempre).

## De/para do vocabulário CRM ↔ Mercado Livre

Fonte da verdade: `supabase/functions/_shared/ml-client.ts` (`ML_FUEL_MAP`,
`ML_COLOR_MAP`, `ML_TRANSMISSION_MAP`, `ML_BODY_TYPE_MAP`). O arquivo
`src/lib/ml-preflight.ts` mantém uma cópia só das **chaves reconhecidas**
(sem o nome traduzido) pra avisar o operador antes de tentar sincronizar —
se adicionar um valor novo aqui, atualizar os dois arquivos.

| Campo no CRM | Valor aceito no ML | Observação |
|---|---|---|
| combustível `flex` | "Gasolina e álcool" | não existe "Flex" no ML |
| combustível `gasolina`/`diesel`/`alcool`/`hibrido`/`eletrico` | Gasolina / Diesel / Álcool / Híbrido / Elétrico | sem mudança |
| cor `prata` | "Prateado" | |
| cor `vinho` | "Bordô" | |
| câmbio `cvt` | "Automática CVT" | |
| câmbio `automatizada` | "Semiautomática" | |
| categoria `sedan` | "Sedã" (sem acento espanhol) | |
| categoria `picape` | "Pick-Up" | |
| categoria fora de {suv, picape, hatch, sedan, van, esportivo} | — | sincronização falha, sem fallback |

## Selo "criado com o Skip"

O site foi originalmente montado na plataforma Skip (`goskip.dev`), que
injetava um selo no rodapé via `<script src="https://goskip.dev/skip.js">`
no `index.html`. Removido em 12/08/2026 (não é mais editado por lá).
Confirmado sumido no site publicado pela Adriana no mesmo dia.

## Correções e achados — 03/09/2026

- **Descrição não tem limite de caracteres documentado.** Conferido na
  fonte oficial (`developers.mercadolivre.com.br/pt_br/descricao-de-produtos`,
  atualizada 13/03/2026): só regras de formato (texto simples, sem
  HTML/negrito, quebra de linha só com `\n`), nenhum limite numérico.
  Testado ao vivo: anúncio real com 1144 caracteres de descrição aparece
  inteiro na página pública, sem cortar.
- **Bug real: veículo nunca publicado pode ficar preso em `pending_update`
  pra sempre.** `ml_listings.status` vira `pending_update` sempre que o
  veículo é editado no admin — mas se `ml_item_id` ainda é `null` (nunca
  publicado de verdade, ex.: a primeira tentativa falhou por falta de
  foto), o `ml-sync` só processa `pending_update` quando `ml_item_id` está
  preenchido (`ml-sync/index.ts` linha ~152: `status === 'pending_update'
  && listing.ml_item_id`). Resultado: a linha nunca bate em nenhum branch,
  fica parada pra sempre, sem erro nenhum registrado. Achado real: Hyundai
  ix35 (`MWV1232`), cadastrado 03/09/2026 — primeira tentativa falhou por
  falta de foto, ficou preso assim até a foto ser adicionada e ninguém
  perceber que precisava reprocessar. Corrigido manualmente (trocado pra
  `pending_create`) e publicado com sucesso. **Não corrigido na raiz** —
  o gatilho que marca `pending_update` deveria checar se `ml_item_id`
  existe antes de decidir entre `pending_create`/`pending_update`; mesmo
  padrão de bug existe no lado da Webmotors (ver
  `docs/webmotors-integracao.md`).
- **"Anúncio pendente" na tela pode ser só as fotos processando, não erro
  real.** Anúncio recém-criado mostrou "Anúncio pendente" na página
  pública por alguns minutos — a API real (`GET /items/{id}`) já retornava
  `status: "active"` nesse meio tempo, e as fotos com URL
  `processing-image` (placeholder) foram todas substituídas pelas
  definitivas pouco depois. Recarregando a página, o aviso sumiu sozinho.
  Não tratar isso como falha sem antes checar o `status` real via API.

## Em aberto — pendente pra continuar amanhã

- **Os 27 anúncios já publicados antes da correção do formato de
  localização** (`location.city_id` → `location.city.id`) podem estar sem
  cidade certa no Mercado Livre — não foram ressincronizados ainda. Mexe em
  anúncio já ao vivo, então precisa de autorização separada da Adriana antes
  de rodar.
- **Land Rover Range Rover Evoque com erro de sincronização** — mensagem do
  ML: `"Tipo de anúncio não disponível na conta atualmente. Disponível hoje:
  Prata."` (05/08/2026). É problema de tier/plano da conta no Mercado Livre,
  não um bug de payload — não investigado ainda.
- **`src/components/admin/portais/SyncNowButton.tsx` está órfão e quebrado**
  (não manda o campo `platform` pra `sync-plataforma`, então sempre falhava)
  — achado durante a auditoria de 12/08/2026, mas não está importado em
  nenhuma tela hoje, então não afeta ninguém. Decidir: apagar ou consertar
  pra uso futuro.
- **Webmotors: credenciais de produção ainda voltam 401** — troca feita pela
  Adriana, aguardando confirmação do Gabriel (suporte Webmotors). Bloqueia
  todo o sync automático da Webmotors (6 veículos em fila com erro/pendente).
  Sem ação nossa possível até a Webmotors confirmar.
- **Mobile: foto de capa ainda sobrepõe descrição/preço em `/estoque`**
  (o desktop já foi corrigido em 12/08/2026). Causa ainda não identificada —
  aguardando print de tela da Adriana pra reproduzir o problema.
