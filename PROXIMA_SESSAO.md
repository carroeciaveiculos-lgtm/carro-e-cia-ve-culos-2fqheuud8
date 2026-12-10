# Próxima sessão — Carro e Cia Veículos

Atualizado em: 10/12/2026
Substitui: 09/12/2026
Referência do `main` em 10/12: `e17e212` (PR #123) + commit desta Central de Ajuda. Conferir contra `git log --oneline -1` antes de confiar.

## ATUALIZAÇÃO 10/12 (tarde) — abertura da Clara LIGADA e regra do nome (PR #123)

- **`CLARA_ABERTURA_PORTAL=ativa` criado pela Adriana em 10/12 (~17:00)** pelo painel do Supabase (a ferramenta de segredos do MCP
  estava pausada pelo Supabase). **Verificado:** a listagem em lote respondeu `modo: real`. Vale só para lead NOVO (a abertura roda
  uma vez, na criação) e só com telefone. Para desligar: trocar o valor por `ensaio`.
- **Envios reais feitos hoje (autorizados por ela, 17:08 e 17:22):** 5 leads antigos de portal (Felipe/NaPista, Samuel/OLX,
  Gilberto/Mercado Livre, lead "Lead napista", Super Gaitas/Mercado Livre). **Verificado no histórico:** todos `entregue` ou `lido`,
  nenhum com erro. **Ainda NÃO visto:** a abertura saindo sozinha para um lead que acabou de chegar — conferir no próximo lead de portal.
- **Regra do nome (PR #123, no ar):** só o PRIMEIRO nome; sem nome de verdade (vazio, "Lead…", e-mail, "tudo bem", "Super",
  cliente, teste…) a saudação vira "Olá, seja bem-vindo!". Lista de falsos nomes em `_shared/abertura-portal.ts`. 19 casos testados.
- **Regra dela (memória `todo-lead-vale-atender`):** todo lead vale ser atendido, inclusive empresa; nunca filtrar por perfil.
- **Duplicados da OLX: FECHADO em 10/12.** Os 2 leads com "!" foram apagados (com a mensagem da equipe que tinham, por escolha dela).
  **Verificado:** no reprocessamento das 17:01 os avisos se anexaram aos leads certos (`reaproveitado`), sem duplicar. O "Fred!" é
  cliente real: nome corrigido para "Fred" (sem telefone, atendido pelo app da OLX).
- **Retomar conversa:** ela viu o botão depois de `Ctrl + Shift + R` (tela antiga). **Verificado por ela em 10/12.**
- **E-mail à OLX:** enviado por ela em 10/12; aguardar a resposta (chat completo pelo painel depende dela).
- **Central de Ajuda (10/12, banco + migration `20261210175116`):** artigo novo "A Clara abre a conversa sozinha com o lead de
  portal" e passo 7 do artigo dos leads de portal corrigido. Escritos pelo código e por envios reais; **não testados logado**.
- **Ainda aberto:** 4 templates das atendentes; atribuição de leads (fase 1, plano em `docs/atribuicao-de-leads.md`, nada
  construído; decidir os 260 leads sem dono); auditoria de `allow_anon_update_leads` e `allow_anon_select_usuarios`; testar
  logada os 5 artigos novos; apagar branches antigas já mescladas. As linhas de "ENSAIO", "PENDENTE — 2 leads duplicados" e
  "Atualizar o 1º artigo" da seção abaixo estão VENCIDAS (fechadas acima).

## SESSÃO 10/12/2026 — leitor de e-mail dos portais, leads da OLX e chat da OLX (PRs #117–#121)

- **No ar e verificado (deploys verdes):** #117 categoria Marketing padrão nos templates; #118 leitor de e-mail com contador por
  portal, filtro de e-mail que não é lead, janela de 48 h e leitura da OLX; #119 leitura em lote (cabeçalhos de 50 em 50 e uma
  consulta ao banco por 100 e-mails, antes 1 por e-mail); #120 aviso de chat da OLX vira lead sem telefone; #121 nome do aviso sem
  o "!" do fim da frase.
