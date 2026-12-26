# Carro e Cia Veículos — site + CRM

**Caminho local deste projeto:** `C:\Projeto\Revenda Carro e Cia\carro-e-cia-ve-culos-2fqheuud8`.
**Sempre iniciar sessões de trabalho neste projeto a partir dessa pasta** —
não de `~/.local/bin` ou qualquer outra. Achado em 16/08/2026: sessões
abertas do lugar errado acumulam regra de permissão
(`.claude/settings.local.json`) e registram conector MCP (Supabase, Resend,
Meta Ads) na pasta errada — um projeto inteiro de configuração ficou preso
em `~/.local/bin` sem ninguém notar. Inicie suasessão lendo os arquivos: MEMORY_WORK.md e
PROXIMA_SESSÃO.md

Revenda de veículos. Um único app React serve três coisas: o **site público**
(estoque, blog, landing pages), o **CRM/admin** (`/admin/*`) e o **hub interno**
(`src/hub/`). O backend é inteiramente Supabase — Postgres + Edge Functions.

## Stack

- React 19 + Vite 8 + TypeScript 6, SPA com React Router 7
- Tailwind 3 + shadcn/ui (Radix). Componentes base em `src/components/ui/` — **não editar à mão**
- Supabase (Postgres, Auth, Edge Functions em Deno) — project ref `htpcqdbhktmvppfemnad`
- Cloudflare: Workers para o site (`wrangler.jsonc`, serve `dist/`) e R2 para imagens
- Formulários: react-hook-form + zod 4

## Gerenciador de pacotes: bun

Use **bun**, não npm nem pnpm. O `pnpm-lock.yaml` é resíduo do template e será
removido; o lockfile válido é `bun.lock` (formato texto — o binário `bun.lockb`
corrompia no Windows, ver commit `7a16aab`).
**`pnpm-lock.yaml`** é resíduo do template, será removido — não usar pnpm.

```bash
bun install
bun run dev          # Vite em http://localhost:5173
bun run build        # gera dist/
bun run lint         # oxlint
bun run format       # oxfmt
```

Não existem testes automatizados — `bun run test` é um `echo` de placeholder.
Validação hoje é manual: `bun run lint` + `bun run build` + conferir no navegador.

## Estilo de código

O formatador é **oxfmt** (não prettier) e o linter é **oxlint** (não eslint).
Configuração em `.oxfmtrc.json`: **sem ponto e vírgula**, **aspas simples**.
Rode `bun run format` antes de commitar.

Imports usam o alias `@/` para `src/`.

## Organização

```
src/
  pages/          páginas públicas (Estoque, Veiculo, Consignacao, blog, lp/)
  pages/admin/    o CRM — 28 telas (Leads, Estoque, Portais, Conteudo, ...)
  hub/            área interna separada, com layout e rotas próprias
  services/       toda a conversa com o Supabase mora aqui
  lib/            regras puras e helpers (ml-*, wm-*, brand, r2-upload, ...)
  hooks/          hooks de UI e estado
  components/     admin/, home/, blog/, consignacao/, ui/ (shadcn)
supabase/
  functions/      56 Edge Functions em Deno
  functions/_shared/  código comum entre functions
  migrations/     146 migrations SQL
```

**Rotas ficam em `src/App.tsx`** — é o único lugar; o projeto foi gerado pelo
Skip e `.skip.config.json` aponta para lá.

### Padrão de acesso a dados

Nada de `supabase.from()` espalhado em componente. Toda query vive em
`src/services/<dominio>.ts`, exportada como função que devolve `{ data, error }`,
com tipos derivados de `Database['public']['Tables'][...]` (`src/lib/supabase/types.ts`).

```ts
export const getVeiculoById = async (id: string) => {
  const { data, error } = await supabase.from('veiculos').select('*').eq('id', id).single()
  return { data, error }
}
```

Quem chama trata o `error` — os services não lançam exceção.

## Edge Functions — a regra que mais quebra produção

Toda função **precisa** de uma entrada `[functions.<nome>]` em
`supabase/config.toml` com `verify_jwt` explícito. Sem entrada, o Supabase
assume `true` e a função retorna **401** para webhooks, crons e chamadas
server-to-server.

- Webhook externo, cron ou chamada de outra function → `verify_jwt = false`
- Chamada só pelo browser autenticado → `verify_jwt = true`

