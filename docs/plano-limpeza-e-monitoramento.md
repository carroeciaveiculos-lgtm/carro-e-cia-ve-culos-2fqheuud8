# Plano — limpezas, sobras e alerta antecipado do sistema

Criado em 02/12/2026, depois da pane do banco de 12:45–13:36 (Brasília). Estado: **item 0 e Fase A feitos em
02/12/2026; Fase B item 1 (vigia de fora) pronto no PR #69; resto da B, C e D são plano.** Cada fase pede autorização própria.

## 0. O que já foi feito (02/12/2026, com "autorizo" da Adriana)

- `VACUUM (FULL, ANALYZE) net._http_response` — tabela onde o banco guarda as respostas das chamadas às functions.
  **Antes: 79 MB para 492 linhas. Depois: 688 kB, as mesmas 492 linhas.** O banco inteiro tinha 164 MB.
  Sem perda de dado (compactar não apaga linha). Última faxina automática dessa tabela tinha sido em 05/08/2026.
- **Fase A aplicada** — migration `20261202182314_limpeza_historico_cron.sql`:
  - crons novos `limpeza-historico-cron` (`0 5 * * *`, apaga histórico > 14 dias) e `faxina-semanal-banco`
    (`30 5 * * 0`, `vacuum (analyze) net._http_response, cron.job_run_details`), ambos ativos;
  - limpeza inicial: `cron.job_run_details` de 67.302 para 15.983 linhas (mais antiga agora 18/11). Antes de
    apagar, conferido: **0 falhas** nas linhas com mais de 14 dias (22 jobs, desde 24/06) — nada de diagnóstico perdido;
  - `VACUUM (ANALYZE)` manual logo depois. O arquivo da tabela continua com 37 MB (VACUUM simples não devolve espaço,
    só o reaproveita — ela para de crescer). Banco inteiro: **164 MB → 85 MB** (a maior parte veio do item anterior).
  - **A conferir:** 1ª rodada da limpeza 03/12 05:00 UTC; 1ª faxina domingo 07/12 05:30 UTC (`cron.job_run_details`
    com `status = 'succeeded'`). Se quiser devolver os 37 MB, `VACUUM FULL cron.job_run_details` manual (trava a
    tabela por segundos; os crons esperam) — só com autorizo.

## 1. A pane de 02/12 (registro)

Verificado nos logs do Supabase (`postgres_logs`, `edge_logs`), horários de Brasília:

- Volume gravado pelo banco igual o dia todo (32–49 MB a cada 5 min), mas o tempo para gravar no disco subiu de
  0,3–2 s para 12–29 s entre 12:45 e 13:36. Resultado: 51 consultas canceladas, 44 crons sem conseguir iniciar,
  504 no painel, no site e nas functions. Normal de novo a partir de 13:40.
- Não foi o merge do PR #67 (só functions e docs; 1h15 normal depois do deploy), nem o wsrv.nl (0 pedidos na hora
  em que começou), nem a limpeza do `pg_net` (vítima: média de 1 s, 0 leituras de disco; chegou a 1.091 s na pane).
- **Em aberto:** por que o disco ficou lento — limite de uso do disco do plano ou falha da Supabase. Só o painel
  mostra: Reports → Database → "Disk IO % consumed". A página de status não registrou incidente.

Lição: **o sistema não tem nenhum aviso de saúde.** Quem percebeu foi a Nina, testando o painel.

## 2. Como estão hoje as limpezas (verificado em 02/12/2026, 14:50)

