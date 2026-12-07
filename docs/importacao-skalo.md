# Procedimento seguro: importar os leads do Skalo para o CRM do site

07/12/2026. Detalha o Bloco G de `docs/plano-geracao-reversa-skalo.md`.

## O que foi verificado (07/12, só leitura)

**Arquivo:** a planilha completa do Skalo (`leads_campanha_2026-12-07.csv`).

- 944 linhas, 25 colunas, `;`, UTF-8.
- Telefones: 933 sem o 55, 5 com 10 dígitos, 1 com 55; 5 leads sem telefone.
- CPF: 49 (43 só números, 6 com pontuação).
- Data de criação só com o dia (25/06/2026 a 07/12/2026).
- Etapas: 830 PERDIDOS, 53 EM CONTATO, 27 "-", 16 VENDAS, 14 LEADS, 4 AGENDAMENTOS. São 98 abertos.
- 1 agendamento futuro (confirmado). Não há id do lead do Skalo: a chave é o telefone.
- O arquivo fica **fora do projeto** (pasta temporária) e é apagado no fim.

**Banco (site):**

- `leads` tem 157 linhas hoje.
- Não há regra de unicidade de telefone, só as chaves de vendedor e de veículo.

**O que dispara sozinho e precisa ser travado antes:**

| Gatilho ou rotina                                     | O que faria com 944 leads importados                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `trg_aviso_lead_novo` (ao inserir)                    | **944 WhatsApps** de "lead novo" para o celular da loja                                                          |
| `trigger_notify_lead_fechado` (inserir com `fechado`) | **16 "compras" enviadas à Meta** (Conversions API), estragando as métricas dos anúncios                          |
| `re-engagement-cron` (todo dia às 10h UTC)            | Mensagem para os leads abertos e frios, **sem olhar se a Clara está ligada nem a origem** (cerca de 98 clientes) |
| `ai_enabled` vale `true` por padrão                   | A Clara poderia responder ou ser acionada                                                                        |
| `lembrete-agendamento` e `no-show`                    | Mensagem ao cliente se o agendamento entrar em `agendamentos_visita`                                             |
| `handle_lead_status_notification`                     | Só na mudança de etapa (UPDATE). A inserção não aciona                                                           |
| `clara-retomada-cron`                                 | Só pega lead com `ai_desligada_auto_em` preenchido. A importação deixa esse campo vazio: seguro                  |

## Por que este caminho

- **Os dados não passam pela conversa com o Claude.** A Adriana sobe o CSV pelo painel do
  Supabase (Table Editor, "Import data from CSV") numa tabela de passagem. O Claude só vê
  contagens.
- **Tabela de passagem** (`importacao_skalo_leads`): RLS ligada e sem nenhuma política, ou seja,
  ninguém lê pelo site ou pelo app. Só o serviço e o painel. É apagada no fim.
- **Os leads importados são marcados com `source = 'skalo_import'`.** Isso serve para
  três coisas:
  1. os gatilhos e as rotinas pularem esses leads;
  2. dar para conferir;
  3. desfazer tudo de uma vez.
- **A carga é uma transação só:** ou entram todos, ou nenhum.
- **Lead que já existe no site** (mesmo telefone, com ou sem 55): **não é sobrescrito**. Só os
  campos vazios são completados (CPF, e-mail, veículo), e o resto do Skalo vai para
  `notas_internas`.
- **Backup** de `leads` numa tabela de cópia antes da carga.

## Etapas

### Etapa 1: travas (antes de qualquer dado)

- **1a. Migration [A]:** os dois gatilhos passam a ter
  `WHEN (NEW.source IS DISTINCT FROM 'skalo_import')`. Nada muda para os leads de verdade.
- **1b. Código:** no `re-engagement-cron`, pular `source = 'skalo_import'`. Segue o fluxo de PR,
  merge e deploy, com o deploy conferido.
- **1c. Migration [A]:** criar a tabela de passagem `importacao_skalo_leads`, com as 25 colunas em
  texto, RLS ligada e sem acesso de `anon` nem de `authenticated`.

### Etapa 2: subir o arquivo (Adriana, no painel do Supabase)