Com `verify_jwt = false`, valide o `Authorization` internamente
(`_shared/internal-auth.ts`) se a função fizer algo privilegiado.

A referência completa, com a tabela de classificação e o troubleshooting de 401,
está em `docs/edge-functions-rules.md`. **Atualize essa tabela ao criar função nova.**

### Pendência conhecida (verificado em 2026-08-06, reconferido em 2026-08-09)

Quatro funções existem em disco mas **não têm entrada no `config.toml`**, logo
estão com `verify_jwt = true` por omissão:

`populate-cache-test`, `send-lead-email`, `sync-drive-videos`

(`sync-google-drive` foi declarada `false` em 18/12/2026, igual a produção.)

(A lista anterior citava oito. `avaliar-qualidade-anuncios`, `ml-diagnose-cambio`
e `publicar-social` já estavam declaradas; `wm-catalogue` foi declarada em
06/08/2026. As quatro acima seguiam sem entrada em 09/08/2026. Confira sempre
contra o `config.toml` seguindo o checklist do skill `nova-edge-function` — ele é
um checklist em texto, não há script executável — em vez de confiar nesta lista.)

Cuidado com o caminho inverso, que também já mordeu: `wm-sync` estava declarada
`false` aqui enquanto produção rodava `true`. Como ela só é chamada pelo admin
autenticado, um `supabase functions deploy` teria aberto a publicação no portal
para qualquer requisição sem sessão. Divergência config↔produção é bidirecional.

Além disso, `docs/edge-functions-rules.md` classifica `ads-agent`, `ai-agents`,
`ai-assistant`, `content-workflow-notification`, `enviar-para-assinatura` e
`gerar-conteudo` como server-to-server (`false`), mas o `config.toml` está com
`true`. Doc e config divergem — decidir qual está certo antes de mexer nelas.

## Imagens: Cloudflare R2, não Supabase Storage

O storage foi migrado para o R2. URLs novas devem apontar para o R2 — usar
`src/lib/r2-upload.ts` e a function `get-r2-presigned-url`. Migrations recentes
(`20260726031500_migrate_all_storage_urls_to_r2.sql`) reescreveram as URLs antigas.
Ao adicionar imagem, não voltar a gravar em `supabase.storage`.

Configuração de CORS do bucket em `docs/R2_CORS_CONFIGURATION.md`.

## Integrações externas

| Plataforma                  | Onde                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| Mercado Livre               | `functions/ml-*`, `_shared/ml-*`, `lib/ml-*`                                                           |
| Webmotors                   | `functions/wm-*`, `_shared/wm-soap.ts` (SOAP) — **leia `docs/webmotors-integracao.md` antes de mexer** |
| WhatsApp / Meta             | `functions/whatsapp-webhook`, `send-whatsapp`, `_shared/whatsapp-*`                                    |
| Autentique (assinatura)     | `enviar-para-assinatura`, `webhook-autentique`                                                         |
| Google Drive (fotos/vídeos) | `sync-google-drive`, `sync-drive-videos`                                                               |
| IA (Gemini)                 | `_shared/gemini-client.ts`, `gerar-conteudo`, `ai-sdr`                                                 |

Existem agentes especializados em `.claude/agents/` para Mercado Livre e Webmotors —
use-os antes de mexer nessas integrações.

**Referências técnicas atualizáveis** — vá direto à seção do assunto em vez de
reinvestigar. Cada uma tem uma seção "becos sem saída" com o que já foi testado e
falhou; ao descobrir algo novo, acrescente lá com data e fonte.

- `docs/webmotors-integracao.md` — pipeline, fatos confirmados pelo suporte,
  de/para de vocabulário, pendências e consultas de diagnóstico
- `docs/olx-integracao.md` — pesquisa da API da OLX (autos): OAuth, envio, de/para de campos, bloqueios
  (plano Empresa, registro do aplicativo) e rascunho do e-mail à OLX. **Só plano: nada construído** (08/12/2026)
- `docs/olx-auditoria-documentacao.md` — auditoria (09/12/2026) da documentação oficial da OLX contra o CRM:
  estoque, leads e chat, o que falta e as perguntas para a OLX
