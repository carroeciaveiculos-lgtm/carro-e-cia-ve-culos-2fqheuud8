# Edge Functions – Política de `verify_jwt`

## Regra Principal

Toda Edge Function no Supabase DEVE ter sua entrada `[functions.<name>]` definida em `supabase/config.toml` com a propriedade `verify_jwt` explicitamente configurada.

### Classificação

| Categoria                             | `verify_jwt` | Descrição                                                                                                                                                     |
| ------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Webhook / Server-to-Server / Cron** | `false`      | Funções que recebem chamadas de plataformas externas (Meta, ML, Webmotors), de outras Edge Functions, ou de cron jobs. Não há JWT de usuário nessas chamadas. |
| **Frontend-only**                     | `true`       | Funções chamadas exclusivamente pelo browser com o JWT do usuário autenticado.                                                                                |

### Por que isso importa?

Quando `verify_jwt = true` (o padrão do Supabase) e uma função é chamada:

- **Por um webhook externo** (ex: Meta enviando eventos de WhatsApp): a requisição não contém um JWT válido → **HTTP 401 Unauthorized**.
- **Por outra Edge Function** usando `SUPABASE_SERVICE_ROLE_KEY`: a service role key NÃO é um JWT de usuário GoTrue → **HTTP 401 Unauthorized**.
- **Por um cron job do Supabase**: não há Authorization header → **HTTP 401 Unauthorized**.

Isso quebra sincronizações de estoque, automações de leads, disparos de WhatsApp, geração de relatórios e todo o fluxo automatizado.

### Quando criar uma nova função

1. A função será chamada **por webhook externo**, **por outra função server-side**, ou **por cron**?
   - **SIM** → `verify_jwt = false`
   - **NÃO** (apenas pelo browser autenticado) → `verify_jwt = true`

2. Mesmo com `verify_jwt = false`, se a função executa ações privilegiadas, valide internamente o `Authorization` header comparando com `SUPABASE_SERVICE_ROLE_KEY` ou use secrets específicos.

3. Adicione a entrada em `supabase/config.toml` **antes** de fazer o deploy.

4. Atualize a tabela de classificação abaixo com a nova função.

---

## Classificação Atual (Julho 2026)

### `verify_jwt = false` (Webhook / Server-to-Server / Cron)