- **2ª caixa de e-mail (OLX) configurada pela Adriana** em `PORTAIS_IMAP_CAIXAS` + `PORTAIS_IMAP_SENHA_2`. **Verificado no banco:**
  OLX entrou (3 leads novos, 3 reaproveitados, avisos de chat, "Parabéns, o seu anúncio está ativo!" ignorado de propósito).
  O lead do Luiz Fernando é TESTE; os outros são clientes reais.
- **Aviso de chat da OLX (decisão dela, 10/12):** vira lead SEM contato (observação "responder pelo app da OLX"), reaproveita lead
  ativo do mesmo cliente por nome + início do veículo, Clara não tenta abrir conversa sem telefone. A resposta continua só no
  app/site da OLX. Chat completo pelo painel depende da OLX (escopos `chat`/`autoservice`, perguntas 2 e 3 de
  `docs/olx-auditoria-documentacao.md`); **a Adriana disse que enviará o e-mail a `suporteintegrador@olxbr.com`** (rascunho na conversa).
- **PENDENTE — 2 leads duplicados** criados antes da correção do "!" (nomes terminados em "!", sem mensagens nem dono): apagar só
  com o "sim" da Adriana (exclusão de dados). A correção do nome (#121) **não foi confirmada com aviso de chat real**: conferir
  no próximo aviso se o lead sai sem "!" e se anexa ao lead existente.
- **Abertura da Clara (`abertura_portal`):** continua em ENSAIO. Ensaio em lote de 10/12 (3 dias, 20 leads): 5 seriam enviados
  (1 OLX, 2 NaPista, 2 Mercado Livre), 3 OLX sem telefone pulados, 1 IA desligada, 1 telefone da equipe, 9 já com conversa;
  template aprovado. **Envio real só liga com `CLARA_ABERTURA_PORTAL=ativa` (global, vale para todo lead de portal novo);
  `ensaio:true` só força o ensaio, não existe "real só para um lead".** Decisão da Adriana pendente (ligar o segredo ou criar
  trava de teste só para o número dela). Teste no número dela chega como cliente.
- **Atribuição de leads:** plano em `docs/atribuicao-de-leads.md` (decisões dela: admin/gerente veem tudo e atribuem a qualquer
  um; operador só vê o que foi atribuído a ele, sem lead sem dono; lead de portal nasce sem dono, sem rodízio). **Nada construído.**
  Achados de segurança a auditar: `allow_anon_update_leads` (true) e `allow_anon_select_usuarios`; `allow_auth_all_leads` (true).
- **Central de Ajuda (10/12, banco):** 4 artigos novos (leads dos portais por e-mail, aviso de chat da OLX, Retomar conversa,
  balão verde do card). **Escritos lendo o código; não testados logado.** Atualizar o 1º artigo quando a abertura da Clara for ligada.
- **Ainda aberto:** 4 templates `atendimento_*`/`simulacao_site_adriana` (Chrome travou; ela pode criar pelo formulário corrigido) e
  decisão sobre `atendimento_fred_adriana` (UTILITY, PENDING); enviar `retomar_conversa` ao Lucas pelo botão; mais melhorias do
  leitor (silenciar alerta por portal, API da OLX, esconder templates internos, renomear "Clara" nos rótulos internos).
- **Becos sem saída novos:** `net._http_response` do ensaio chega com atraso (minutos) — não repetir a consulta em loop; o
  agendador do leitor roda nos minutos :01,:06,:11…; deploy de `_shared/` refaz TODAS as funções (~3 a 4 min);
  teste que só confere `!!nome` não pega valor sujo, comparar o valor exato.

## SESSÃO 09/12/2026 — Kanban, Conversador e ficha no estilo do Skalo (PRs #92, #93 e #94)

- **No ar (deploys verdes, `/`, `/estoque`, `/admin/login`, `/admin/crm` = 200; JS publicado traz "Gerenciar Tags"):**
  #92 Fase 1 de layout (tema claro/escuro sol/lua, Kanban, Lista em tabela, Conversador, ficha do lead); #93 card do
  Kanban sem corte + tags de leads (migration `20261209140038_tags_de_leads.sql`, aplicada no banco e conferida com RLS).
- **Branch `feat/crm-ativar-itens-skalo` (commit+push em 09/12; PR NÃO aberto):** selo "Nova mensagem" no card e na Lista,
  tags na Lista e no Conversador, "Ver templates" (só leitura), "Selecionar" em lote (etapa/responsável/tag; Fechado e
  Perdido de propósito fora, pois Fechado dispara compra na Meta). Testado SÓ por lógica e renderização com dados fictícios,
  lint e build; **nada testado logado nem com dados reais**.
- **Ainda "Em breve":** telefone secundário e Instagram (colunas novas), Importar, Iniciar nova conversa, "Iniciar com IA",
  Excluir conversa. Plano e estado de cada item: `docs/plano-kanban-conversador-skalo.md`.
- **FEITO 09/12:** PR #94 mesclado (`5261a2a`, deploy verde, JS publicado traz "Nova mensagem"/"Mover para etapa"); 5 artigos
  da Central de Ajuda (migration `20261209142336`, aplicada e lida no banco; a Adriana autorizou artigos "automaticamente").
- **Falta:** teste logado da Adriana (principalmente "Selecionar", que grava de verdade); corrigir anotação antiga "push de qualquer branch publica" (hoje o deploy só roda na `main`).
- **Becos sem saída:** `origin/main` local fica velha se não der `git fetch` antes de criar branch (aconteceu em 09/12);
  `ScrollArea` do shadcn estica/corta card (usar `overflow-y-auto`); `git reset --hard` é barrado pelo sistema, usar `merge --ff-only`.


## SESSÃO 08/12/2026 — capa da home, login, senha, Resumo com IA e preparação da OLX (PRs #81–#87)

- **No ar e verificado (08/12, site `www.carroeciamotors.com.br` 200 em `/`, `/estoque`, `/admin/login`):**
  #81 senha só com os símbolos que a Auth aceita; #82 nota/temperatura do lead como no Skalo + `resumir-lead` ("Resumo com IA")
  + texto do anúncio passado à Clara; #83 capa de consignação na home (imagem nova, nome novo = cache imutável de 1 ano) e
  "25 anos" nos textos da loja; #84 link "Esqueci minha senha / Recuperar acesso" visível no login + artigo da Central de Ajuda;
  #85 erros de senha da tela "Nova Senha" em português (`friendly-error.ts`); #86 `docs/olx-integracao.md`; #87 preparação da OLX.
- **OLX — estado:** só PREPARAÇÃO. Tabelas `olx_credenciais` (token, só service role), `olx_anuncios`, `olx_catalogo` (migration
  `20261209000439`), função `olx-auth` (retorno do OAuth + painel, só `admin_master`/`gerente`, confere `state`) e bloco
  "Conectar OLX" em Admin → Portais → OLX. **Nada é enviado à OLX; `olx-sync` (envio dos veículos) NÃO existe.**
  Decisões da Adriana (08/12): telefone do anúncio `34997384177` (Clara), CEP `38022200`, aprovação dela só no início
  (1 carro de teste, depois o lote). Detalhes e fatos oficiais: `docs/olx-integracao.md` (seções 3, 8 e 11).
- **Quem faz o quê agora (OLX):** a Adriana ENVIOU o 1º e-mail de registro do aplicativo (escopo `autoupload`). **O 2º e-mail
  (pedir também `autoservice`, para leads por API, e perguntar validade do token; rascunho na seção 11) foi ENVIADO pela
  Adriana em 08/12 (informado por ela no chat; sem resposta da OLX até agora).** Destinatário: `suporteintegrador@olxbr.com`. Quando a OLX devolver `client_id` e chave, a Adriana
  cadastra `OLX_CLIENT_ID` e `OLX_CLIENT_SECRET` como segredos no Supabase (nunca no chat) e avisa; aí testar o botão.
- **Leads da OLX:** continuam por e-mail (`portais-email-leads`, a cada 5 min; ensaio de 08/12: 16 e-mails lidos, 0 de portal
  nas últimas 6 h). **Nenhum lead da OLX entrou até 08/12** — o modelo do e-mail da OLX nunca foi testado. API de leads
  (escopo `autoservice`, endereço por anunciante, homologação) fica para a etapa 2.
- **NÃO testado:** o bloco OLX na tela (precisa de login admin); e-mail real de redefinição de senha de ponta a ponta; toast de
  erro da "Nova Senha" na tela real; "Resumo com IA" e Clara com texto de anúncio logada; caminho completo do OAuth da OLX.
- **Becos sem saída novos:** `developers.olx.com.br` dá 403 para leitura automática (usar o Chrome); a ferramenta do Chrome
  esconde/trunca texto com `=`, `&`, `?` (trocar por outro símbolo antes de exibir) e o e-mail de suporte parecia "protegido"
  só por isso; `bun run format`/`oxfmt` pode trocar CRLF por LF — formatar só os arquivos tocados.
- **FECHADO em 08/12 (autorizado pela Adriana):** migration local renomeada para `20261208131424_cron_score_leads.sql`
  (versão real do banco); `PROXIMA_SESSAO.md` enxugado (o histórico até 02/12 foi copiado sem alteração para
  `docs/historico-proxima-sessao-ate-02-12-2026.md`); 3 artigos novos na Central de Ajuda (nota/temperatura do lead,
  Resumo com IA, Conectar a conta da OLX; caminho real `/admin/crm`, **escritos pelo código, sem teste logado**);
  "mais de 20 anos" → "mais de 25 anos" nos 2 posts do blog (4 trechos; migration `20261209005144`; rollback no
  comentário do arquivo). **Verificado no banco:** 0 "20 anos" e 4 "25 anos" nesses 2 posts.
- **ATUALIZAÇÃO 08/12 (noite):** PR #89 (limpeza, artigos, 25 anos nos 2 posts) e PR #90 (filtro "Ocultar perdidos",
  "Histórico do lead", erros em português no "Criar usuário"; `62f070a`) MESCLADOS e no ar (deploys verdes; `/`, `/estoque`,
  `/admin/login` = 200; `criar-usuario-admin` sem login = 401). **Não testado logado na tela:** filtro, histórico, avisos do
  "Criar usuário" e os 5 artigos novos da Central de Ajuda. Decisões da Adriana: filtro esconde só perdidos, desligado por
  padrão; os 4 templates `atendimento_*` são dela (ficam).