- `docs/atribuicao-de-leads.md` — plano (10/12/2026; tela no PR #125 e Passo 2 de banco APLICADO em 11/12/2026, migrações
  `20261211145210`/`…37`/`…51`) da atribuição de leads por cargo:
  admin/gerente veem tudo e atribuem; operador só vê os dele; achados de segurança das políticas de `leads`
- `docs/edge-functions-rules.md` — classificação de `verify_jwt` por função
- `docs/backup-diario.md` — backup diário (17/12/2026): robô do GitHub, `.7z` criptografado no R2
  privado, e-mail, botão em Configurações → Backup, segredos e como restaurar
- `docs/R2_CORS_CONFIGURATION.md` — CORS do bucket de imagens
- `docs/supabase-migrations.md` — integridade de migrations e crons,
  regras e becos sem saída de reparo de histórico
- `docs/sessoes-cloud-git-push.md` — por que commits de sessão cloud/celular
  ficam presos sem upstream, como identificar e como resolver
- `docs/ferramentas-claude-mcp.md` — conectores MCP do Supabase (read-only x
  write), como chamar Edge Function direto do SQL, quando precisa do
  navegador, timeout do `net.http_post`, gotchas de `deploy_edge_function`
- `docs/postagem-automatica-redes.md` — plano e estado da postagem automática de
  veículos no Facebook/Instagram (fases, modelo da fila `social_posts` v2,
  decisões abertas, riscos)
- `docs/cadastro-busca-fipe.md` — plano (25/11/2026, não implementado) da busca FIPE manual no cadastro e
  do campo "Lugares" que guia a versão Webmotors de 5 ou 7 lugares
- `docs/tabela-fipe.md` — página pública /tabela-fipe (API FIPE v2 gratuita direto do
  navegador, limites, termos, riscos e becos sem saída)
- `docs/google-drive-integracao.md` — fotos e vídeos do Drive (Edge Function x
  Worker, contas Google diferentes, botão de vídeo separado)
- `docs/video-narrado-padrao.md` — **padrão obrigatório** dos vídeos de veículo com
  fotos e narração (prompt do roteiro, formatos, pastas no R2, testes sem gastar
  crédito da ElevenLabs, etapas). Preço nunca é falado; teste primeiro em modo de ensaio.

## Migrations

Nomeie `YYYYMMDDHHMMSS_descricao.sql`. Já houve colisão de timestamp no passado
(dois arquivos `20260624000000_*`) — confira que o seu é único. Cuidado
extra: mesmo com nome único, rodar um comando de reparo/registro usando só
o timestamp (sem o nome) pode pegar o arquivo errado se houver ambiguidade —
achado real em 16/08/2026, corrompeu um registro por engano (corrigido, ver
`docs/supabase-migrations.md`).

RLS é levada a sério aqui: várias migrations existem só para corrigir policy.
Ao criar tabela, crie a policy na mesma migration.

**Nunca escrever senha ou segredo em texto plano dentro de uma migration** —
nem como "temporário", nem hash local com senha previsível. Achado real em
16/08/2026: senha hardcoded (`add_access_control.sql`) válida pro login
principal da Adriana, sentada no histórico desde abril. Pra criar usuário de
teste, use a API de administração do Supabase Auth fora do código
versionado, ou peça pra Adriana criar manualmente.

## Integridade de migrations e deploys

Regras completas e "becos sem saída" em `docs/supabase-migrations.md` — leia
antes de mexer em histórico de migration ou cron. Resumo:

- Nunca `execute_sql` direto pra schema/cron — sempre migration.
- Depois de aplicar via MCP, sempre conferir (`migration list`) e renomear
  o arquivo local pro timestamp real.
- Antes de criar cron novo, checar se já existe um.
- Antes de reparo/operação em lote no histórico do banco, testar num item
  só primeiro ou tirar backup — nunca aplicar em lote sem entender o efeito
  completo (achado real: `repair --status reverted` apaga o texto original
  do SQL sem chance de desfazer).