| Função                          | Tipo                    | Motivo                                                                     |
| ------------------------------- | ----------------------- | -------------------------------------------------------------------------- |
| `receive-leads`                 | Webhook                 | Recebe leads de portais externos (Webmotors, OLx, etc.)                    |
| `enviar-candidatura`            | Public                  | Recebe candidaturas do formulário "Trabalhe Conosco" (sem login)           |
| `sitemap`                       | Public                  | Gera sitemap.xml para crawlers                                             |
| `og-vehicle`                    | Public                  | Gera imagens Open Graph para bots de redes sociais                         |
| `ads-agent`                     | Server-to-Server        | Agente de anúncios chamado internamente                                    |
| `meta-capi-postback`            | Webhook                 | Postback de conversões Meta CAPI                                           |
| `admin-plataformas-api`         | Server-to-Server        | API interna do admin chamada pelo frontend autenticado via service role    |
| `notify-new-vehicle`            | Server-to-Server        | Notificação automática ao adicionar veículo                                |
| `sync-estoque`                  | Cron / Server-to-Server | Sincronização de estoque agendada                                          |
| `ml-webhook` | Webhook | Webhook do Mercado Livre. Desde 07/12/2026 não exige `x-signature` (o ML não manda; recusava tudo). Valida `application_id`/`user_id` e busca o recurso no ML com o nosso token; trata `vis_leads` e `questions` |
| `whatsapp-webhook`              | Webhook                 | Webhook do WhatsApp/Meta                                                   |
| `webhook-portais`               | Webhook                 | Webhook genérico de portais                                                |
| `google-ads-leads`              | Webhook                 | Lead Form do Google Ads; valida `google_key` (secret `GOOGLE_ADS_LEAD_WEBHOOK_KEY`) |
| `webhook-autentique`            | Webhook                 | Webhook do Autentique (assinaturas)                                        |
| `ml-auth`                       | Server-to-Server        | Autenticação OAuth com Mercado Livre                                       |
| `olx-auth`                      | Webhook (OAuth)         | OAuth OLX (08/12/2026): GET = retorno do login (confere `state`); POST = painel, valida sessão `admin_master`/`gerente` dentro da função |
| `olx-chat-webhook`              | Webhook externo (OLX)   | Chat da OLX → lead com nome/e-mail/telefone (ativo desde 12/12/2026). `verify_jwt=false`; valida o segredo `?k=` (`OLX_CHAT_WEBHOOK_SECRET`) dentro da função e responde 503 sem ele. Desde 17/12 aceita também a chamada interna `{acao:'whatsapp_recusado'}` com a service role (comparação em tempo constante) e pode responder pelo chat da OLX (`OLX_CHAT_RESPOSTA_CLARA=ativa`; sem ele, ensaio) |
| `olx-sync`                      | Painel / interna        | Estoque na OLX (09/12/2026). Ações: `ensaio`, `saldo`, `situacao`, `status` (só leitura) e `publicar`, `remover` (mudam a OLX; exigem `confirmar:true` + IDs) e `retirada_automatica` (só chamada interna, cron a cada 10 min). Valida `x-internal-secret` OU sessão `admin_master`/`gerente` dentro da função |
| `ml-sync`                       | Server-to-Server / Cron | Sincronização de anúncios com ML                                           |
| `on-lead-created`               | Server-to-Server        | Trigger disparada ao criar lead (database webhook)                         |
| `daily-report-cron`             | Cron                    | Relatório diário automatizado                                              |
| `resumo-leads-cron`             | Cron                    | Resumo de leads das 8h ao Pedro (template `resumo_diario_leads`); valida `x-internal-secret` |
| `ads-monitoramento-sync`        | Cron                    | Coleta diária (18/12/2026), só leitura na Meta, dos números dos anúncios para Anúncios > Monitoramento; valida `x-internal-secret` |
| `ads-saldo`                    | Cron + browser          | Saldo da conta da Meta (23/12/2026), só leitura: cartão em Anúncios > Monitoramento (funcionário ativo, `isFuncionarioAtivoOuInterno`) e aviso diário de saldo baixo (sino + WhatsApp) pelo cron com `x-internal-secret` |
| `ads-resumo-diario`            | Cron                    | Resumo diário dos anúncios (24/12/2026), só leitura: WhatsApp às 8h para a Dryka e o Fernando com saldo, Meta, Google, por veículo e "O que fazer hoje". Só `x-internal-secret` (cron ou ensaio com `dry_run`) |
| `ml-conferir-anuncios`         | Cron                    | Conferência diária dos anúncios do Mercado Livre (24/12/2026), só leitura lá: grava situação e motivo em `ml_listings` e corrige `publicado_mercadolivre`. Com `republicar: true` no corpo, republica o que acabou de vencer (travas em `republicar.ts`); o cron diário manda esse campo desde 25/12/2026. Sem ele, nunca republica. Só `x-internal-secret` (`dry_run` para ensaio) |
| `r2-limpeza`                    | Cron                    | Limpeza de fotos do R2 de veículos vendidos/devolvidos/excluídos (ensaio por padrão; real só com `executar` + secret `R2_LIMPEZA_ATIVA`) e inventário; valida `x-internal-secret` |
| `aviso-lead-novo`               | Server-to-Server        | Chamada pela regra do banco ao criar lead; avisa o Pedro (template `aviso_novo_lead`); valida `x-internal-secret` |
| `aviso-par-compra-venda`        | Server-to-Server        | Chamada pela regra do banco em `compra_venda_fichas`; avisa a equipe do par forte no sino e no WhatsApp (template `aviso_par_compra_venda`, só depois de APPROVED); valida `x-internal-secret` |
| `aviso-agendamento-manual`      | Browser autenticado     | Painel, ao registrar agendamento pelo Kanban; avisa a equipe (template `aviso_agendamento_equipe` + sino); confere funcionário ativo (`true`) |
| `push-avisos` | Server-to-Server + Painel | Push de lead novo (13/12/2026) no celular (Tela de Início, iOS 16.4+) e no computador. Regra do banco com `x-internal-secret` `{lead_id, dry_run?}`; painel logado `{acao:'chave'|'teste'}` com sessão validada por `auth.getUser()`. Sem `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` responde 503 e não envia |
| `saude-sistema`                 | Cron                    | Vigia de dentro (03/12/2026): chama `saude_sistema_verificar()` a cada 15 min e manda e-mail pelo Resend para `ALERTA_EMAILS` só quando há problema (1 aviso por problema a cada 2 h; `{ensaio:true}` não envia); valida `x-internal-secret` |
| `enviar-eventos-anuncio`        | Trigger do banco        | Funil (21/12/2026): envia à Meta e ao Google os eventos pendentes de `eventos_anuncio`; chaves em `eventos_anuncio_config`, todas desligadas; valida `x-internal-secret` |
| `relatorio-semanal-funil`       | Cron                    | Funil (21/12/2026): e-mail com os totais da semana anterior para `RELATORIO_EMAILS` (ou `ALERTA_EMAILS`); `{ensaio:true}` não envia; valida `x-internal-secret` |
| `backup-aviso`                  | Server-to-server        | Backup diário (17/12/2026): chamada só pelo robô `.github/workflows/backup-diario.yml`; registra em `backups_execucoes` e manda o e-mail pelo Resend para `BACKUP_EMAIL_DESTINO` (anexo criptografado até 17 MB, senão link R2 de 24 h; ensaio não envia); valida a chave de serviço ou `x-internal-secret` |
| `vigia-leads-clara`             | Cron                    | Vigia de leads sem a Clara (13/12/2026; canal trocado em 14/12): chama `leads_sem_clara_verificar()` a cada 30 min e avisa o WhatsApp da equipe de vendas pelo modelo `alerta_leads_sem_clara` (só total, resumo por tipo e códigos curtos; sem nome/telefone; mesmo lead só repete após 2 h). Se a Meta recusar, cai no e-mail `ALERTA_EMAILS`. Só envia com o segredo `VIGIA_LEADS_CLARA=ativo`; sem ele ou com `{ensaio:true}` não envia nem grava; valida `x-internal-secret` |
| `portais-email-leads` | Cron | Leads dos portais por e-mail (07/12/2026): lê por IMAP, só leitura, as caixas de `PORTAIS_IMAP_CAIXAS` e cria leads via `_shared/lead-portal.ts`; valida `x-internal-secret` |
| `napista-leads-sync` | Cron | Leads do NaPista pela API (07/12/2026): só os criados nas últimas 6 h; valida `x-internal-secret` |
| `score-leads-cron` | Cron | Recalcula a nota dos leads 1x/dia (queda por tempo, 08/12/2026); pula `skalo_import`; valida `x-internal-secret` |
| `resumir-lead` | Browser autenticado (`verify_jwt = true`) | Botão "Resumo com IA" do Conversador (08/12/2026): grava `leads.ai_summary`; só texto da conversa vai ao Gemini |
| `re-engagement-cron`            | Cron                    | Re-engagement de leads agendado                                            |
| `public-inventory-feed`         | Public                  | Feed público de estoque para classificados                                 |
| `send-whatsapp`                 | Server-to-Server        | Envio de WhatsApp pelo CRM; exige usuário do painel, service_role ou x-internal-secret (29/11/2026) |
| `ai-sdr`                        | Server-to-Server        | SDR de IA processando leads                                                |
| `clara-sugerir-abertura`        | Browser autenticado + interno | "Iniciar com IA": só gera o texto da 1ª mensagem (não envia). `verify_jwt=false` e valida sozinha: usuário em `usuarios` ou x-internal-secret (09/12/2026) |
| `crm-inventory-feed`            | Server-to-Server        | Feed de estoque para o CRM                                                 |
| `nina-estoque`                  | Server-to-Server        | Ponte de estoque com o CRM Nina (01/12/2026): `ler` e `gravar` (carro novo só como rascunho; `gravar` aceita `url_fipe`/`historico_fipe` em `info_personalizadas`); bloco 6 (01/12/2026): `url_foto` (PUT assinado no R2, pasta `media`), `consultar_placa` (cache primeiro; sem `API_BRASIL_TOKEN` = 503, nunca simulação), `mapear`, `ler_mapeamento`, `opcoes_mapeamento`, `confirmar_mapeamento` (mesmo código do painel, em `_shared/`) e `publicar` (`disponivel` + `exibir_no_site=true` + fila do ML; só com mapeamento confirmado por pessoa nas duas plataformas). Detalhe em `docs/pedido-nina-estoque-bloco6.md`; valida `x-nina-estoque-secret` contra o secret próprio `NINA_ESTOQUE_SECRET` |
| `lead-automation`               | Server-to-Server / Cron | Automação de leads (Brevo, follow-up)                                      |
| `sync-plataforma`               | Server-to-Server / Cron | Sincronização genérica de plataforma                                       |
| `send-lead-email`               | Server-to-Server        | Envio de email de lead                                                     |
| `consultar-cpf` | Browser autenticado (`verify_jwt = true`) | Consulta de CPF via API Brasil. Desde 22/12/2026 confere `isFuncionarioAtivoOuInterno`: só o `verify_jwt` aceitava a chave pública do site |
| `enviar-para-assinatura`        | Server-to-Server        | Envio de contrato para assinatura                                          |
| `gerar-pdf-contrato`            | Server-to-Server        | Geração de PDF de contrato                                                 |
| `gerar-pdf-proposta`            | Server-to-Server        | Geração de PDF de proposta                                                 |
| `gerar-conteudo`                | Server-to-Server        | Geração de conteúdo via IA                                                 |
| `gerar-imagem`                  | Server-to-Server        | Geração de imagem via IA                                                   |
| `gerar-conteudo-social`         | Server-to-Server        | Geração de conteúdo para redes sociais                                     |
| `publicar-social`               | Server-to-Server        | Publicação em redes sociais                                                |
| `social-actions`                | Server-to-Server        | Ações de redes sociais                                                     |
| `social-mensagens`              | Browser autenticado     | Responde conversas da Central de Mensagens (Instagram/Messenger); confere o usuário dentro |
| `auditar-fotos-ia`              | Browser autenticado     | Verifica fotos com marca de IA (Galaxy AI) por veículo; confere o usuário dentro |
| `esteira-proximo-post`          | Cron + painel           | Esteira de postagens: cria 1 item por vez (carrossel IG+FB) em Aprovações; `verify_jwt=false`, confere x-internal-secret ou usuário logado dentro |
| `content-workflow-notification` | Server-to-Server        | Notificação de workflow de conteúdo                                        |
| `ai-assistant`                  | Server-to-Server        | Assistente de IA                                                           |
| `ai-agents`                     | Server-to-Server        | Agentes de IA                                                              |
| `og-vehicle`                    | Public                  | Geração de imagem OG                                                       |
| `wm-auth`                       | Server-to-Server        | Autenticação Webmotors                                                     |
| `wm-webhook-leads`              | Webhook                 | Webhook de leads Webmotors                                                 |
| `wm-webhook-estoque`            | Webhook                 | Webhook de estoque Webmotors                                               |
| `wm-process-lead`               | Server-to-Server        | Processamento de lead Webmotors                                            |
| `wm-catalogue`                  | Server-to-Server        | Catálogo Webmotors (era órfã até 06/08/2026)                               |
| `linkedin-oauth-callback`       | Webhook                 | Redirect OAuth do LinkedIn direto no navegador (21/08/2026)                |
| `wm-sync-catalogo`              | Server-to-Server        | Carga em lote de marcas/modelos do catálogo Webmotors                      |
| `wm-sync-test`                  | —                       | **Inerte**: `export default` em vez de `Deno.serve`; aponta para outra API |
| `wm-sync-validator-test`        | —                       | **Inerte**: `export ... handler`; valida strings fixas, não chama a WM     |
| `sync-google-drive`             | Server-to-Server        | Sincronização Google Drive                                                 |
| `sync-drive-videos`             | Server-to-Server        | Sincronização de vídeos do Drive                                           |
| `avaliar-qualidade-anuncios`    | Cron / Server-to-Server | Avaliação de qualidade de anúncios                                         |
| `fipe-atualizar-estoque`        | Cron (diário 07h)       | FIPE do estoque (09/10/2026): valida `x-internal-secret` no código         |
| `clara-retomada-cron`           | Cron (a cada 10 min)    | Retomada da Clara (11/11/2026): valida `x-internal-secret` no código       |
| `create-whatsapp-template`      | Browser autenticado (`true`) | Envia modelo novo à Meta. Aceita login de admin_master/setor Marketing ou, desde 15/12/2026, chamada interna com `x-internal-secret` (Authorization com a chave anon passa o gateway) |
| `simulador-clara-cron`          | Cron (a cada 1 min)     | Clara manda o modelo `simulacao_site_adriana` (enquanto não aprovado, `simulacao_site_clara`) a quem simulou e, desde 15/12/2026, `site_contato_adriana` a quem preencheu os outros formulários do site (só com o modelo APROVADO), se não escreveu em 5 min; valida `x-internal-secret` |
| `follow-up-2h-cron`            | Cron (de hora em hora)  | Retorno rápido 2h/4h/6h + template (24/11/2026): valida `x-internal-secret` |
| `fipe-auditoria-modelo-versao`  | Cron (dia 15)           | Auditoria mensal de nomes compostos de modelo; valida `x-internal-secret`  |