Table Editor → `importacao_skalo_leads` → Insert → Import data from CSV →
`skalo_leads_utf8.csv`, que o Claude já preparou: UTF-8, vírgula e cabeçalhos sem acento.

### Etapa 3: ensaio (só leitura, o Claude)

Relatório só com contagens:

- quantos são novos e quantos já existem no site pelo telefone;
- etapas e canais mapeados;
- vendedores que não casam com nenhum usuário;
- CPFs inválidos.

### Etapa 4: carga [A] (gravação de dado, autorização separada)

Uma transação:

1. Copiar `leads` para `leads_backup_20261207`.
2. Inserir os novos com:
   - `source='skalo_import'`, `origem` pelo canal;
   - `status` pela etapa: LEADS e "-" → novo, EM CONTATO → em_contato, AGENDAMENTOS → agendamento,
     VENDAS → fechado, PERDIDOS → perdido;
   - `temperatura` pela prioridade;
   - `responsavel_id` pelo nome, sem acento. "Carro & Cia" e "-" ficam sem responsável;
   - `cpf` só com números;
   - `telefone` com 55;
   - `created_at` = a data do Skalo;
   - `ai_enabled=false`;
   - `motivo_perda`;
   - `notas_internas`: as notas do Skalo, mais o agendamento, a visita e as tags em texto.
3. Para os que já existem: completar só os campos vazios e anotar "Importado do Skalo em 07/12".

**Agendamentos:** **não** entram em `agendamentos_visita`, porque as rotinas mandariam lembrete
ao cliente. Ficam em texto nas notas. O único agendamento futuro é avisado à equipe para
lançar à mão.

### Etapa 5: conferência e limpeza

- Contagem por etapa e por canal, Skalo contra site.
- 5 leads conferidos à mão no Kanban.
- Apagar a tabela de passagem e os arquivos locais.
- O backup fica 30 dias.

**Plano de volta:** `delete from leads where source='skalo_import'`, mais a restauração dos campos
completados a partir de `leads_backup_20261207`.

### Depois: as conversas

Quando o suporte da Skalo mandar a exportação, ou se a Adriana decidir pela leitura pelo
navegador: mesmo desenho (passagem → ensaio → carga em `conversation_history` com
`sender` mapeado e a data original), ligado ao lead pelo telefone.

## Resultado (07/12/2026, executado)

- **Carga:** uma transação só, via SQL (`execute_sql`). A tabela de backup `leads_backup_20261207`
  é temporária e foi criada fora das migrations de propósito: tem RLS ligada, sem acesso de `anon` nem
  de `authenticated`, e fica com os 157 leads de antes. **Apagar depois de 06/01/2027.**
- **Números:**
  - `leads` passou de 157 para 1.090;
  - 933 leads entraram com `source='skalo_import'` (928 novos com telefone e 5 sem telefone), todos com
    a Clara desligada;
  - 11 leads do Skalo já existiam no site. Eles completaram 13 leads do site, porque há telefone
    repetido no site, e nada foi sobrescrito.
- **Por etapa:** 820 perdido, 53 em_contato, 41 novo, 15 fechado e 4 agendamento. Bate com o Skalo
  descontados os 11 que já existiam. 71 ficaram sem responsável ("Carro & Cia" ou "-").
- **Chave de telefone:** DDD mais os 8 últimos dígitos. O site guarda a maioria no formato do WhatsApp,
  **sem o 9**; o Skalo, com o 9. A comparação pelo número inteiro achou só 2 repetidos, em vez de 11.
- **Avisos:** nenhuma chamada a `aviso-lead-novo` nem a `meta-messaging-capi-purchase`, e nenhuma
  mensagem para leads importados (logs e `conversation_history` conferidos às 12:25 UTC e depois).
- **5 linhas sorteadas** conferidas campo a campo (nome, CPF, e-mail, etapa, data, vendedor, Clara
  desligada): todas batem.
- **Limpeza:** a tabela de passagem foi apagada (migration `20261207131455`) e os CSVs locais também.

### Problemas encontrados e corrigidos (07/12/2026, mesmo PR)