- Antes de propor mudança em produção, autocrítica proativa ("o que um
  especialista atacaria nisso?") sem esperar ser perguntado.

## Git e deploy

- Remote: `carroeciaveiculos-lgtm/carro-e-cia-ve-culos-2fqheuud8`, branch `main`
- Mensagens de commit em português, prefixo `fix:` / `chore:` / `feat:`
- **Deploy do front: automático de verdade desde 28/09/2026** — via GitHub
  Actions (`.github/workflows/deploy.yml`), não mais Cloudflare Workers
  Builds (essa integração nunca existia de fato, ver histórico abaixo).
  Todo push no `main` que mexe em qualquer arquivo roda `bun run lint` +
  `bun run build` + `npx wrangler deploy` sozinho, usando os secrets
  `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID` do repositório no GitHub.
  Se o lint, o build ou a trava de configuração falharem, o deploy nem roda.
  **`git push` volta a valer como "publicou" de verdade** — só que agora é
  rastreável (rodar `gh run list`/`gh run view` pra conferir o resultado),
  diferente da promessa antiga que nunca foi checada.

  **ATENÇÃO — variáveis `VITE_*` (incidente de 04/10/2026, site em tela
  branca de 28/09 a 04/10).** O `.env` está no `.gitignore`, então o build do
  GitHub **não o tem**: tudo que o front lê de `import.meta.env.VITE_*` precisa
  estar no passo `Build` do `deploy.yml` (hoje `VITE_SUPABASE_URL` e
  `VITE_SUPABASE_PUBLISHABLE_KEY`, valores PÚBLICOS; `VITE_WHATSAPP_PHONE` e
  `VITE_SITE_URL` têm valor padrão no código). Variável `VITE_` nova = acrescentar
  lá, senão o GitHub constrói sem ela e o site quebra ao abrir
  (`supabaseUrl is required`, `#root` vazio). O workflow tem 3 proteções, **não
  remover**: (1) trava que cancela o deploy se o build não trouxer a URL do
  Supabase; (2) teste PÓS-deploy que abre o site publicado num Chrome e falha o
  job se o `#root` ficar vazio; (3) o `index.html` mostra uma mensagem com botão
  "Recarregar" se o app não montar em 8 s (em vez de tela branca).
  **"Deploy verde" não é "site no ar"**: depois de deploy do front, abrir
  `www.carroeciamotors.com.br`, `/estoque` e `/admin/login` e conferir que
  renderizam. O `.env` NÃO deve ser lido nem movido pelo Claude Code (regra de
  permissão); o deploy manual de emergência é
  `npx wrangler deploy --config "<caminho completo>/wrangler.jsonc"` rodado
  pela Adriana com `!` (o Claude Code é barrado nesse comando).
  Histórico: a nota aqui já disse "automático via Cloudflare Workers
  Builds" (confirmado 16/08/2026) — nunca existiu de fato
  (`wrangler.jsonc` não tinha nenhuma config de Git integration, achados
  de 22/09 e 28/09/2026 confirmaram push sem publicar nada). Corrigido pra
  "manual, sempre" em 28/09/2026, e horas depois trocado de novo pra esse
  workflow — não repetir o erro de assumir automático sem ver um
  `gh run view` de sucesso confirmando.
- **Deploy de function: automático para código, desde 28/09/2026** — via
  GitHub Actions (`.github/workflows/deploy-functions.yml`), disparado só
  quando o push mexe em algo dentro de `supabase/functions/**`. Detecta
  quais pastas de function mudaram (`git diff` contra o commit anterior) e
  faz `supabase functions deploy <nome>` só delas; se algo em
  `supabase/functions/_shared/` mudar, faz deploy de **todas** as
  functions (não dá pra saber com segurança quem depende de qual arquivo
  compartilhado). Usa o secret `SUPABASE_ACCESS_TOKEN`.
  **Limitação conhecida, não coberta por esse workflow**: mudar só o
  `verify_jwt` de uma function em `supabase/config.toml`, sem tocar no
  código dela, **não** dispara redeploy automático — o workflow só olha
  `supabase/functions/**`, não `supabase/config.toml`. Continua precisando
  de `supabase functions deploy <nome>` manual (ou a ferramenta MCP
  `deploy_edge_function`) nesse caso específico, seguindo o checklist do
  skill `nova-edge-function`.
- **Commitar ao final de cada sessão de trabalho relevante** — não deixar
  acumular por dias. Já aconteceu duas vezes (sessão 5: 39 arquivos parados
  desde 14/08; sessão 6: 61 arquivos parados no mesmo dia). `MEMORY_WORK.MD`
  e `PROXIMA_SESSAO.md` servem de checklist de fechamento de sessão.

Existe uma worktree em `../carro-e-cia-ve-culos-2fqheuud8.worktrees/` usada por
agentes — não é branch de trabalho manual.

## Memória de trabalho — manter em dia

`MEMORY_WORK.MD` (raiz do projeto) responde "onde paramos?" sem reler o
histórico de conversas — status do que está no ar e pendências abertas.
`AUDIT_REPORT.md` é histórico antigo, não é mais atualizado; **não confundir
os dois**.

**Atualize `MEMORY_WORK.MD`** ao concluir um pedaço de trabalho relevante
(nova função, integração, bug corrigido em produção) e, principalmente,
**antes de a conversa terminar** — pra próxima sessão já começar sabendo o
estado real. Detalhe técnico continua indo pra `docs/<assunto>.md`, não pra
esse arquivo; ele é só o resumo + pendências.

**Sempre que for fechar uma sessão, atualize também `PROXIMA_SESSAO.md`**
(raiz do projeto) — um prompt pronto pra copiar e colar como primeira
mensagem da sessão seguinte, com o que precisa de ação da Adriana e o que
é só andamento meu, pra não ter que reconstruir esse contexto do zero.

## Manual Operacional do Sistema — manter atualizado sempre

Regra definida pela Adriana em 17/08/2026: **toda funcionalidade nova ou
ajustada no painel precisa de um artigo correspondente na Central de Ajuda**
(`/admin/ajuda`, tabela `ajuda_conteudos`) — isso não é tarefa separada,
é parte de considerar o trabalho terminado, no mesmo espírito de manter
`MEMORY_WORK.MD` em dia.

- Cada artigo = um fluxo real que alguém executa ("Criar Usuário", "Postar
  Vaga nas Redes"), não documentação de código.
- Campos: `titulo`, `setor_id` (setor dono do fluxo — tabela `setores`),
  `categoria` (módulo do sistema), `caminho` (rota no painel), `o_que_e`,
  `para_que_serve`, `quando_utilizar`, `como_utilizar` (passo a passo real,
  testável), `dependencias` (o que precisa existir antes).
- Escrita exige nível `admin_master` ou `gerente` (RLS aplicado, não é só
  visual) — ver `20260817124432_setores_e_seguranca_usuarios.sql`.
- Antes de escrever um artigo sobre algo que já existia (não foi eu quem
  construiu agora), confirmar como o fluxo funciona de verdade primeiro —
  não assumir, mesma regra de `autocritica-antes-de-propor`.
- Mapa de rota → setor fica em `src/lib/setor-acesso.ts` — se um artigo
  cita uma página que ainda não tem setor mapeado, considerar se o mapa
  também precisa de ajuste, não só o artigo.
- **Checklist do que falta**: `docs/manual-operacional-contexto.md` lista
  toda página do sistema por setor e marca ✅ o que já tem artigo. Regra
  ampliada em 17/08/2026: não é só documentar o que acabei de construir —
  ao fechar qualquer tarefa que tocou o painel, checar esse documento e,
  se sobrou lacuna relacionada ao que foi mexido, já escrever o artigo
  como parte do trabalho, sem esperar a Adriana pedir explicitamente.
  Fechar lacunas antigas não relacionadas à tarefa do momento continua
  sendo por iniciativa da skill `manual-operacional` (`.claude/skills/`),
  não automático a cada sessão.

## A PREENCHER pela Adriana

Estas são regras de negócio que não dá para deduzir do código. Quanto mais
específico aqui, menos eu erro:

- **Status de veículo**: existem `disponivel`, `devolvido`, `em_preparacao`,
  `rascunho`. Qual é o fluxo válido entre eles? Veículo vendido pode ser deletado
  ou só muda status?
- ~~**Preço**~~ **RESPONDIDO em 10/08/2026.** Decimal com 2 casas (`numeric`), não
  centavos. Dois campos, com donos bem diferentes:
  - `preco_venda` é o **"Por"** — o valor que o cliente paga. Definido por quem
    cadastra o veículo em `src/pages/admin/VehicleFormModal.tsx`, e usado em todo
    o resto (site, card, página do veículo, documentos, Mercado Livre).
  - `preco_revenda` é o **"De"** — o preço riscado de vitrine, só referência.
    **CORRIGIDO em 11/12/2026 (a nota de 10/08 de que era "campo órfão" ficou
    desatualizada):** desde a regra de 12/08/2026 o `VehicleFormModal.tsx` e a
    `nina-estoque` gravam `preco_revenda = valor_fipe` ao salvar um veículo; o
    `_shared/wm-soap.ts` o lê para mandar como `<PrecoReal>` à Webmotors e o
    gatilho da Webmotors reage a mudança nele. O robô diário da FIPE NÃO o
    atualiza (decisão da Adriana em 11/12: portais usam o preço de venda), então
    ele pode divergir de `valor_fipe`. Ver `docs/tabela-fipe.md`.

  A Webmotors exige `PrecoReal` **estritamente maior** que `PrecoVenda`; iguais
  dão `22|78` e **bloqueiam** a publicação (`CodigoAnuncio` volta 0). Ela também
  valida o "De" contra a FIPE (código `105`), então não dá para simplesmente
  inflar o valor. Ver `docs/webmotors-integracao.md`.

- **Números de WhatsApp/telefone — atualizado em 19/08/2026.** Cinco números,
  papéis fixos, não intercambiáveis:
  - `5534997384177` (Clara) — atendimento geral do site: chat, CTAs, botões de
    veículo, campanhas, landing pages, conteúdo gerado por IA. É o padrão em
    `src/lib/whatsapp.ts` (`getWhatsAppLink`) — não hardcode outro número num
    fluxo genérico, deixe cair no padrão.
  - `5534998037651` (WhatsApp Business dedicado, atendido manualmente pela
    Adriana/equipe Km Zero) — em botões/fluxos de **consórcio**
    (`ConsorcioAuto.tsx`, card "Falar com Adriana" em `Sobre.tsx`), e como
    destino do encaminhamento que a Clara faz quando `criar_lead_crm` recebe
    `tipo=consorcio` (`PARCEIROS_ENCAMINHAMENTO` em `ai-sdr/index.ts`) — a
    Clara manda o cliente pra esse número por link e desliga a IA pra esse
    lead. Antes desse ajuste, tudo isso usava o celular pessoal da Adriana
    (`5534984080220`).
  - `5534984080220` (celular pessoal da Adriana) — agora só como destino dos
    alertas administrativos internos (novo agendamento, relatório diário,
    no-show, lead do Meta Ads, artigo pronto pra revisão) e do comando de
    WhatsApp autorizado (`AUTHORIZED_PHONES`, checado via `isAuthorizedPhone()`
    — tolera o wa_id vir sem o 9º dígito, achado 12/09/2026 — junto com o
    número do Fernando). O webhook que a Meta de fato chama pra WhatsApp é
    `receive-leads/index.ts` (achado 12/09/2026) — `whatsapp-webhook/index.ts`
    e `webhook-portais/index.ts` também processam `whatsapp_business_account`
    mas não recebem tráfego real, parecem código morto/duplicado. Vem de
    `social_configuracoes.whatsapp_number` — esse campo é só pra alerta
    interno, nunca pra link público de WhatsApp.
  - **Conta de anúncio da Meta usada pelo sistema (`META_AD_ACCOUNT_ID`)**:
    `4333456556917039` ("carroecia_bot_claude"), desde 15/09/2026 — trocado
    a pedido da Adriana pra separar o número de WhatsApp
    (+55 34 9738-4177) da conta antiga. **Regra permanente dela: nunca
    usar/consultar a conta "Ca - Carro e Cia" (`act_515820120462587`) a
    menos que ela peça explicitamente** — vale pro `ads-agent`, qualquer
    diagnóstico, qualquer chamada à API da Meta.
  - `5534992000300` (Gabriel) — em botões/fluxos de **seguro auto**
    (`SeguroAuto.tsx`), e como destino do encaminhamento da Clara pra
    `tipo=seguro_auto` (mesmo mecanismo do consórcio: link pro cliente +
    IA desligada).
  - `553433159400` (fixo da loja) e `5534992893615` (celular da loja) — **só
    ligação direta** (`tel:`), nunca `wa.me`. Aparecem no `telephone` dos
    dados estruturados (schema.org, `SEO.tsx`/`Index.tsx`/`VenderMeuCarro.tsx`)
    e no rodapé/"Onde estamos" do site.

  Números individuais da equipe no rodapé (Luiz, Roberto etc.) são à parte,
  não seguem essa hierarquia.
  - **Números da equipe que nunca viram lead (desde 25/11/2026)**:
    `EQUIPE_PHONES` em `_shared/whatsapp-commands.ts`, checados por
    `isEquipePhone()` (que inclui também `AUTHORIZED_PHONES`). Hoje:
    `5534992893615` (Roberto Junior / celular da loja — em 23/11 mandou 22
    fotos e virou 2 leads) e `5534997150409`. **Correção de 12/12/2026
    (Adriana): o 5534997150409 NÃO é mais do Pedro — é o aparelho da equipe
    de vendas**, usado para a Clara interagir com a equipe. Eles **não** dão
    comandos à Clara. Esse aparelho recebe o aviso de agendamento novo
    (`WHATSAPP_VENDEDORES_AVISO` em `ai-sdr/index.ts`; desde 25/12/2026 o Roberto
    Junior também está nessa lista, com o aviso de atendimento humano) e o aviso de lead novo
    (`aviso-lead-novo`, template `aviso_novo_lead`). Aviso de atendimento humano
    e de lead quente dependem dos templates `aviso_atendimento_humano` e
    `aviso_lead_quente` (criados em 12/12, aguardando aprovação da Meta;
    uso pela Clara ainda NÃO construído). Briefing do agente `web-designer-senior.md`
  mantido em sincronia com o número da Clara.

- **Leads**: o que nunca pode faltar num lead? Qual o SLA/fluxo depois que entra?
- **Publicação em portais**: existe aprovação manual antes de subir anúncio?
- **O que eu nunca devo mexer sem te perguntar?** (ex.: migrations em produção,
  credenciais de portal, disparo de WhatsApp real)

## Como ler a memória do projeto (obrigatório)

O arquivo `MEMORY_WORK.MD` é histórico: tem mais de 4.400 linhas e NÃO deve ser lido inteiro.

Ordem de leitura, sempre:

1. `PROXIMA_SESSAO.md` primeiro — é o estado atual, tem ~120 linhas, cabe inteiro.
2. `MEMORY_WORK.MD` — leia apenas as primeiras 60 linhas (índice e estado operacional).
3. Para consultar uma sessão específica, use o índice e leia só o intervalo necessário (offset/limit), nunca o arquivo completo.
4. Leia o arquivo inteiro somente se a tarefa for explicitamente análise histórica.

Trate qualquer anotação de sessão como "indício", nunca como estado atual. O estado atual está em `PROXIMA_SESSAO.md`.


## Regras do projeto por assunto

Regras detalhadas que antes viviam agrupadas no `AGENTS.md`, consolidadas aqui em
28/10/2026. Consultar a área correspondente antes de agir — não redescobrir a regra
a cada sessão.

**Atitude e comunicação**
- **Idioma pt-BR** — responder sempre em português brasileiro.
- **Perfil da Adriana** — não é dev experiente; explicar com exemplo concreto e sem jargão.
- **Resumo + teste + próximo passo** — fechar cada ação com o que foi testado/funcionando,
  qual o próximo passo e a memória do projeto em dia.
- **Lista de progresso no rodapé** — em tarefa de vários passos, terminar a resposta com
  feito (riscado) × pendente.
- **Erros sempre em português** — nunca mostrar erro cru do driver/banco em inglês; usar
  `mensagemErroAmigavel` (revenda).

**Autorização e segurança**
- **Autorizar antes de implantar** — explicar o quê/porquê/antes/depois e pedir OK antes
  de qualquer mudança.
- **Estilo conservador** — na dúvida, escolher o caminho seguro e recuperável; nunca
  arriscar perda.
- **Autocrítica antes de propor** — rodar "o que um especialista atacaria" por conta
  própria antes de propor mudança em produção.
- **Prompt da Clara só com autorizo** — nunca alterar `ai_prompts_config` sem "autorizo"
  específico da Adriana, sempre registrado.
- **Escopo só Projeto Site Carro e Cia** — nunca investigar outros projetos Supabase da
  conta (existe 2ª org com CRM/MyFinance.Ai).

**Git e entrega**
- **Commit e push juntos** — ao pedir autorização de commit, já perguntar sobre o push
  na mesma mensagem (o deploy automático depende do push).
- **Manter sistema limpo** — apagar function/arquivo temporário assim que usar, e sinalizar
  sujeira pré-existente encontrada pelo caminho.
- **Sistema local sincronizado** — manter local alinhado com Supabase/GitHub/Cloudflare e
  avisar quando estiver sincronizado.
- **Lembrar de commit e push a cada alteração** — em TODA resposta em que houver arquivo
  alterado e sem commit, encerrar com um lembrete curto: quais arquivos ficaram sem commit
  e a pergunta "commito e dou push?". Repetir enquanto houver alteração pendente. Lembrar
  também que o deploy só acontece quando o PR é mesclado no `main`. (Regra da Adriana,
  01/11/2026.)
- **Enviar localhost antes de testar** — mandar link `localhost:8080` para ela testar antes
  de commit/push.
- **Status real, não memória** — testes/implementação devem sempre ler o status real da API
  da plataforma, nunca confiar no nosso banco/cache.
- **Flags de publicação não confiáveis** — nunca usar `publicado_napista`/`webmotors`/`ml`
  como fonte de verdade, sempre `sync_log`.

**Memória e documentação**
- **Manter memória atualizada** — atualizar `MEMORY_WORK.MD`/memória a cada ajuste, não só
  ao fechar sessão.
- **Preencher PROXIMA_SESSAO ao fechar** — relatar estado, feito, planejado e pendências no
  arquivo de continuidade da sessão.
- **Manual operacional atualizado** — toda função nova/ajustada no painel ganha artigo na
  Central de Ajuda, sempre.
- **Listar repositórios ao iniciar sessão** — no início de toda sessão, listar pastas de
  `C:\Projeto` e perguntar qual repositório é o foco do chat.
- **Conferir hash de referência** — o hash da sessão em `PROXIMA_SESSAO.md` deve ser
  conferido contra `git log --oneline -1` a cada sessão; se divergir, o arquivo está
  desatualizado.
- **Âncora verificável ao editar arquivo** — ao instruir colagem num arquivo do projeto, o
  agente fornece uma âncora textual verificável (o trecho exato que precede o ponto de
  inserção) e o comando de conferência antes da colagem. Nunca descreve posição ("é o último
  item", "vem antes de X", "está na linha N") com base em leitura anterior do arquivo —
  sempre confirma o estado atual primeiro.

**UI e visual**
- **Cards de veículo: tamanho + sem corte** — card do mesmo tamanho, foto centralizada,
  espaço mínimo nas laterais, sem corte nem zoom.
- **Página única de regras de IA** — `/admin/prompts-ia` edita regra por botão via
  `ai_prompts_config`; checar slug antes de mexer em código de function.

**Integrações**
- **Meta Ads: API, não MCP** — contas reais da Carro e Cia sem MCP liberado ainda; usar
  `META_ADS_TOKEN` via API direta até a Meta liberar.
- **Conector Meta Ads MCP** — token expira em 1-2h; rodar `claude mcp list` para reconferir
  status a cada sessão, não assumir.
- **Conector Resend MCP** — envia e-mails de candidatos a vagas para
  `rh@carroeciamotors.com.br` e futuras automações.
- **Conector Google Ads MCP** — caseiro, só na pasta `carroecia-api-google-ads`;
  `CONNECTION_CLOSED` pode ser 3 causas, rodar script direto para ver qual.
- **Arquitetura de contas Meta** — 3 Business Managers (cuidado, 2 se chamam "Carro e Cia"),
  páginas/anúncios/catálogos/WABA/pixels mapeados.

**Contexto do ambiente**

- **Projetos ativos 2026** — revenda (rodar de `C:\Projeto\Revenda Carro e Cia\...`),
  corretora de seguros, blog de nutrição.
- **Contas GitHub e SSH** — 3 contas (uma por empresa), apelidos SSH e e-mail por
  repositório.
- **Org Empresas-do-Grupo-Adriana** — org vazia, 3 owners; repos ficam na conta pessoal.
- **Infra Carro e Cia** — Supabase/Workers; **site só publica com `wrangler deploy`
  manual, push não basta.**

**Pendências e pontos de atenção**
- **Auth via API key — DESATUALIZADO (23/08/2026)** — indício de assinatura Claude.ai;
  confirmar com `/status` antes de usar.
- **Conferir match rate do Pixel** — checar daqui uns dias se subiu do zero após o fix de
  19/08/2026.
- **Supabase MCP oficial, pendente de checar** — servidor `mcp.supabase.com` adicionado em
  18/09/2026; checar na próxima sessão se resolve o role read-only.