- **"20 anos" (08/12):** trocado nos 2 posts do blog e na vaga SDR (`20261209013606`, rollback no arquivo). **Ficaram de fora,
  aguardando a Adriana:** `usuarios.bio` dela (experiência pessoal), `brain_ia_settings` (experiência pessoal do Luiz), descrição
  da RAM 2500 (mudar dispara sincronização nos portais), `ai_prompts_config` (só com "autorizo" específico).
- **Rascunhos da Meta — NÃO descartados (08/12):** a Adriana autorizou descartar "20 rascunhos Skalo", mas a conta
  `4333456556917039` tem outros: campanha nova de 07/12 com 3 anúncios de carrossel WhatsApp (AD1/AD2/AD3, veículos do estoque,
  parecem trabalho recente) e a campanha antiga "Nova campanha de Leads" (05/10, 4 anúncios com erro de link). Nenhum tem "[SKALO]".
  Descartar sem confirmar poderia apagar trabalho recente. Aguardando confirmação.
- **Google Ads (08/12, verificado no banco):** 0 de 511 leads dos últimos 60 dias com `gclid` ou origem Google; função
  `google-ads-leads` e captura de `gclid` existem. Inferência: sem tráfego/campanha chegando. Falta conferir a conta do Google Ads
  e o segredo `GOOGLE_ADS_LEAD_WEBHOOK_KEY`. OLX: 0 leads, esperado (sem credenciais).