### `verify_jwt = true` (Frontend-only)

| Função                    | Motivo                                                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get-r2-presigned-url`    | Gera URLs assinadas do R2; requer JWT do usuário autenticado                                                                                             |
| `criar-usuario-admin`     | Cadastro de colaborador; só o painel chama. Confere `admin_master` por dentro; grava também `usuarios_dados_pessoais` (declarada em 11/11/2026, já valia `true` por omissão) |
| `migrar-storage-r2`       | Migração de storage; operação privilegiada com JWT do admin                                                                                              |
| `linkedin-oauth-start`    | Gera link de autorização OAuth; botão "Conectar LinkedIn" no painel (21/08/2026)                                                                         |
| `populate-cache-test`     | Função de teste com JWT verification                                                                                                                     |
| `wm-sync`                 | Publica anúncio no portal; chamada só pelo admin via `src/services/wm-sync.ts`                                                                           |
| `wm-mapear-veiculo`       | Tela de mapeamento do admin                                                                                                                              |
| `wm-confirmar-mapeamento` | Tela de pendências do admin                                                                                                                              |
| `napista-mapear-veiculo`  | Mapeamento de catálogo NaPista, chamada pelo admin (diálogo de mapeamento e cadastro do veículo); baixa sozinha os modelos da marca quando o catálogo local está vazio (01/10/2026) |
| `montar-post-veiculo` | Monta o carrossel de um veículo na fila de redes sociais (`social_posts`); só cria Rascunho por padrão; chamada pelo painel/automação autenticados (03/10/2026) |
| `narrar-veiculo` | Narração dos vídeos de veículo. Etapa 1 (10/11/2026): só modo de ensaio, devolve áudio mudo com a duração estimada e NÃO chama a ElevenLabs; modo real = 501 até a Etapa 2. Chamada pelo painel autenticado. Ver `docs/video-narrado-padrao.md` |
| `napista-confirmar-mapeamento` | Confirma modelo/versão NaPista escolhidos no diálogo de mapeamento do admin (declarada em 01/10/2026) |
| `consultar-placa`         | Consulta de placa via API Brasil, botão do cadastro do veículo. Corrigido em 01/12/2026: este doc a listava como Server-to-Server, mas o `config.toml` sempre disse `true` e o único chamador é o painel logado |
| `wm-catalog-fetch`        | Consulta de catálogo a partir do admin                                                                                                                   |
| `gerar-vaga-ia`           | Gera título/descrição de vaga via IA, tela `/admin/vagas`                                                                                                |
| `gerar-imagem-vaga`       | Gera imagem padrão de vaga via IA, tela `/admin/vagas`                                                                                                   |
| `gerar-criativo-anuncio`  | Trata a foto (IA) do gerador de criativos de anúncio, aba "Marketing IA" do cadastro de veículo (28/09/2026) — só a foto, preço/km/texto nunca vêm da IA |
| `ad-copy-generator`       | Gera textos de anúncio (Meta/Google/Orgânico) para veículo do estoque, aba "Criador de Anúncios" de `/admin/anuncios` (05/11/2026); lê o veículo no banco e valida limites e preço no código; só browser autenticado |
| `backup-agora`            | Botão "Fazer backup agora" de Configurações → Backup (17/12/2026); confere admin/gerente, registra em `backups_execucoes` e dispara o workflow `backup-diario.yml` com `GITHUB_BACKUP_TOKEN` |

> **Trava de equipe (22/12/2026).** `consultar-cpf`, `consultar-placa`, `consultar-cnpj` e `resumir-lead` conferem
> `isFuncionarioAtivoOuInterno`: `verify_jwt = true` sozinho aceita a chave pública do site.

> **Duas portas, um miolo (01/12/2026).** `get-r2-presigned-url`, `consultar-placa`,
> `wm-mapear-veiculo`, `wm-confirmar-mapeamento`, `napista-mapear-veiculo` e
> `napista-confirmar-mapeamento` continuam `true` e só o painel as chama. O código de
> verdade delas mora em `_shared/` (`r2-url-envio.ts`, `consulta-placa.ts`,
> `wm-mapeamento.ts`, `napista-mapeamento.ts`) e é o mesmo que a `nina-estoque`
> (`false`, segredo próprio) usa. Mudou a regra num lugar, mudou para as duas. Onde as
> portas diferem, é por opção explícita (`permitirSimulacao` na placa,
> `checarNapista` na confirmação Webmotors). `_shared/catalogos-portais.ts` é **cópia**
> de `src/services/catalogos-portais.ts` (o painel usa a de `src/`): as duas precisam
> andar juntas.

> `wm-sync` estava classificada aqui como Server-to-Server / Cron e declarada
> `false` no `config.toml`, enquanto produção rodava `true`. O único chamador é
> `supabase.functions.invoke('wm-sync')` em `src/services/wm-sync.ts` — browser
> autenticado. Corrigido em 06/08/2026: um deploy pelo CLI teria aberto a
> publicação no portal para qualquer chamada sem sessão.

---

## Checklist para Novas Plataformas de Sync

Ao integrar uma nova plataforma (lead sync, inventory sync, etc.):

1. **Criar a Edge Function** em `supabase/functions/<nome>/index.ts`
2. **Adicionar entrada no `config.toml`**:
   ```toml
   [functions.<nome>]
   verify_jwt = false
   ```
3. **Adicionar entrada no `deno.json`** local se necessário (imports NPM)
4. **Atualizar a tabela de classificação** acima
5. **Testar** com curl sem JWT e com service role key:

   ```bash
   # Sem JWT (simulando webhook)
   curl -X POST https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/<nome> \
     -H "Content-Type: application/json" \
     -d '{"test": true}'
   # Deve retornar 200, não 401

   # Com service role key (simulando chamada server-to-server)
   curl -X POST https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/<nome> \
     -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
     -H "Content-Type: application/json" \
     -d '{"test": true}'
   # Deve retornar 200, não 401
   ```

6. **Deploy** via `supabase functions deploy <nome>` ou GitHub sync
7. **Verificar** no painel do Supabase que a função está ativa

---

## Troubleshooting 401

Se uma função retornar HTTP 401:

1. Verifique se `[functions.<nome>]` existe em `supabase/config.toml`
2. Verifique se `verify_jwt = false` está configurado
3. Faça o deploy: `supabase functions deploy <nome>`
4. Reinicie o edge runtime se necessário
5. Verifique se a URL está correta (sem barras extras)
6. Confirme que o header `Authorization` não está sendo enviado com um token inválido (algumas funções com `verify_jwt = false` ainda podem validar internamente)