| O quê                                           | Tamanho / volume                                             | Quem limpa hoje                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cron.job_run_details` (histórico dos crons)    | **37 MB, 67.302 linhas desde 24/06** — o maior item do banco | **Ninguém.** A Supabase avisa que o pg_cron não limpa isso sozinho ([doc oficial](https://supabase.com/docs/guides/cron/quickstart), "Inspecting job runs") |
| `net._http_response`                            | 688 kB após o item 0                                         | O `pg_net` apaga as respostas com mais de 6 h; mas o espaço só volta com faxina (autovacuum parado desde 05/08)                                             |
| `meta_webhook_logs`                             | 8 MB, 8.600 linhas desde 19/06                               | Ninguém                                                                                                                                                     |
| `logs_integracao`                               | 4,5 MB, 15.903 linhas desde 14/04                            | Ninguém                                                                                                                                                     |
| `r2_migration_log`                              | 2,5 MB, 2.189 linhas                                         | Ninguém (migração ao R2 é antiga)                                                                                                                           |
| `sync_log`                                      | 0,9 MB, 1.765 linhas desde 13/07                             | Ninguém — **é a fonte de verdade das publicações** (regra do projeto), cuidado                                                                              |
| `logs_ia`                                       | 0,4 MB, 1.611 linhas desde 01/06                             | Ninguém                                                                                                                                                     |
| `whatsapp_mensagens_processadas`                | 0,3 MB, 781 linhas                                           | Ninguém (só serve para não processar a mesma mensagem 2×)                                                                                                   |
| Fotos no R2 de carro vendido/devolvido/excluído | fila `r2_limpeza_fila`: 5 pendentes, próxima 27/12           | **Sim** — cron `r2-limpeza-diaria` 03:30                                                                                                                    |
| Posts rascunho da esteira                       | —                                                            | **Sim** — a própria `esteira-proximo-post`                                                                                                                  |

Crons: 19 ativos. O `simulador-clara-cron-job` roda **a cada minuto** (1.440 vezes/dia); todos os outros juntos
dão ~830/dia. Ou seja, ~63% das linhas do histórico de cron e das respostas do `pg_net` vêm dele.

Sobras fora do banco (verificado no git em 02/12):

- 23 branches locais; 35 remotas, das quais **33 já mescladas** na `main`.
- 1 worktree de agente: `agents/token-architecture-analysis-and-fixes`.
- Não rastreados: `.wrangler/` (316 kB, cache do wrangler — falta no `.gitignore`) e a pasta `ERP Financeiro Carro e Cia Motors/`.
- `supabase/migrations-rascunho/` com 2 arquivos.
- Fotos antigas no Supabase Storage (ex.: `logos-e-imagens/inventory/FJK7E17/...`) ainda pedidas pelo wsrv.nl e
  respondendo 400/429/544 — alguém ainda aponta para o endereço antigo (a descobrir quem).

## 3. Plano

### Fase A — limpezas automáticas no banco (migration, precisa de "autorizo")

Revisada em 02/12/2026 depois dos argumentos contra (seção 4): **agora entra só o histórico dos crons.**

1. Cron diário `limpeza-historico-cron` (04:00): apagar `cron.job_run_details` com mais de **14 dias**.
   Primeira execução apaga ~60 mil linhas → logo depois `VACUUM` da tabela. É o maior item do banco (37 MB),
   a Supabase recomenda e nenhuma tela do painel mostra esse histórico.
2. Cron semanal (domingo 04:30): `VACUUM (ANALYZE) net._http_response` e `cron.job_run_details`
   (faxina leve, sem trava longa). `VACUUM FULL` só manual, se o tamanho voltar a subir (alerta da Fase B avisa).

Rollback: `cron.unschedule('<nome>')`. Linhas apagadas não voltam.

**Adiado — retenção das tabelas de log.** Só entra com decisão da Adriana sobre uso e LGPD:

- `logs_ia`, `logs_integracao` e `meta_webhook_logs` aparecem nas telas Auditoria e Logs do painel
  (`Auditoria.tsx`, `Logs.tsx`): apagar tira histórico da tela.
- Guardam textos de conversa com lead (dado pessoal): a LGPD favorece prazo curto. Prazo exato = advogado.
- `r2_migration_log`: pode ser o único mapa endereço antigo (Supabase) → R2; não apagar antes de resolver as
  fotos antigas ainda pedidas (item C6). Conferir as colunas antes de decidir.
- `whatsapp_mensagens_processadas`: só evita responder 2× à mesma mensagem (`receive-leads/index.ts:546`);
  apagar o que é antigo não afeta nada — pode entrar quando os outros entrarem.
- `sync_log`: não apagar (fonte de verdade das publicações).
- As 6 tabelas somam ~17 MB: o ganho é pequeno; o problema de volume é o histórico dos crons.

**Cancelado — mudar o `simulador-clara-cron-job` para 2 em 2 min.** Com o histórico de crons limpo a cada
14 dias o volume deixa de pesar; mexer na Clara não traria ganho real.

### Fase B — alerta antecipado ("prever")

Alerta **avisa**, não evita a pane. Se o gráfico de disco (item em aberto da seção 1) mostrar 100%, a solução é
aumentar o plano de computação, não mais monitoramento.

O ponto central: **um vigia que mora dentro do banco não avisa quando o banco cai** (os crons pararam junto).
Por isso são duas camadas:

1. **Vigia de fora (GitHub Actions, grátis) — FEITO 02/12/2026, `.github/workflows/vigia-saude.yml`.** Às
   `7,22,37,52` de cada hora lê 1 veículo pela API pública (mesma chave do site, lida do `deploy.yml`, sem
   segredo). Se falhar ou passar de 5 s, repete em 60 s; falhando de novo, o job falha e o GitHub manda e-mail
   à conta `carroeciaveiculos-lgtm`. Testado localmente nos dois casos (normal → passa; tabela inexistente →
   falha nas 2 tentativas). Rodar à mão: aba Actions → "Vigia de saude".
   **Beco sem saída (03/12/2026):** a 1ª versão também abria a home do site e falhou na 1ª rodada no GitHub —
   a Cloudflare responde **403** aos servidores do GitHub (proteção contra robôs), com o site no ar. O
   agendamento foi desligado antes de qualquer alarme falso e a checagem do site saiu; o site já é aberto num
   Chrome de verdade a cada deploy (`deploy.yml`). Não tentar "disfarçar" o pedido como navegador.
2. **Vigia de dentro — canal decidido em 03/12/2026: e-mail pelo Resend.** Function `saude-sistema` + função SQL
   `saude_sistema_verificar()` (só leitura) + cron `saude-sistema-cron-job` (minutos 3,18,33,48). Limites: cron com
   falha, > 30 s ou preso > 2 min nos últimos 15 min; fila do `pg_net` > 100; banco > 300 MB (era 88 MB). Destino no
   secret `ALERTA_EMAILS` (fora do código, repositório público). Avisos ficam em `logs_integracao`
   (`portal='saude_sistema'`). O item do relatório diário ficou de fora. Estado do deploy: ver `PROXIMA_SESSAO.md`.
   Texto original de 02/12, mantido como histórico: **NÃO FEITO, falta decidir o canal.** Medido antes de definir limites: em 7
   dias, **0** falhas e **0** execuções > 30 s de cron fora da pane de 02/12 — então "qualquer falha ou > 30 s
   em 15 min" não dispara à toa. Bloqueio: **não há modelo de WhatsApp aprovado para alerta genérico**
   (conferido em `whatsapp_templates`), e texto livre só chega se houve conversa nas últimas 24 h — o alerta
   falharia calado exatamente quando importa. Opções: criar e aprovar na Meta um modelo UTILITY
   "alerta_sistema" (ação externa, autorização dela) ou mandar por e-mail (Resend). Desenho original abaixo:
   **Function `saude-sistema`, cron a cada 15 min:** lê
   - crons que falharam ou demoraram > 30 s nos últimos 15 min (`cron.job_run_details`);
   - tamanho do banco e das 5 maiores tabelas (alerta se crescer > 20% na semana ou passar de um teto);
   - fila do `pg_net` parada (`net.http_request_queue` > 100);
     e manda WhatsApp para o número de alertas internos (`social_configuracoes.whatsapp_number`) **só quando algo
     cruza o limite**, no máximo 1 aviso por problema a cada 2 h. Uma linha de "saúde" também entra no relatório
     diário (`daily-report`).
3. **Painel da Supabase:** conferir se o plano permite alerta de uso de disco/CPU por e-mail (não verificado).

Ressalvas do vigia no GitHub ([doc do GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows),
lida em 02/12/2026):

- agendamentos podem atrasar e alguns podem ser descartados em horário de carga (principalmente na virada da hora)
  → agendar fora do minuto 0 (ex.: `7,22,37,52 * * * *`); intervalo mínimo 5 min;
- o aviso de falha vai por e-mail para quem editou por último o horário no arquivo (conta
  `carroeciaveiculos-lgtm`) — se esse e-mail não é lido, o alerta não chega. Alternativa: o próprio workflow
  manda o aviso pelo WhatsApp (precisa de segredo no GitHub → autorização separada);
- o repositório é **público** (verificado 02/12/2026): o histórico das verificações também fica público;
  agendamento em repositório público é desligado após 60 dias sem atividade.
- **Decisão da Adriana:** canal do alerta (e-mail do GitHub ou WhatsApp) e se o repositório deve continuar público.

### Fase C — sobras fora do banco

1. `.gitignore`: acrescentar `.wrangler/` (arquivo do repo → commit).
2. Branches: apagar as locais já mescladas; as **remotas** já mescladas só com autorização (é como um push).
3. Worktree `agents/token-architecture-analysis-and-fixes`: ver se tem algo não mesclado; se não, remover.
4. `migrations-rascunho/`: ler os 2 arquivos e decidir (arquivar em doc ou apagar).
5. Pasta `ERP Financeiro…`: decisão da Adriana (não é deste projeto?).
6. Descobrir quem ainda pede as fotos antigas do Supabase Storage (FJK7E17) e trocar para o R2.

### Fase D — rotina

Checklist mensal em `PROXIMA_SESSAO.md`: tamanho do banco e das 5 maiores tabelas, crons com falha, branches
mescladas, sobras do item C. Achados novos entram neste documento com data.

## 4. Argumentos contra o plano original (revisão de 02/12/2026)

- Prazos de log (90/180/30 dias) eram palpite, sem fonte; ganho pequeno (~17 MB); apagar tira histórico das
  telas e esbarra na LGPD nos dois sentidos → adiado (ver Fase A).
- Simulador da Clara em 2 min: ganho some depois da limpeza do histórico → cancelado.
- Vigia no GitHub: atrasos/descartes, e-mail que talvez ninguém leia, repositório público → mantido com ressalvas.
- Gráfico "Disk IO % consumed": a doc da Supabase diz que 100% = limite de disco esgotado
  ([Compute and Disk](https://supabase.com/docs/guides/platform/compute-and-disk)); mas o banco voltou às 13:40
  com a mesma carga, o que combina mal com limite esgotado (inferido). Se o gráfico não mostrar 100%, abrir
  chamado no suporte da Supabase com os horários (12:45–13:36 BRT, 02/12).

## 5. Becos sem saída e cuidados

- `VACUUM` não roda dentro de transação; via MCP `execute_sql` funcionou (02/12/2026, papel `postgres`, embora
  a tabela seja do `supabase_admin`).
- `VACUUM FULL` trava a tabela enquanto roda; em `net._http_response` levou < 1 s com 492 linhas. Em tabela
  grande, só em horário vazio.
- Não usar cron para matar conexões (`pg_terminate_backend`) — a Supabase avisa que pode derrubar backup.