- **Outras pendências (sem data de fechamento):** Fase 2 (Clara
  escreve primeiro em leads ML/NaPista); prompt "Adriana" e desligar `clara-retomada-cron` de 2 h (só com "autorizo"
  específico). (Histórico `lead_eventos` na tela: feito no PR #90. Google Ads/OLX sem leads: diagnosticado acima.)
- **Hash de referência (conferir com `git log --oneline -1`):** `main` estava em `62f070a` (merge do PR #90, 08/12 noite) ao escrever esta nota; o commit desta atualização vem depois.

## SESSÃO 07/12/2026 (noite) — Skalo desligado hoje; portais e anúncios passando para o site

- **Skalo desativado em 07/12/2026 (decisão da Adriana).** Pedido de exportação das conversas antigas ENVIADO por ela
  (07/12). A conta do WhatsApp Business do 9948-4285 é da loja (confirmado por ela em 07/12): dá para ligar esse número
  ao site depois (não feito).
- **Anúncios da Meta (conta `515820120462587`, autorizado em 07/12) — CORRIGIDO em 07/12 (noite):** a versão anterior
  deste bloco dizia que só o PICAPE tinha sido trocado e que SUV, SEDAN, HATCH e Consignação ainda apontavam para o
  9948-4285. **Isso está superado.** Estado verificado no log de atividade da conta às 20:11 (07/12): os 4 conjuntos
  `[CLARA]` (Picape, SUV, Sedan/Hatch e Consignação) foram publicados e estão ACTIVE, com os anúncios copiados
  (13 anúncios, `active_errors: []`), e os 4 conjuntos `[SKALO]` antigos foram PAUSADOS. Orçamento igual ao dos
  originais (R$ 20,16/dia por conjunto de estoque; R$ 7/dia Consignação). **Não conferido:** o número de destino
  (`promoted_object.whatsapp_phone_number`) — a ferramenta não devolve esse campo; o número é inferido da resposta
  de criação. **Falta a Adriana testar:** abrir o anúncio pela pré-visualização do Gerenciador e tocar em
  "Enviar mensagem" para ver se cai no WhatsApp da Clara (+55 34 9738-4177).
- **Leads de portal:** tabela `portal_leads_recebidos` APLICADA (`20261207212029`, arquivo renomeado). Reengajamento
  automático deixa de fora os leads de portal (opção A, `FILTRO_SOURCE_SEM_REENGAJAMENTO` em `re-engagement-cron`).
  Segredos IMAP: a caixa é o Gmail onde NaPista/Webmotors mandam os leads (a mesma que a Nina lê); senha de app nova.
- **Próximos passos:** merge/deploy do PR → Adriana cadastra `PORTAIS_IMAP_CAIXAS` + `PORTAIS_IMAP_SENHA_1` → ensaio
  `{"dry_run":true}` das 2 functions → migration `20261207214157` (rotinas) → 1º lead real de cada portal conferido.
- **Bug do cadastro de usuário e de template (relatado por ela em 07/12, NO AR desde 08/12 01:04 UTC,
  PR #79, deploy verde; telas logadas AINDA SEM TESTE — ela testa no painel publicado):** (1) usuário novo era recusado 2 vezes (23:16 e 23:17 UTC) porque a senha não tinha
  minúscula + maiúscula + número + símbolo; a tela só mostrava "non-2xx" e escondia o motivo (o corpo do erro fica em
  `error.context`). Agora `CriarUsuarioModal.tsx` valida antes e mostra o motivo real, e `criar-usuario-admin` traduz a
  mensagem. (2) Template novo SALVAVA (4 `atendimento_*` ficaram `PENDING`), mas a lista do chat só mostra `APPROVED`;
  `ConversationPanel.tsx` ganhou a seção "Aguardando aprovação da Meta" e recarrega a lista depois de criar.
  Compila (lint 0 erros, build ok); **tela logada NÃO testada por mim**. Não confirmado por ela se os 4 templates são os dela.
- **NaPista — erro de telefone (`(telefone || '').replace is not a function`, 2 leads, a cada 5 min):** correção em
  `napista-leads-sync/index.ts` (função `telefoneComoTexto`) — só vale em produção depois do merge e do deploy;
  **VERIFICADO em 08/12 01:16 UTC:** depois do deploy as rodadas de 01:08 e 01:13 responderam 200 com `erros: 0` e
  entrou o 1º lead vindo da API (`napista:<id>`). Erro de telefone encerrado.
- **ALERTA Meta — 20 rascunhos pendentes no Gerenciador (lidos em 08/12 pela API, `object_state=draft`; NADA publicado
  nem descartado):** há edições "EDITING" antigas (2025, jul/2026 e de 07/12) que, se alguém clicar em "Conferir e
  publicar (20)", reativariam anúncios dos conjuntos `[SKALO]` antigos e aplicariam `promoted_object` com números
  antigos (`553499484285` e `15556713009`). Decidir com a Adriana: descartar os rascunhos (botão "Descartar rascunhos"
  ou um a um). Também: os anúncios dentro dos conjuntos `[CLARA]` ainda se chamam `[SKALO] AD - ...` (só nome), e 3
  conjuntos `[CLARA]` mostram "Edições não publicadas" (só `targeting`; origem: criação de 07/12).
- **Número de destino dos `[CLARA]` NÃO lido:** tentei API (adset, criativo) e pré-visualização; nenhum expõe
  `whatsapp_phone_number`. Só dá para confirmar com o teste real (Enviar mensagem na pré-visualização do Gerenciador).
- **Concluído em 08/12/2026:** PR #79 mesclado (`e015113`), deploy do site e das 2 functions verdes, `/`, `/estoque`,
  `/admin/login` = 200, código novo achado nos chunks publicados. `leads_backup_20261207` APAGADA a pedido dela
  (migration `20261208010450`; 157 linhas, sem dependências). 549 arquivos reformatados restaurados ao último commit
  (conferidos um a um: só quebra de linha/formatação).
- **Registrado na sessão (07/12), conferir antes de confiar:** rotinas dos leads de portal ativas (migration
  `20261207214157`), segredos IMAP cadastrados, 2 leads do NaPista entraram pelo e-mail.
- Beco sem saída: `bun run format` reformatou o REPOSITÓRIO INTEIRO (556 arquivos mudaram, a maioria só quebra de linha;
  em `.md` o `oxfmt` ainda emenda palavras e muda recuos). Para formatar: `bunx oxfmt <arquivos .ts/.tsx>`; nunca em `.md`.
- **`leads_backup_20261207`:** cópia dos leads antes da importação do Skalo; apagar só depois de 06/01/2027, se a
  Adriana quiser (motivo: é uma 2ª cópia de dados pessoais — LGPD, minimização). Não é obrigatório.

## SESSÃO 05–07/12/2026 — leads dos portais (Fase 1 do plano de paridade com a Skalo) — EM PUBLICAÇÃO (ver acima)

- **Por quê:** a Skalo Vendas será cancelada; a equipe continua no CRM do site até a Nina ficar pronta. Plano completo:
  `docs/plano-paridade-skalo.md` (Fases 0 a 4).
- **Código na branch `feat/leads-portais-fase1` (07/12, commit local, sem push):** `ml-webhook` reescrito,
  `portais-email-leads`, `napista-leads-sync`, `_shared/lead-portal.ts`, `_shared/portais-email.ts`, rótulos dos portais
  em `aviso-lead-novo` e no Kanban, `config.toml`. Build ok, lint ok; Deno não testado (não instalado).
- **Ordem segura (cada passo com autorização própria):** 1) migration da tabela — APLICADA em 07/12 como `20261207212029`;
  2) push + PR + merge (publica as functions); 3) Adriana cadastra `PORTAIS_IMAP_CAIXAS` e a senha; 4) ensaio
  `{"dry_run":true}` — conferir no NaPista se a página começa em 0 e se a lista vem do mais novo; 5) migration
  `20261207214157` (rotinas a cada 5 min); 6) gravar o lead do ML de 29/11 (`/vis/leads/10c7d472-…`).