- **Corte de 1.000 linhas.** A API do Supabase devolve no máximo 1.000 linhas por consulta
  (inferido: é o padrão; a configuração deste projeto não foi conferida). Com 1.090 leads, as telas que
  buscavam tudo de uma vez perdiam linhas. O mais grave era **Conversas**: ela ordena por
  `updated_at`, os 933 importados entraram com `updated_at` = hoje e ocupavam o topo, então até
  90 leads reais do site podiam sumir da lista.
  - **Correção:** `buscarTodasAsPaginas()` em `src/services/leads.ts` busca página por página com
    `.range()`, sempre com `.order('id')` no fim para desempatar. Usada em `Leads.tsx`,
    `Conversas.tsx`, `Dashboard.tsx` (gráfico por origem) e `RelatorioLeads.tsx`.
  - **Sem correção:** `RelatorioClientes` (só vendas, hoje 16) e `ConversionMonitor` (só leads com
    veículo).
- **Resumos internos.** A regra:
  - **"Chegou agora" pula a carga do Skalo:** os novos das últimas 24 h em `resumo-leads-cron`,
    os leads do dia em `daily-report-cron` e o alerta de canal silencioso, que seria escondido
    por um lead importado com data recente.
  - **"Carteira em aberto" continua contando:** em contato e parados em novo no resumo do Pedro.
    Esses importados são o trabalho real da equipe a partir de 07/12.

## Conversas ativas do Skalo (07/12/2026, executado)

**Como foram copiadas (só leitura, com a sessão de Administrador do Skalo no Chrome):**
- A tela `/conversador` busca a lista em `GET /api/chat/conversations` e as mensagens em
  `GET /api/chat/conversations/{id}/messages`. Ler as mensagens **não** marca a conversa como
  lida: isso é um `POST …/read` separado, que nunca foi chamado.
- A lista só traz a **caixa ativa** (84 conversas, mensagens de 14/11 a 07/12). As conversas mais
  antigas não aparecem na lista; buscar números de conversa fora dela foi recusado de propósito,
  porque não daria para garantir que são da Carro e Cia. O histórico antigo depende do pedido
  formal de exportação ao Skalo.
- Ritmo de 1 conversa a cada 0,7 s. O arquivo foi montado no navegador e baixado; o conteúdo das
  mensagens não passou pelo chat do Claude.

**Carga (mesmo desenho dos leads):** tabela de passagem `importacao_skalo_conversas` (RLS, sem
acesso), CSV subido pelo Table Editor, ensaio, carga e remoção da passagem.

| Item | Número |
|---|---|
| Mensagens copiadas | 1.193 (84 conversas) |
| Gravadas em `conversation_history` | **1.169**, ligadas a 82 leads, todos `source='skalo_import'` |
| Descartadas | 24 mensagens de 2 conversas sem lead no site (decisão da Adriana: virão na exportação completa) |
| Remetente | `client` 233, `bot` 320 (o Skalo marcava como IA), `human` 627, `internal_note` 13 (contagem antes do descarte) |

- **Marca:** `wamid = 'skalo:<id da mensagem no Skalo>'`. Repetir a carga não duplica, e o
  rollback é `delete from conversation_history where wamid like 'skalo:%'`.
- **Data original** de cada mensagem em `created_at`. Fotos e áudios entraram como `[imagem]`,
  `[áudio]` etc. (os arquivos ficam no Skalo); falha de entrega como `[Skalo: não entregue]`.
- **Por que nada disparou:** `conversation_history` não tem gatilho. As rotinas que leem o
  histórico (`follow-up-2h-cron`, `clara-retomada-cron`, `re-engagement-cron` e outras) só agem em
  lead com `ai_enabled=true` ou `ai_desligada_auto_em` preenchido; os 82 estão com os dois
  desligados (conferido antes da carga). O tempo real da tela Conversas só atualiza a prévia.
- Arquivos locais apagados e passagem removida (migration `20261207192221`).

### Becos sem saída
- Status `resolved`, `pending`, `snoozed`, `closed`, `attendance=all` e a paginação por cursor
  não mostram conversas fora da caixa ativa.