- **Decidido (07/12):** avisos do Pedro continuam no `5534997150409` (aparelho da loja).
- **Aguardando a Adriana:** escolha A/C1/C2/C3 para as 21 perguntas sem resposta no ML; e-mail das caixas IMAP;
  pedido ao suporte da Skalo (número da caixa #467, prompt da IA, exportação dos leads); troca do WhatsApp de destino
  dos anúncios da Meta (pedido a mim em 07/12, conta `515820120462587`, pelo Chrome — confirmar antes de publicar).
- **Não cancelar a Skalo** antes de cada origem ter 1 lead real chegando no site (Fase 4).

## SESSÃO 03/12/2026 (tarde) — vigia de dentro por e-mail no ar, limpeza de branches

- **Vigia de dentro NO AR (PR #73, `c2fe8be`)** — canal escolhido pela Adriana em 03/12: **e-mail (Resend)**.
  Function `saude-sistema` publicada só ela pelo workflow; sem segredo = 401; ensaio com segredo = 200, 0 problemas.
  Função SQL `saude_sistema_verificar()` (migration `20261203135329`; só `service_role` executa; na pane de 02/12 teria
  avisado 7 rotinas) e cron `saude-sistema-cron-job` `3,18,33,48 * * * *` (migration `20261203141756`). **1ª rodada
  automática 14:18 UTC: succeeded, 200, 0 problemas.** Rollback: `select cron.unschedule('saude-sistema-cron-job');`.
  - **FALTA o destino: secret `ALERTA_EMAILS`** (e-mails separados por vírgula) — sem ele, o alerta NÃO sai: a function
    grava `logs_integracao` `portal='saude_sistema'`, `status='alerta_nao_enviado'` e responde 500. Fora do código porque o
    repositório é público. **NÃO testado:** e-mail chegando de verdade (só acontece com problema real; depois do secret,
    dá para forçar um teste combinado com ela).
- **Branches apagadas (autorizo 03/12):** 25 locais e 30 no GitHub, todas já mescladas no `main`. Ficaram `main` e a
  local `agents/token-architecture-analysis-and-fixes`.
- **Vigia do GitHub: o repositório NUNCA teve execução agendada** (API `event=schedule` = 0; verificado 14:20 UTC). Os
  3 workflows `active`, Actions liberado, cron válido. Causa não identificada — hipótese (inferida): atraso do agendador
  do GitHub para agendamento novo. Conferir de novo; se seguir em 0 amanhã, investigar (ex.: e-mail do autor do commit
  `lgacomerciodeveiculos@…` ligado à conta?).

## SESSÃO 03/12/2026 (manhã) — PR #70 no ar, artigo do Remapear

- **PR #70 MESCLADO em 03/12 ~11:50 UTC (`27d5001`)** depois do teste da Adriana (localhost:8090). Lint 0 erros e build
  ok antes do merge; "Deploy producao" success (incluindo o passo anti tela branca); `/`, `/estoque`, `/admin/login` = 200;
  código novo achado no JS publicado (`Portais-Bh8iHG5u.js` tem o bloco novo do NaPista). **Fecha** o "NÃO mesclar antes
  do teste" abaixo.
- **Artigo da Central de Ajuda** "Resolver erro de mapeamento ao publicar" atualizado (migration `20261203115810`,
  conferida no banco): passo 8 com o "Remapear" do NaPista em Portais + nota de que a Revisão mostra só erro atual.
- **Vigia do GitHub NÃO roda sozinho (verificado 11:56 UTC):** só 2 execuções manuais (09:37 falha antes do #71, 09:52
  sucesso); agendamento `7,22,37,52 * * * *` ativo desde 09:52 UTC e nenhuma execução automática. Hipótese (inferida):
  atraso do agendador do GitHub após religar; o push do merge pode reativar. Conferir `gh run list --workflow vigia-saude.yml`.
- **Ainda em aberto com a Adriana:** ~~canal do vigia de dentro~~ (e-mail, feito à tarde — ver bloco acima);
  gráfico de disco; repositório público; pasta `ERP Financeiro Carro e Cia Motors/`; os 17 carros com `created_at` do cache.

---

## Histórico anterior (arquivado em 08/12/2026)

As sessões de 02/12/2026 (noite) e anteriores foram movidas, sem alteração, para
`docs/historico-proxima-sessao-ate-02-12-2026.md`. Consulte lá só se precisar de um detalhe antigo;
não leia inteiro (use o índice `## SESSÃO ...` e offset/limit).
