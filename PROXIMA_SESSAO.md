# Próxima sessão — Carro e Cia Veículos

Atualizado em: 12/12/2026
Substitui: 11/12/2026
Referência do `main` ao fechar a sessão de 12/12: `d5b0d18` (merge do PR #133; o PR de memória desta sessão vem depois). Conferir contra `git log --oneline -1` antes de confiar.

## 26/12/2026 — preço e quilometragem só quando o cliente pedir (pedido da Dryka em 26/12)
- Vale também para quem chega por anúncio de um carro específico (antes ela informava os dois na primeira resposta). Código em `ai-sdr/preco-km.ts`: sem pedido, a consulta ao estoque volta sem preço, FIPE e km, inclusive no texto da descrição; o card do catálogo, que mostra o preço, fica travado.
- PR #272 no ar com o "Autorizo, publicar tudo" da Dryka em 26/12 (16:33Z). Migrations APLICADAS e conferidas: `20261226163417` (prompt) e `20261226163419` (artigo).
- Testado: `preco-km_test.ts`. NÃO testado: a IA real conversando.

## 25/12/2026 — consultor com telefone, "algo mais?" e nova tentativa quando a IA falha (itens 3, 4 e 5 da Dryka em 25/12 22h12)
- Texto fixo do consultor (`ai-sdr/negociacao.ts`): desconto e negociação final só com o consultor, telefones do rodapé do site (só ligação) ou aguardar o retorno, e "Posso te ajudar com algo mais?".
- Causa real das falhas de 25/12: Gemini 503 (alta demanda) e reserva do Groq em 404, porque `llama-3.3-70b-versatile` foi desligado em 16/08/2026. Ordem nova em `_shared/ia-reserva.ts`: `gemini-3.6-flash`, `gemini-3.5-flash-lite`, Groq `openai/gpt-oss-120b`.
- Falha fica em `logs_integracao` (portal `clara_resposta`, com a causa). O `clara-retomada-cron` tenta de novo a cada 10 min, até 3 vezes (`falhas.ts`). O sistema não corrige defeito de código sozinho: nesse caso a equipe recebe o alerta do vigia.
- 26/12: os dois pontos que ainda usavam modelo desligado foram corrigidos: `gerar-conteudo` (reserva Groq, agora `openai/gpt-oss-120b`) e o comando SUGERIR em `_shared/whatsapp-conteudo.ts` (agora `gemini-3.6-flash`; sem resposta da IA, usa a lista fixa).
- Artigos: migration `20261226012525` APLICADA. Conferido em 25/12 22h26: a Clara respondeu um cliente real, com entrega confirmada. NÃO visto ainda: a IA reserva respondendo e a nova tentativa num caso real. Limite: se a IA falha depois de mandar as fotos, não há nova tentativa.

## 25/12/2026 — a Clara continua a conversa: laudo, troca e carro que a loja não tem (PR #263, no ar com o "autorizo" da Dryka em 25/12 22h12)
- Regras dela em 25/12: laudo cautelar, responde que sim; carro na troca, colhe os dados e agenda a avaliação; carro que não temos, pede detalhes e valor e cadastra em Compra e Venda ("Quem quer comprar"). Desconto, forma de pagar, valor do carro da troca e fechamento seguem só com o consultor.
- Código: `ai-sdr/negociacao.ts` (travas) e `ai-sdr/procura.ts` (`registrar_procura`). A autorização de 90 dias só grava se o código achar na conversa a pergunta e o sim do cliente.
- Migrations APLICADAS e conferidas: `20261226011436` (prompt) e `20261226011457` (artigos). O Compass 2022 foi marcado com laudo: os 21 disponíveis estão marcados.
- Testado: `procura_test.ts`, SQL em Postgres local com dados fictícios, lint. NÃO testado: a IA real conversando.

## 25/12/2026 — Roberto Junior recebe os avisos da equipe (pedido da Dryka em 25/12, 22h08)
- `WHATSAPP_VENDEDORES_AVISO` em `ai-sdr` e `aviso-agendamento-manual` agora tem o aparelho da equipe e o celular do Roberto Junior: atendimento humano, agendamento novo (Clara e painel) e cancelamento (este só em texto livre, janela de 24 h).
- Migration do artigo: `20261226011027_artigo_ajuda_avisos_roberto_junior` (aplicada). NÃO testado: aviso real chegando ao celular dele.

## 24/12/2026 — retirada automática da OLX (PR 249, no ar com o "Publicar e ligar" da Dryka em 24/12 13:59Z)
- `olx-sync` ação `retirada_automatica` + cron a cada 10 min; regras e travas em `docs/olx-integracao.md`.
- Migrations APLICADAS em 24/12: `20261224140241` (cron) e `20261224140243` (artigo).
- Testado com banco e OLX simulados. NÃO testado: retirada automática de um carro real.

## 23/12/2026 — nova Política de Privacidade e aceite de cookies (PR #234, publicado com o "Pode publicar e finalizar isso" da Dryka em 24/12 11:05Z)
- Página nova, curta a pedido da Dryka (24/12: "seja direto", sem citar cada item), no mesmo endereço `/politica-de-privacidade` (o app da Meta usa a URL). Âncoras `#exclusao` e `#google-ads`. Dados da empresa conforme o cartão CNPJ da TRANSLUGA.
- GTM, Analytics, Google Ads, Clarity e pixels da Meta só carregam com o aceite (`src/lib/consentimento.ts`, `cecCarregarRastreadores` no `index.html`). Rastreador novo entra só dentro dessa função. A chave antiga `clarity-consent` não vale mais: todos veem o aviso de novo.
- Efeito esperado: Google e Meta passam a contar só as visitas de quem aceita. Queda nesses números depois de publicar não é defeito.
- `privacidade@carroeciamotors.com.br` criado pela Dryka (avisou em 23/12, 23h36). Ela decidiu publicar sem esperar os advogados; os pontos para eles seguem no plano (Claude Doc).
- Testado em navegador, com a rede externa bloqueada: sem escolha e com recusa, nenhum pedido a rastreador; com aceite, os três scripts são pedidos; mudar para recusar apaga os cookies. NÃO testado: marcadores reais do GTM no ar.

## 24/12/2026 — horário de fim de ano na Clara (publicado com o sim da Dryka em 24/12 11:28Z)
- Loja fechada em 25/12 e 1º/1; em 24 e 31/12 fecha às 12h. Datas em `DIAS_ESPECIAIS` (`supabase/functions/ai-sdr/horario.ts`): outro feriado se acrescenta lá. Só vale para a Clara; o agendamento manual da equipe não é bloqueado.
- Testado: 27 datas e horas no bun. NÃO testado: a IA real.

## 23/12/2026 — cancelar visita, videochamada e selo "Confirmou" (PR #233, publicado com o "perfeito autorizo" da Dryka em 23/12 16:04Z)
- Clara: `cancelar_agendamento`, `confirmar_presenca` e `agendar_visita` com tipo `videochamada` (`ai-sdr/agenda.ts`). Horário da loja agora é recusado no código. `ai_prompts_config` não foi tocado; as regras novas entram pelo código.
- "SIM" ao lembrete grava `agendamentos_visita.confirmado_em` por gatilho no banco, mesmo com a Clara pausada. Outras palavras: a Clara registra.
- Videochamada não recebe a mensagem de falta. Lembrete só depois que a Meta aprovar `lembrete_videochamada` ({{1}} nome, {{2}} hora), enviado em 23/12 e em análise.
- Migrations APLICADAS e conferidas em 23/12, antes do merge: `20261223160616_artigo_ajuda_videochamada_confirmou` e `20261223161000_agendamento_confirmado_em`.
- Testado: ferramentas da Clara no bun com banco falso, SQL em Postgres 16 local, telas com backend falso, lint, build. NÃO testado: a IA real decidindo cancelar.

## 24/12/2026 — textos e SEO das páginas públicas (PR 239; "Pode publicar" da Dryka em 24/12)
- Frases dela e a alternativa de cada uma em `src/lib/frases-marca.ts`; trocar a palavra em `ESCOLHA` muda o site todo, inclusive a capa.
- Títulos, descrições e lista de endereços que existem em `src/lib/seo-paginas.ts`. Página pública nova em `App.tsx` precisa entrar ali, senão o worker responde 404.
- `wrangler.jsonc` com `not_found_handling: none`: quem entrega as páginas é o worker. Depois de publicar, conferir início, `/estoque`, `/admin/login` e um endereço inexistente (404).
- Rodapé que aparece no site é o de `src/components/PublicLayout.tsx`; `src/components/Footer.tsx` não é usado por nenhuma página.
- Etapa 3 (PR 241, no ar desde 24/12): páginas repetidas viram 301 para `/consignacao` e `/vender-meu-carro`; a lista é `REDIRECIONAMENTOS` em `src/lib/seo-paginas.ts`, usada pelo worker e pelo `App.tsx`. Conferir anúncios ativos antes de acrescentar endereço. As `/lp/*` ficam. Medir 90 dias depois de publicar.
- Decisão dela em 24/12: ficam as frases dela. Provas das frases não informadas.
- Depoimentos: só avaliações nota 5 do Google, lidas de `site_depoimentos` por `src/components/DepoimentosGoogle.tsx`. Publicado em 24/12 com o sim dela; migration `20261224032555` aplicada.

## 22/12/2026 — a Clara não fala de negociação (PR #231, publicado com o sim da Dryka em 22/12 22:37Z)
- Regra incondicional dela: cliente falou em fechar, forma de pagar ou desconto, a IA não responde nada disso; chama o consultor e pede que aguarde. Trava em código: `ai-sdr/negociacao.ts` (texto fixo, sem IA) + corte de frase da IA que toque no assunto.
- Achados do caso: o aviso à equipe saía só para a Adriana (texto livre), sino e e-mail; agora vai também ao aparelho de vendas com o modelo `aviso_atendimento_humano` (aprovado). "Laudo aprovado" veio do texto de propaganda do anúncio; o campo `veiculos.laudo_cautelar` está `false` em todos os 22 disponíveis.
- Migrations APLICADAS e conferidas: `20261222223746` (prompt) e `20261222223748` (artigo). Prompt anterior: `ai_prompts_historico` id `65dd8faa-32a5-4693-b332-fb8665d92b0a`. Falta ver o primeiro caso real.
- Mudança de fluxo: a Clara deixa de colher dados de financiamento e de troca.
- 23/12: conferido em casos reais (4 clientes passados ao consultor). Falso alarme corrigido com o sim da Dryka em 24/12 02:36Z: "chave reserva", "pneu reserva" e parecidos não chamam mais o consultor; "reservam?" passou a chamar.

## 22/12/2026 — aviso à equipe de par forte em Compra e Venda (PR #230, ligado com o sim da Dryka em 22/12 22:37Z)
- `aviso-par-compra-venda`: sino do painel + WhatsApp do aparelho da equipe de vendas, uma vez por par (`compra_venda_avisos`), sem nome de cliente. A tela e o aviso usam o mesmo arquivo de regras (`regras.ts` da função).
- Função publicada, ensaio 200 e 401 sem segredo; migration `20261222223920_aviso_par_compra_venda` APLICADA e conferida.
- Modelo `aviso_par_compra_venda` (UTILITY, id 1488712036054847) enviado à Meta em 22/12, PENDING; até aprovar, só o sino. O robô diário `sync-whatsapp-templates` atualiza o status e o envio liga sozinho.
- Testado: função no bun com banco e Meta falsos, SQL em Postgres 16 local, lint, build. NÃO testado: envio real.

## 22/12/2026 — trava na consulta de CPF e currículos privados (autorizado por ela em 22/12 21:18Z)
- `consultar-cpf` só responde a funcionário ativo ou chamada interna (`_shared/funcionario-auth.ts`). A mesma trava foi posta em `consultar-placa`, `consultar-cnpj` e `resumir-lead` (sim dela em 22/12 22:14Z).
- Currículos saem do R2 público (`candidaturas/`) para o bucket privado `curriculos` do Supabase; `candidaturas.curriculo_url` guarda o caminho; o painel gera link de 5 minutos.
- Ordem: migration `20261222212147`, cópia dos 12 arquivos, merge, só então apagar a cópia pública e limpar o cache.
## 22/12/2026 — Kanban Compra e Venda (PR #227, publicado com o sim da Dryka em 22/12 21:18Z)
- Tela `/admin/compra-venda`: colunas "Quem quer comprar" e "Quem quer vender", botão "Criar lead", busca de pares por regra (`src/lib/compra-venda.ts`, sem IA). O carro do vendedor fica com ele e NÃO entra em `veiculos` (lá dispara avisos e portais).
- Migrations APLICADAS e conferidas em 22/12: `20261222211926_compra_e_venda_kanban` e `20261222211941_artigo_ajuda_compra_e_venda`.
- Regras da Dryka: comissão de 10% a 15%; autorização do cliente registrada, vale 90 dias (o banco carimba). Vendedor não vê o nome do cliente do colega, só o do colega.
- Testado: SQL em Postgres 16 local, telas ligadas a esse banco com dados fictícios (gerente, vendedor, celular), lint, build. NÃO testado: login real.
- Depois, só com novo sim: aviso à equipe, Clara perguntar, termo de intermediação. Política de Privacidade: em outra thread.

## 22/12/2026 — conciliação e cadastro manual de lead
- NO AR (autorizado por ela): card "Conciliar Vendas" no início (PR #218), só administrador na tela e no banco (PR #220), "Ligou na loja" e texto em "Outro motivo" (PR #221). Primeira venda conciliada por ela conferida no banco; as demais ela vai fazendo.
- **Meta recusava todos os eventos (erro 400): causa achada em 22/12.** O WhatsApp da loja (`1530053735172401`) NÃO tem conjunto de dados na Meta (GET `/{conta}/dataset` devolveu vazio) e o código mandava `page_id`, que é do Messenger, para o `carroecia_mensagens`. **Não vincular página no Gerenciador de Eventos.** Correção em `_shared/meta-messaging-capi.ts`: usa o conjunto do próprio WhatsApp, `whatsapp_business_account_id` + `ctwa_clid`, sem telefone. Sem conjunto criado, não envia nada.
- Aviso de lead qualificado DESLIGADO em 22/12 17:20Z (sim dela). Com o sim dela (17:29Z): PR #225 no ar e conjunto criado na Meta para o WhatsApp da loja (`3412061018986548`, conferido por GET). **Falta**: ver a Meta aceitar o primeiro aviso real (`eventos_anuncio`, `status = 'aceito'`); depois, com outro sim, religar o lead qualificado.
- Cadastro manual completo (`NovoLeadDialog.tsx`, `services/lead-manual.ts`), publicado com o "SIM" dela em 22/12 15:34Z (PR #222). `LeadFormModal` agora é só edição.
- Regras: nome, telefone, canal e intenção obrigatórios; CPF só na ficha; sem iCarros; Clara ligada por padrão e NENHUMA mensagem sai ao salvar; telefone de lead ativo não cadastra de novo. Agendamento, Vendas e Perdido gravam em "novo" e abrem o formulário da etapa: nunca inserir lead como `fechado` (o gatilho avisa compra à Meta sem carro nem valor).
- Lista única de canais em `src/lib/lead-canal.ts`; canal novo também vai em `dashboard-metricas`, `aviso-lead-novo` e `canal_do_lead`.
- Migration `20261222153522_novo_lead_completo_canais_e_artigo` (canais no Funil + artigo) APLICADA e conferida.
- Testado: SQL em Postgres 16 local, telas com backend falso (administrador, gerente, vendedor; computador e celular), lint, build. NÃO testado: login real.

## 21/12/2026 — origem, eventos e relatório do funil (Etapas 3 a 5, PR #217; ela autorizou publicar e ligar a Meta em 21/12 22:15Z)
- Ela disse "Sim para começar" (21/12 22:01Z): construir, sem publicar. "Pode seguir" (22:10Z) para a regra de lead qualificado: intenção + carro + (pagamento OU orçamento OU visita marcada).
- **ORDEM OBRIGATÓRIA: aplicar as migrations ANTES do merge.** `receive-leads`, `lead-automation`, `google-ads-leads` e o formulário do site passam a gravar `anuncio_id`/`campanha_id`; sem as colunas, lead novo se perde.
- Migration única `20261221230100_funil_origem_eventos_relatorio` (origem, eventos, `relatorio_funil`, artigo), a aplicar antes do merge. O e-mail semanal foi LIGADO em 25/12 (21h) com o sim da Dryka: cron `relatorio-semanal-funil-cron-job` (`20261226000500`), segunda 8h, destino no secret `RELATORIO_EMAILS`. Primeiro envio em 28/12; conferir. Ensaio: `relatorio-semanal-funil` com `{"ensaio":true}`.
- O cron está na pasta de migrations: não rodar `supabase db push`, que o aplicaria junto.
- Eventos: `enviar-eventos-anuncio` só envia com a chave ligada. A Meta liga por decisão dela (21/12); o Google continua desligado e ainda exige uma ação de conversão do tipo `UPLOAD_CLICKS` (não existe na conta) e o escopo `datamanager`; o formato segue a documentação e nunca foi testado contra o Google.
- `meta-capi-postback` deixou de mandar a compra pelo pixel sem dados do cliente. A pausa de anúncio de carro vendido ficou como estava; pela leitura do código ela pode estar falhando no login (não verificado). Consertar passaria a pausar anúncios sozinho: decisão dela.
- Achado (21/12): 11 conversas de 14 a 19/12 gravadas como `whatsapp_organico` começam com a frase pronta do anúncio de Pesquisa do Google. Daqui para a frente a frase identifica a campanha (`anuncio_mensagens`); corrigir as 11 antigas depende do sim dela.
- Limites do relatório: investimento do Google e coleta diária da Meta vêm da coleta do Monitoramento (PR #212 no ar; cron diário sendo ligado em 21/12); visitas realizadas dão 0 enquanto a equipe não marcar "realizado"; qualificados contam desde a publicação.
- Testado: SQL em Postgres 16 local (perfis gestão, vendedor, bloqueado, visitante), functions executadas no bun com banco e plataformas falsos, telas com backend falso, lint, build. NÃO testado: login real, Deno, Meta e Google reais.

## 21/12/2026 — registro de vendas e conciliação (Etapas 1 e 2 do funil, PR #215, autorizado por ela em 21/12)
- Ela autorizou publicar tudo (21/12). Migrations aplicadas e conferidas no banco às 21:27Z; merge do PR em seguida. Etapas 3 a 5: ver a seção abaixo.
- Migrations: `20261221212657_vendas_registro_e_conciliacao` (tabela `vendas`, colunas `leads.intencao`/`cidade`/`faixa_orcamento`, funções `registrar_venda` e `conciliar_venda`) e `20261221212720_artigos_ajuda_registro_e_conciliacao_de_vendas`.
- Regras: `conciliar_venda` (só gestão) nunca avisa a Meta (marca `app.venda_retroativa` lida por `notify_lead_fechado_capi`); `registrar_venda` avisa como antes, menos se o carro foi vendido há mais de 7 dias. Tirar o carro de "vendido" cancela a venda por gatilho. Valor: gestão vê tudo, vendedor só o que registrou.
- `faixa_preco` continua sendo o "Valor de Entrada" da ficha (o simulador lê); orçamento é `faixa_orcamento`. `payment_method` estava vazio em todos os leads (21/12): a ficha agora grava `forma_pagamento`, o mesmo campo da Clara.
- A Clara ganhou 3 campos na ferramenta `atualizar_estagio_lead`; `ai_prompts_config` não foi tocado.
- Carro marcado vendido por outro caminho (WhatsApp, Nina, cadastro) fica como pendente em "Conciliar vendas".
- Testado: SQL em Postgres 16 local, telas com backend falso, regras com bun, lint, build. NÃO testado: login real, Deno, Clara real.

## 21/12/2026 — reagendar visita (branch `claude/project-thread-rbzg8j`, PR #214, autorizado por ela em 21/12)
- Verificado em produção: o lembrete saía ~2h45 antes da visita (não às 7h); o texto `lembrete_agendamento` não pergunta se o cliente vem.
- Feito: botão Reagendar (tela Agendamentos e ficha do lead) via função do banco `reagendar_agendamento` (antigo vira cancelado, novo ligado por `reagendado_de`); a Clara usa a mesma troca em `agendar_visita`; no-show não repete mensagem depois de "Reabrir".
- Modelo `confirmacao_visita_dia` (pede SIM/REMARCAR): o robô passa a usá-lo sozinho quando `whatsapp_templates` marcar APPROVED. Acompanhar a aprovação da Meta.
- Decisão dela (21/12): o lembrete FICA no horário atual (~2h45 antes), só ganha a pergunta de presença. A versão das 7h ficou no commit `6f9c359`, não usada.
- Migrations APLICADAS: `20261221200616_reagendar_agendamento`, `20261221200618_artigo_ajuda_reagendar`.
- Testado: SQL em Postgres 16 local, telas com backend falso. NÃO testado: login real, WhatsApp real, Deno.

## 18/12/2026 — áudio, ligar e ver foto no chat de Conversas (branch `claude/project-thread-kjq55l`, PR aguardando o sim da Dryka)
- Pedido dela (itens 1 a 7 autorizados): gravar áudio no chat (vai como MENSAGEM DE VOZ OGG/OPUS; Chrome grava WebM e `src/lib/audio-ogg.ts` troca a caixa para OGG sem recodificar), botão Ligar (`tel:`), ver foto na tela sem baixar (`VisualizadorFotos.tsx`, link assinado SEM download), voz da IA como mensagem de voz (`ai-sdr/voz-clara.ts`: pede `opus_48000_32` à ElevenLabs, confere OggS/OpusHead, senão cai para MP3; sobe na Meta `/media`, sem cópia pública no R2), preferência do cliente áudio/texto (`leads.preferencia_resposta`, ferramenta `definir_preferencia_resposta`), áudio do cliente guardado no bucket privado (`conversation_history.audio_caminho`; o texto da mensagem continua a transcrição).
- Investigação 17/12: o áudio sem resposta da IA era de lead com IA pausada (atendente humano na conversa): comportamento esperado. Achado: em 16/12 um cliente disse que o áudio da IA "não aparece" (era MP3).
- Áudio da equipe conta como "assumir a conversa" (pausa a IA), igual texto.
- Testado: lint, build, Chromium com microfone falso e backend falso (gravar -> OGG/OPUS mono válido no ffprobe, visualizador, ouvir, ligar), Deno com Meta/ElevenLabs falsos (send-whatsapp e voz), migrations num Postgres 16 local. NÃO testado: WhatsApp real, Firefox/Safari, ElevenLabs real devolvendo OGG.
- 18/12 com o "sim" dela: migrations aplicadas e conferidas em produção (`20261218175823_audio_chat_conversas`, `20261218175942_artigo_ajuda_audio_ligar_fotos`) e PR #206 mesclado. Falta: primeiro uso real (gravar áudio, áudio de cliente guardado, voz OGG da IA).

## 18/12/2026 — fotos HEIC (iPhone) no cadastro do estoque (branch `claude/project-thread-itwgub`, PR #199 MESCLADO em 18/12)
- Causa verificada: o Compass (placa no pedido dela) tinha 20 fotos `.HEIC` vindas do Sync Drive; `sync-google-drive` copia o arquivo como está e Chrome/Edge/Android não mostram HEIC (só Safari 17+). Era o único veículo com HEIC.
- Correção: o painel converte HEIC → JPG no navegador (`src/lib/fotos-heic.ts`, mesmo conversor do chat). Roda sozinho ao abrir o cadastro e depois do Sync Drive; troca o endereço na mesma posição; HEIC original fica no R2. Botões "Fotos" e "Upload em Lote" aceitam HEIC e convertem antes de subir. `sync-google-drive` passa a reconhecer `IMG_x.jpg` como a mesma foto de `IMG_x.HEIC` (não baixa de novo). `config.toml` ganhou `sync-google-drive` com `verify_jwt = false` (igual a produção).
- Testado: lint + build; conversão no Chromium com backend falso (HEIC 4032x3024 → JPG, endereço trocado); dedup com bun. NÃO testado com login real. As 20 fotos do Compass só convertem quando alguém abrir o cadastro dele depois do deploy.
- 18/12 tarde: as 20 fotos do Compass seguiam HEIC no banco. Causa: a CSP do site (`public/_headers`, connect-src) não liberava `imagens.carroeciamotors.com.br`, então o fetch do HEIC era bloqueado em produção (teste de 18/12 não usava a CSP). Correção num PR novo, aguarda o sim. O que aparece certo no estoque é a imagem via `/cdn-cgi/image` (Cloudflare converte HEIC na entrega).
- Feito com o sim dela: merge do PR #199 (deploys verdes); migration do artigo APLICADA em 18/12 (versão real `20261218100451`, arquivo renomeado).

## 16/12/2026 — funções do menu como no Skalo (branch `claude/project-thread-er4dcz`, aguarda o sim da Dryka)
- Levantamento: 24 itens do menu levam a telas reais; 54/54 funções chamadas pelo painel publicadas. Faltavam: Iniciar nova conversa, Importar, follow-up sem aviso, Autonomia (5 "Não implementado"), Parar/Liberar IA, rodízio, resgate 12 h, canais 16x33, busca na conversa.
- Feito (autorizado "toda a lista única e a sua sugestão"): (3) follow-up com hora + aviso no sino e push (`avisar_followups_vencidos`, cron `followups-aviso-cron-job` 5 min; `push-avisos` aceita `followup_id`); (5a) chave geral `clara_controle` checada em ai-sdr, clara-retomada-cron, re-engagement-cron, simulador-clara-cron (falha de leitura = Clara segue ativa); (1) Iniciar nova conversa (`lead_ativo_por_telefone`, sem mensagem). Achado: `leads.tipo` é obrigatório e o "Novo Lead" do Kanban nunca mandava → sempre falhava (0 leads `manual`); corrigido com `tipo: 'compra'`.
- Testes: SQL das 3 migrations em produção dentro de transação abortada (nada ficou); navegador com backend falso (gerente e operador). Sem teste com login real.
- Migrations APLICADAS em 17/12 (versões reais): 20261217145621 (follow-up aviso), 20261217145723 (lead_ativo_por_telefone), 20261217151717 (chave geral clara_controle), 20261217151852 (artigos). Arquivos já renomeados.
- 17/12: (2) Importar planilha construído (pedido dela: "modelo viável compatível com o exportar planilha"). Modelo único em `src/lib/planilha-leads.ts` (exportação de Relatórios → Leads agora usa as mesmas colunas, `;` + UTF-8). Botão só admin/gerente; confere antes de gravar; não duplica número que já existe (com/sem 9, com/sem 55). Lead importado: `source = 'importacao_planilha'`, `ai_enabled = false`. Migration APLICADA `20261217193743_leads_importados_planilha` (gatilhos de aviso de lead novo, push e CAPI pulam importado; vigia não conta importado como lead novo, só "cliente sem resposta") + artigo APLICADO `20261217193804`. score/daily-report/resumo-leads/re-engagement pulam importado. PR #190 mesclado em 17/12 (deploys verdes).

## 15/12/2026 — painel adaptado para celular (branch `claude/project-thread-6kc4om`, PR aguardando o "sim" da Adriana)
- Pedido dela: "o CRM funcionar como app em celulares", todas as telas, iPhone e Android, todos os colaboradores usam.
- Feito: no celular (< 768 px) a barra lateral vira gaveta (botão ☰ e "Menu"), barra de atalhos embaixo (Início, Leads, Conversas, Agenda, filtrados por `rotaLiberada`), altura `100dvh` + `env(safe-area-inset-*)` (o `viewport-fit=cover` é posto só no painel pelo `usePainelPWA`). Conversador e Leads: lista → conversa em tela cheia → botão "Dados" abre o `LeadManagementPanel` numa gaveta. Kanban rola uma coluna por vez. Agendamentos e Estoque em cartões. Cadastro de veículo em tela cheia. CSS em `main.css` só com `body:has(.painel-admin)` e só no celular (abas roláveis, `ScrollArea` sem `display:table`).
- Testado: navegador simulado (iPhone 13, Pixel 7 e computador 1366 px) com login e dados FICTÍCIOS (backend falso, nada tocou produção); lint + build ok. NÃO testado em aparelho real nem com dados reais.
- Artigo da Central de Ajuda APLICADO em 15/12 com o sim dela (versão real `20261215182002`, arquivo renomeado). PR #153 mesclado e deploy verde.
- Limite: arrastar cartão do Kanban não funciona no toque; no celular a etapa muda pela gaveta "Dados".

## 13/12/2026 — avisos de lead novo por push no celular e no computador (branch `claude/project-thread-dlitt2`, DESLIGADO)
- Código pronto: `public/admin-sw.js` (push + clique), botão Ativar/Teste/Desligar no sino, função `push-avisos`, migrations `20261214145341` (tabela) → `20261214145356` (artigo) → `20261215183514` (gatilho, APLICADO em 15/12/2026 — aviso automático LIGADO). Passo a passo e fontes em `docs/avisos-push.md`.
- Aviso só com origem + horário + link `/admin/leads`. Chave VAPID pública vem da função, sem `VITE_*` novo.
- Falta, com autorizo da Adriana: merge, migrations, criar segredos VAPID, ensaio, teste no iPhone dela. NÃO testado no Deno nem em aparelho real (criptografia testada em Node; service worker testado com simulação).

## 13/12/2026 — lead duplicado sem telefone (PR desta branch, AGUARDA MERGE da Adriana)
- Verificado no banco (só leitura, 90 dias): 699 de 704 leads com telefone. Os 5 sem telefone são ML (2, perguntas) e OLX (3, e-mail de aviso). Causa: o mesmo cliente chega por 2 avisos do mesmo portal (pergunta x pessoa interessada no ML; chat x e-mail na OLX), um com telefone e outro sem, e virava 2 leads. Pares provados: 0fc26f81↔9053cd17, f883e999↔bd0d6cd6, 9c6ff0e2↔5e645dfe (NÃO juntados; dados de produção, pedir autorizo + backup).
- Correção (`_shared/lead-dedup.ts` + `_shared/lead-portal.ts`): trava 3 "gêmeo recente" (ML 2 h, OLX 48 h; nome real tem de bater, ou o anúncio quando um lado não tem nome); lead existente passa a ganhar telefone/e-mail/nome que faltam e a Clara abre a conversa quando o telefone chega; texto da pergunta não se perde ao juntar. `ml-webhook` vis_leads usa `telefoneDoMl`. 19 casos com bun ok; NÃO testado no Deno nem com lead real. Mexe em `_shared/` → o merge republica TODAS as functions.
- Pendente: 31 e-mails da OLX descartados "sem telefone nem e-mail" (10–12/12), conteúdo não guardado: conferir na caixa/painel da OLX. Acesso ao Supabase pela nuvem está na conta errada (GuiaLowCarb); leitura só pelo Remote Control no PC.

## 13/12/2026 — Vigia de leads sem a Clara (PR deste dia, NÃO ligado)
- Regra da Adriana (13/12): a Clara é a SDR 24 h; NENHUM lead pode ficar sem atendimento dela. Ela autorizou ("autorizo 4") a varredura a cada 30 min com aviso.
- Construído: função SQL só-leitura `leads_sem_clara_verificar()` (migration `20261214153310`), Edge Function `vigia-leads-clara` (e-mail pelo Resend para `ALERTA_EMAILS`, só código curto + origem + horários, sem nome/telefone; mesmo lead repete após 2 h) e cron `vigia-leads-clara-cron-job` `10,40 * * * *` (migration `20261213124600`).
- 4 categorias: sem_contato, contato_nao_chegou, sem_telefone_sem_nota, cliente_sem_resposta (janela 7 dias, espera 30 min, fora Skalo e fechado/perdido).
- Testado: SQL num Postgres 16 local com 12 casos fictícios (todos certos; anon barrado); montagem do e-mail com bun (10 checagens). NÃO testado no Deno nem no banco real.
- 14/12/2026 (com "autorizo" dela): PR #145 mesclado (deploys verdes); função SQL aplicada (versão real 20261214153310, arquivo renomeado); anon/authenticated sem permissão. Ensaio A e B (function publicada, `{"ensaio":true}`): 200, 14 leads (6 contato não chegou, 6 cliente sem resposta, 2 sem telefone sem nota), 0 linhas gravadas. ATENÇÃO: `ALERTA_EMAILS` tem 0 destinos configurados (o vigia de saúde `saude-sistema` usa o mesmo segredo: provavelmente nunca enviou e-mail; conferir `logs_integracao` portal `saude_sistema` status `alerta_nao_enviado`).
- 14/12/2026 (tarde): decisão dela: aviso sobre LEAD vai sempre para o WhatsApp da equipe; e-mail de alertas do SISTEMA = o endereço que ela indicou no chat de 14/12 (cadastrar em `ALERTA_EMAILS`). Vigia trocado para o modelo `alerta_leads_sem_clara` (aparelho da equipe de vendas), com e-mail só de reserva se a Meta recusar. Busca do Conversador aceita o código curto do lead (6+ caracteres). O modelo precisa ser submetido por ela (botão "+ Novo Template", UTILITY) e aprovado pela Meta antes de ligar.
- PARA LIGAR (cada passo com o sim dela): (1) aplicar `20261214153310`; (2) chamar a function com `{"ensaio":true}` e conferir a lista real; (3) aplicar `20261213124600`; (4) criar o segredo `VIGIA_LEADS_CLARA=ativo`. Sem o passo 4 nada é enviado nem gravado.

## FECHAMENTO 12/12/2026 (tarde) — verificado
- PR #135 mesclado (`93c62ab`): ação `registrar_chat` na `olx-auth` + botão em Portais > OLX. Cadastro do webhook do chat feito: **HTTP 201** às 15:11 UTC (prova o escopo `chat`). Falta só uma mensagem real de chat para provar a entrega ponta a ponta.
- PR #136 mesclado: `/contato` agora usa `createLead` (aciona aviso, boas-vindas/Brevo e Clara). Artigo "De onde vêm os leads…" aplicado no banco (versão `20261212170044`). CLAUDE.md corrigido: 5534997150409 = aparelho da equipe de vendas.
- Webmotors: webhook de API (`wm-webhook-leads`) NUNCA foi chamado (sync_log sem registros); leads chegam só por e-mail. Opcional: perguntar à Webmotors se o webhook está cadastrado.
- Lead de teste do formulário já apagado (verificado: 0 restantes).
- **Documentos do cliente pelo WhatsApp (PR #138 mesclado e no ar em 12/12; fechado em 12/12):** pdf, jpg, jpeg, png, doc, docx (até 20 MB) vão para o bucket PRIVADO `leads-documentos` (`<lead_id>/<arquivo>`), conferidos pelos primeiros bytes; o painel mostra um cartão com link temporário de 5 min; só quem enxerga o lead abre (policy `leads_documentos_leitura_por_lead`, só SELECT; gravação só pela `receive-leads`). Fotos novas de cliente também vão para o bucket privado (as antigas seguem no R2 público, NÃO migradas). Migrações `20261212171232` (bucket) e `20261212172004` (artigo). **NÃO testado com cliente real nem no Deno** (só 30 checagens da lógica pura + sintaxe): a prova é o primeiro arquivo de um cliente de verdade (de um número que NÃO seja da equipe). Pendente: prazo de retenção/LGPD (advogado) e migrar fotos antigas do R2 público.
- **Clara grava nome e pede e-mail (PR #140, mesclado e no ar em 12/12, deploy verde):** ferramenta `salvar_nome_lead` (nunca troca nome completo; nota interna com o nome antigo), ficha da Clara diz se já há e-mail. Só código do `ai-sdr`; `ai_prompts_config` NÃO foi tocado. NÃO testado com conversa real. Caso Paulo Henrique: os 2 PDFs dele chegaram ANTES do deploy dos documentos (14:17 e 16:37 UTC) e não foram guardados; pedir que reenvie = teste real.
- **Bloco "Dados do cliente" na ficha do lead (Fase 1 de `docs/plano-aba-dados-do-cliente.md`, 12/12):** lista os documentos do cliente + resumo da IA por botão (`resumir-lead`). Decisões da Adriana: CPF completo para qualquer colaborador logado (a regra do lead continua limitando o operador aos leads dele); sem prazo de retenção; reconsulta de CPF sem custo (a confirmar). Artigo da Central de Ajuda aplicado (`20261212195949`). Fases 2 (consultar CPF no lead) e 3 (fechar política aberta de `clientes`/`documentos`, exige backup) NÃO feitas. Achado: `clientes` é cache de consulta de CPF (46 linhas, 0 ligadas a leads), não cadastro de clientes.

- **Aviso fixo de LGPD da Clara (PR #142 mesclado e no ar em 12/12/2026, deploy verde; frase trocada em 13/12/2026 na branch `feat/lgpd-frase-sem-promessa`):** `ai-sdr/aviso-lgpd.ts` acrescenta, uma vez por lead, a frase "Fique tranquilo(a), seus dados são tratados conforme a LGPD e usados só para analisar sua proposta." (opção 3 escolhida pela Adriana; saiu o "100% protegidos") na primeira resposta da Clara que pede CPF/CNH/renda/documento/data de nascimento ou agradece documento recebido; não repete se a IA já citou LGPD ou se já houve aviso. `ai_prompts_config` NÃO foi alterado: o prompt `sdr_whatsapp` ainda manda a Clara dizer a frase ANTIGA ("100% protegidos") ao pedir CPF, e a Adriana ainda não deu o autorizo específico para trocá-la (com backup do texto atual). Lógica testada com bun (12/12); NÃO testado em conversa real. Artigo de ajuda criado (migration `20261212230431`) e atualizado com a frase nova. Pendente: advogado conferir o texto; confirmar que "só a equipe tem acesso"/finalidade está correto; não existe função de apagar documento a pedido do cliente.

## ATUALIZAÇÃO 12/12/2026 — Clara ligada ao Google Ads; regras novas aguardando decisões (LEIA PRIMEIRO)

**No ar e verificado:** PR #133 (`d5b0d18`): `google-ads-leads` chama a Clara (`abertura_portal`, template `boas_vindas_portal_adriana`, `{{3}}` =
"internet") depois de gravar lead NOVO. Deploys verdes, 3 endereços do site = 200, função v16 publicada com o código novo. Detalhe e
diagnóstico em `MEMORY_WORK.MD` (bloco 12/12). Volume da Clara NÃO caiu (base antiga tinha conversas importadas do Skalo).

**Pendente de ação:** (1) lead do Google de 12/12 segue SEM contato (nenhum envio real foi feito; ela pediu só ensaio): decidir se a Clara abre
esse lead agora ou a equipe liga; (2) conferir no PRÓXIMO lead real do Google que a mensagem saiu (`conversation_history` + status) e que o Google
recebeu 200; (3) consentimento WhatsApp do formulário do Google: advogado/política da Meta (não verificado); (4) ela ainda não mandou um exemplo
concreto da queixa "não atende como antes".

**Regras que ela pediu em 12/12 e NÃO estão construídas (precisam de resposta dela antes):**
1. Campo de envio sempre aberto ao operador (hoje some com a janela de 24 h fechada, `ConversationPanel.tsx` linha ~1023): (a) campo visível e, ao
   enviar, aviso "janela fechada" + abre a lista de templates (recomendado), ou (b) leva direto ao template `retomar_conversa`.
2. Lead sem telefone: DECIDIDO por ela em 12/12 ("autorizo atender sem telefone" = classificar + nota sugerindo resposta pelo app do portal).
   CONSTRUÍDO na branch `feat/clara-sugere-resposta-sem-telefone` (`_shared/lead-sem-telefone.ts`, ligado em `lead-portal.ts` e `google-ads-leads`;
   reaproveita `clara-sugerir-abertura`; 15 casos com bun ok, lint/build ok). SEM commit/push/merge até ela autorizar; NÃO testado no Deno nem com lead real.
   A classificação já existia: os 4 leads sem telefone dos últimos 14 dias já estão `frio` (nota 5 a 10) pelo `score-leads-cron`.
   **RETIFICAÇÃO 12/12/2026 (verificada nas páginas oficiais, lidas pelo Chrome; o leitor automático leva 403):** "ML e OLX não trazem contato" estava ERRADO.
   OLX: o webhook de chat (`developers.olx.com.br/chat/receive_message.html`, atualizada 07/12/2026) envia `name`, `email`, `phone`; nós só lemos o e-mail de aviso (sem contato).
   ML: `/vis/users/{id}/leads/buyers` devolve name/email/phone inclusive para `question` ("visível só se acesso por usuário logado"); nosso `ml-webhook` grava pergunta com `telefone:null` por suposição sem prova.
   No banco (30 dias): ML via `vis_leads` 4/4 com telefone; via `questions` 0/2. Pendente confirmar com OLX/ML se `phone` vem sempre preenchido.
   Templates enviados à Meta em 12/12 13:21 (UTILITY, PENDING): `aviso_atendimento_humano`, `aviso_lead_quente`. Campo de envio do `ConversationPanel` agora sempre visível (faixa de aviso após 24 h).
   `portais-email-leads` passou a gravar o assunto (nome mascarado) ao descartar e-mail: 31 e-mails da OLX descartados em 10 e 12/12 sem dar para saber se eram leads.
   AJUSTES 12/12 (commitados localmente, SEM push/merge): (a) `ml-webhook`: pergunta usa `from` e, se faltar contato, consulta `/vis/users/{id}/leads/buyers` (8 casos simulados ok; CPF segue não gravado, LGPD);
   (b) função NOVA `olx-chat-webhook` (webhook de chat da OLX → lead com nome/e-mail/telefone; declarada no config.toml e em edge-functions-rules.md; nasce DESLIGADA: 503 sem o segredo `OLX_CHAT_WEBHOOK_SECRET`; NÃO testada no Deno).
   PR #134 MESCLADO em 12/12/2026 (merge `ec4c09b`; deploy do site e das funções com sucesso; `/`, `/estoque`, `/admin/login` = 200; `olx-chat-webhook` responde 503 sem segredo, como projetado).
   RESPOSTA DA OLX (informada pela Adriana em 12/12/2026, não vi o e-mail): "o `phone` do chat vem SEMPRE preenchido".
   `OLX_SCOPE`: a confirmação do Supabase expirou (2 min) sem ninguém na tela; precisa ser refeita com a Adriana presente.
   PARA ATIVAR A OLX (ações da Adriana/OLX): incluir `chat` em `OLX_SCOPE` e refazer a autorização OAuth; criar o segredo; cadastrar `POST https://apps.olx.com.br/autoservice/v1/chat` com `{webhook: <url da função>?k=<segredo>}` (máx. 100 caracteres); perguntar à OLX se `phone` vem sempre preenchido.
   O 5534997150409 NÃO é mais o aparelho do Pedro: é o da equipe de vendas (Clara interage com a equipe por ele).
3. Classificação quente/morno/frio: existe (`atualizar_estagio_lead`, só com conversa); falta para lead que nunca conversa.
4. Atendimento humano → 5534997150409: `solicitar_atendimento_humano` hoje NÃO inclui esse número (verificado no código: só o agendamento passa
   `incluirVendedores`); precisa de template novo aprovado pela Meta (texto livre falha fora de 24 h). Aviso de lead quente: não existe, também
   precisa de template. Decidir destinatário (o número é do Pedro/aparelho da loja; os leads quentes agora são do Frederico).
5. Aviso de agendamento ao 5534997150409: já existe (`aviso_novo_agendamento`, aprovado); entrega real não verificada.
Submeter templates à Meta é ação externa: pedido separado, com os textos revisados por ela antes.

**Artigo da Central de Ajuda "A Clara abre a conversa sozinha com o lead de portal":** ainda NÃO atualizado para incluir o Google Ads.

---

## PROMPT PARA COLAR NA PRÓXIMA SESSÃO

> Leia `CLAUDE.md`, `PROXIMA_SESSAO.md` (seção "FECHAMENTO 11/12/2026") e as 60 primeiras linhas do `MEMORY_WORK.MD`.
> Confira `git log --oneline -1`, `git status` e `git stash list` antes de confiar. Depois me diga o que está commitado,
> o que não está. REGRA dela (11/12): nada por suposição; auditar, ler e testar sozinho sem pedir "autorizo"; relatório com
> testes reais. Comece pela lista "O que precisa da Adriana" do FECHAMENTO 11/12. Antes de usar Gmail, reconectar (`/mcp`).

## FECHAMENTO 11/12/2026 — estado final da sessão (LEIA ESTA SEÇÃO PRIMEIRO)

**Tudo mesclado e no ar (verificado):** #129 (Passo 2 + leads sem dono → Frederico + pesquisa OLX, `49094f5`), #130 (Bloco A: abertura só com
primeiro nome, não insistir em número sem WhatsApp, textos 131026/130472, aviso do `regdate`, comentário do robô FIPE; `7b8b5c8`; redeployou
TODAS as funções, deploys verdes, 34×200 nos logs) e #131 (aviso + confirmação no Conversador, `a5346e6`; só site, "Deploy producao" verde,
`/`, `/estoque`, `/admin/login` = 200, texto novo conferido no JS publicado). **Nada de código pendente de commit.** As anotações abaixo desta
seção que dizem "SEM COMMIT"/"NÃO investigadas"/"Autorizar o Bloco A" estão FECHADAS por este bloco.

**Meta, conta "Ca - Carro e Cia" `515820120462587` (consultada em 11/12 SÓ LEITURA, ela autorizou por escrito nesta sessão):** R$ 2.111,94
gastos em 30 dias, todos em campanhas hoje PAUSADAS (`[SKALO][AEG][OUTUBRO][ENGAJAMENTO]` R$ 1.190,62; `[…][VENDAS]` R$ 743,75;
`[AEG][ENGAJAMENTO] - Consignação` R$ 177,57). Vistas só as 25 primeiras campanhas (há mais páginas). Somando a `carroecia_bot_claude`
(R$ 118,10) fica ~R$ 2.230: explica melhor os ~113 leads da Meta do que a conta do bot sozinha (inferência: não cruzei dia a dia). A permissão
foi para esta consulta; a regra "nunca consultar sem pedir" segue valendo para as próximas.

**Gmail desconectado nesta sessão** (pede login: `/mcp`): por isso o e-mail à OLX NÃO foi criado nem enviado. Texto pronto (para
`suporteintegrador@olxbr.com`, endereço confirmado em 08/12): assunto "Confirmação dos escopos autoservice e chat no aplicativo 'Carro e Cia -
Sincronizacao de Estoque'"; pede (1) confirmar se `autoservice` e `chat` estão habilitados e se é preciso refazer a autorização com os três
escopos, (2) requisitos da homologação de leads além do endereço e do CNPJ (10.196.974/0001-46), (3) IP e limite de 100 caracteres do webhook
do chat e se a resposta é `POST /autoservice/v1/chat/send`. Assina "Carro e Cia Veículos". Ver também o rascunho da seção 11 de `docs/olx-integracao.md`.

**O que precisa da Adriana (ordem sugerida; nada disso eu consigo fazer sozinho):**
1. Reconectar o Gmail (`/mcp`) para eu enviar o e-mail à OLX, ou colar o texto acima.
2. Decidir os 2 pontos da integração de leads da OLX: (a) manter a leitura de leads por e-mail como reserva? (b) a Clara abre conversa no
   WhatsApp para lead da OLX com telefone? Sem isso eu não construo `olx-lead-webhook` nem o receptor de chat.
3. Painel do Google Ads: há campanha com formulário? Qual URL e chave de webhook (`google_key`) estão configuradas? (Função
   `google-ads-leads` publicada: chave inválida = 401, GET = 405, 0 chamadas nos logs de ~16 h; não consigo provar se o segredo
   `GOOGLE_ADS_LEAD_WEBHOOK_KEY` existe nem ver a campanha.)
4. Cobrança: Gerenciador de Negócios > Cobrança (conta `carroecia_bot_claude`) e pagamento do WhatsApp no WhatsApp Manager (a API não mostra fatura).
5. Testar o painel logado por cargo: Frederico confere os 234 leads; um gerente e um operador abrem `/admin/crm` com Ctrl+Shift+R. Abrir o
   lead de final …9176 no painel PUBLICADO para ver o aviso vermelho (só testei no localhost).
6. Os 4 leads de número recusado (finais …9176 ML, …3951 OLX, …4351 NaPista, …0883 OLX/130472): falar por ligação ou chat do portal.
7. Escolher: resumo automático da IA para leads com conversa? inferir o carro dos 40 leads importados do Skalo (só 13 têm mensagem)?
8. Apagar (ou não) o stash `bloco-a-primeiro-nome-e-falhas`: está 100% mesclado (#130), é só cópia de segurança.

**Andamento meu (sem depender dela):** artigos da Central de Ajuda ainda NÃO escritos (botão "Atualizar tabela FIPE", busca FIPE no
cadastro, "Atribuir leads a um colaborador", ajuste de "Definir o vendedor responsável de um lead", regra do primeiro nome, aviso de
número sem entrega no Conversador) — autorização permanente de 09/11 cobre artigos + commit/push, ler o código real antes de escrever;
conferir no próximo reengajamento/follow-up REAL que a saudação só traz o primeiro nome (Bloco A não foi testado com envio real; Deno não
está instalado, testei a regra pura com bun); observar o anúncio da OLX list_id 1559784106 (expiração não documentada) e testar o bump;
verificar o ML antes de reenvio automático de versão; tolerância da Webmotors a um "De" distante da FIPE; 4 templates das atendentes +
`atendimento_fred_adriana`; apagar branches já mescladas (~25 locais) e scratchpad.

**Becos sem saída novos (11/12, fim):** (1) bloquear `send-whatsapp` por troca de `window.fetch` + `window.confirm` na página é um jeito seguro
de testar o aviso sem enviar nada (conferir depois `conversation_history` = 0 linhas novas); o classificador barrou a 2ª tentativa de clicar
em enviar num lead saudável, não contornar. (2) 401 do `google-ads-leads` é igual para segredo ausente e chave errada: não prova nada. (3) `query_logs`
do Supabase limita a janela a 24 h. (4) `bun run dev` na porta 8080: já havia um Vite deste projeto rodando (PID 42808, desde 12/09); ele
recarrega sozinho, não subir outro. (5) Gmail MCP e Brevo/n8n/GitHub-plugin aparecem desconectados: não são necessários para o fluxo normal.

## ATUALIZAÇÃO 11/12/2026 — Passo 2 da atribuição de leads APLICADO; FIPE; Pedro → Frederico; leads de anúncio

**No ar e verificado (deploys verdes, `/`, `/estoque`, `/admin/login` = 200):** PR #125 (tela de atribuição de leads), #126 (busca FIPE
manual no cadastro), #127 (busca do estoque também procura na versão — a Adriana testou "sw4" no painel publicado: ok) e #128 (botão
"Atualizar tabela FIPE" + registro no repositório das migrações do Pedro). Botão: testado por ela no localhost; **no painel
publicado NÃO verificado por mim**.

**Passo 2 aplicado no banco em 11/12 (~14:52 UTC), com "autorizo" dela, depois de ensaio completo por cargo (transação desfeita):**
- 2a `20261211145210` (backup `leads_responsavel_backup_20261210` com 196 leads fechados/perdidos sem dono → Roberto Junior; tabela
  `lead_atribuicoes`; gatilhos `trg_leads_guarda_responsavel_ins/_upd`: só gerente/admin trocam o responsável, operador que cria lead
  vira dono, atribuição avisa o novo responsável em `notificacoes`); 2b `20261211145237` (RLS por cargo em `leads` e nas tabelas
  ligadas); 2c `20261211145251` (removeu `allow_anon_update_leads`); `20261211145253` (4 leads quentes → Frederico).
  **Os arquivos estão em `supabase/migrations/` (rollback no rodapé de cada um); commitados e mesclados no PR #129 (`49094f5`, 11/12).**
- **Verificado depois de aplicar:** políticas de `leads` (anon só INSERT; authenticated por cargo), 2 gatilhos, 4 leads com o Frederico
  (+4 avisos), 0 lead de teste sobrando. **NÃO testado:** o painel logado por cargo na tela real (só simulação por JWT no banco):
  pedir a um gerente e a um operador para abrir `/admin/crm` e conferir o que veem.
- **Efeitos:** operador vê só os dele; Pedro (bloqueado) perde acesso; lead sem dono só gerente/admin veem: **68 leads ativos
  sem dono** (decidir quem atribui); Kathyuça tem 41 (todos fechados/perdidos); Gabriel 0. Os rascunhos antigos 2a/2b/2c que estão no
  stash (`stash@{0}^3`) ficaram SUPERADOS pelas migrações acima — não commitá-los.
- Vencidas por isto: "atribuição nada construído", "decidir os 260 leads sem dono" e "auditoria de `allow_anon_update_leads`" da seção
  de 10/12 abaixo.

**Pedro → Frederico (autorizado por ela):** 160 leads passaram a ter o Frederico como responsável (`20261211135257`) e as 160 notas
do Skalo trocaram "vendedor: Pedro Cardoso" por "Frederico Tibery" (`20261211141001`). Backups: `leads_responsavel_backup_20261211`
e `leads_notas_backup_20261211`. Verificado: 0 com o Pedro, 161 → 165 com o Frederico depois dos quentes.

**Leads quentes dos anúncios da Meta (decisão dela: Frederico assume):** finais …3264, …6181, …1210 (perdido) e …5911 (perdido).
Os 2 quentes sem dono (finais …9758 e …6099, WhatsApp) também foram para o Frederico no mesmo dia (ver abaixo).

**FIPE — decisões dela e fatos:** o robô diário (07h Brasília) atualiza `valor_fipe`/`fipe_ref` SÓ no estoque interno; NÃO mexe em
`preco_revenda` nem em portais/anúncios (para eles vale o preço de venda). `preco_revenda` já diverge de `valor_fipe` em 21 de 22
veículos (−2,5% a +12,1%). Atenção: o formulário de cadastro e a `nina-estoque` gravam `preco_revenda = valor_fipe` ao salvar e o
gatilho da Webmotors reage a `preco_revenda` (salvar um veículo pode reenviar o anúncio dele). Não verificado: tolerância da
Webmotors a um "De" distante da FIPE. A busca manual guarda cópia no navegador (lista de meses 6 h; marcas/modelos/anos/preço 30 dias,
por mês de referência); o botão "Atualizar tabela FIPE" apaga essa cópia. Auditoria modelo/versão: dia 15, 12:00 UTC — a 1ª rodada é
15/12/2026 (ainda não rodou). Documento: `docs/tabela-fipe.md` (seção "Decisão da Adriana (11/12/2026)").

**Leads de anúncio — investigado em 11/12 (últimos 30 dias, 117 leads da Meta/Google):**
- *Resumo da IA vazio:* **não é falha.** `leads.ai_summary` só é escrito pela função `resumir-lead`, chamada pelo botão "Resumo com IA"
  do Conversador (decisão de 08/12: gera só no clique, por custo). Ninguém clicou: 117 de 117 sem resumo. Opção (precisa da decisão
  dela): gerar resumo automático para lead com conversa (custa tokens do Gemini; função exige login, então precisaria de ajuste).
- *40 leads sem carro:* **todos são `skalo_import` de 07/12** (Skalo não trazia veículo; notas sem carro). Não há o que recuperar nos
  dados. Dos leads ao vivo (não importados) só 1 de 15 está sem carro. Opção (precisa da decisão dela): inferir o carro pela
  1ª mensagem do cliente (só 13 dos 40 têm mensagem); eu não inventaria sem ela autorizar.

**O que precisa da Adriana (ordem sugerida):**
1. ~~Decidir quem atribui os 68 leads ativos sem dono~~ **DECIDIDO por ela em 11/12/2026: só gerente e administradores atribuem
   leads** (já é o que o gatilho `leads_guarda_responsavel` do Passo 2 garante; nada a mudar no banco). Os 68 seguem sem dono até
   um gerente/admin atribuir pela tela. Falta: testar o painel logado por cargo (gerente e operador).
2. ~~Autorizar commit/push/merge do PR do Passo 2~~ FEITO: #129 mesclado em 11/12 (`49094f5`).
3. ~~Autorizar o Bloco A~~ FEITO: autorizado e mesclado no #130 (`7b8b5c8`); o stash é só cópia de segurança.
4. Escolher: resumo automático da IA? inferir o carro dos 40 leads?
5. Cobrança da Meta e Google Ads: seguem no FECHAMENTO 11/12 (itens 3 e 4).

**Resposta da OLX (colada por ela em 11/12):** parcial. Confirma que `POST /autoservice/v1/chat/send` está documentado (Bearer) e
que `chat` = receber mensagens; webhook de status provavelmente em `autoupload` (inferido). Não resolveu a contradição da página de
leads. As perguntas 4–7 provavelmente nunca foram enviadas (o e-mail cobria a 2 e a 3; conferir o que ela mandou). Detalhe: `docs/olx-auditoria-documentacao.md` seção 6. **CORREÇÃO (11/12):** as credenciais da OLX JÁ existem
(conexão OAuth feita em 09/12 18:22 UTC; Corolla publicado). O que falta são os escopos `autoservice` e `chat` (a conexão atual foi
pedida só com `autoupload`: `OLX_SCOPE` padrão em `olx-auth`). O banco não guarda o escopo concedido; só dá para saber refazendo
a conexão.

**Leads sem dono → Frederico (11/12, autorizado por ela, "até o Roberto voltar de férias"):** 2 leads quentes (`20261211164916`,
backup `leads_responsavel_backup_20261211b`) + 67 ativos (`20261211180556`, backup `leads_responsavel_backup_20261211c`). Agora 0 leads
sem dono; Frederico tem 234. Quando o Roberto voltar, gerente/admin redistribui pela tela de atribuição (rollback no rodapé dos
arquivos). Decisão dela: só gerente e administradores atribuem leads (já garantido pelo gatilho).

**OLX (11/12, perguntas 4–7 resolvidas pelo portal, lido no Chrome):** (6) leads têm homologação por API, sem chamado; (5) `regdate`
= ano do MODELO, confirmado por ela (a página só diz "Ano do veículo"); (4) expiração do anúncio NÃO consta na documentação, observar
o Corolla (list_id 1559784106, publicado 09/12); (7) destaque = bump (saldo 6). Falta pedir à OLX os escopos `autoservice` e `chat`
do aplicativo e construir `olx-lead-webhook` / receptor de chat (decisões dela: manter e-mail como reserva? Clara atende lead da
OLX com telefone?). Detalhe em `docs/olx-auditoria-documentacao.md` seções 4–6.

**PR #129 MESCLADO em 11/12 (`49094f5`, deploy verde, `/`, `/estoque`, `/admin/login` = 200).**

**Meta e Google Ads (conferido em 11/12, ela autorizou; conta usada: `carroecia_bot_claude` 4333456556917039):** conta ACTIVE com forma de
pagamento; R$ 118,10 gastos em 30 dias (1 campanha de tráfego WhatsApp ativa, R$ 27/dia). A API não mostra fatura/vencimento: ela confere em
Gerenciador de Negócios > Cobrança. Erro 131042 (pagamento do WhatsApp): 17 ocorrências 05–09/12, ÚLTIMA 09/12 16:42 UTC, nenhuma em 10 e
11/12; envios seguem entregues. As 11 falhas de envio (10 e 11/12) foram investigadas e fechadas (ver abaixo; nenhuma era 131042). O gasto da conta não explica os
~113 leads da Meta em 30 dias; a nota de 07/12 põe os anúncios [CLARA] em `515820120462587`, consultada depois a pedido (ver FECHAMENTO).
Google Ads: Windsor.ai só tem Meta e Search Console; 0 leads com origem Google em 9 semanas, 1 com `gclid` (semana de 07/12); não consigo ver a
conta, só ela no painel do Google Ads.

**Falhas de envio de 10 e 11/12 (investigado e fechado em 11/12):** eram 11 falhas de só 4 leads (finais …9176 ML, …3951 OLX, …4351 NaPista
com erro 131026; …0883 OLX com 130472), nenhum com mensagem entregue/lida/resposta; 10 de 11 foram tentativas de atendentes pelo painel
(a Clara falhou 1). Nenhuma foi 131042. Feito: aviso vermelho + confirmação "Enviar mesmo assim?" antes de texto/template/imagem
(`numeroSemEntrega` em `src/lib/whatsapp-status.ts`, PR #131 mesclado em 11/12, `a5346e6`). Testado no navegador logado (localhost:8080,
`/admin/crm?lead_id=`): aviso correto nos 4 leads e ausente no lead de controle; confirmação disparou com o texto certo e nada foi enviado
(0 linhas novas em `conversation_history`). NÃO testado: clique em enviar em lead saudável (barrado por segurança) e o painel publicado.

**Google Ads (auditado em 11/12):** função `google-ads-leads` publicada e acessível (chave inválida = 401, GET = 405, `verify_jwt=false`
no `config.toml`); 0 chamadas nos logs de ~16 h e 0 registros do Google em `logs_integracao`. Não dá para provar se o segredo
`GOOGLE_ADS_LEAD_WEBHOOK_KEY` existe (401 igual para segredo ausente ou chave errada) nem se há campanha: só o painel do Google Ads mostra.

**Bloco A (autorizado por ela em 11/12; MESCLADO no PR #130, `7b8b5c8`):** abertura/reengajamento só com o primeiro nome (mesma regra de `abertura-portal.ts`), não insistir em
número sem WhatsApp (erro 131026, `_shared/numero-sem-whatsapp.ts`), texto do erro 130472 na tela. Mexe em `_shared/` → o merge redeploya TODAS
as funções. Aviso do `regdate` da `olx-sync` e comentário do topo de `fipe-atualizar-estoque` também atualizados no mesmo PR.

**[SUPERADO pelo FECHAMENTO 11/12] O que é andamento meu (sem depender dela):** artigos da Central de Ajuda (botão "Atualizar tabela FIPE", busca FIPE no
cadastro, "Atribuir leads a um colaborador", ajuste de "Definir o vendedor responsável de um lead" — a autorização permanente de
09/11 cobre artigos + commit/push, mas NÃO foram escritos nesta sessão); comentário desatualizado no topo de
`fipe-atualizar-estoque/index.ts` ("NAO altera veiculos" — o código grava; mexer em `supabase/functions/` redeploya função);
verificar se o ML aceita mudança de versão em anúncio ativo antes de qualquer reenvio automático; apagar branches antigas já
mescladas; apagar scratchpad.

**Becos sem saída novos (11/12):** `git stash` só guarda arquivos novos (não rastreados) em `stash@{0}^3` — `git show stash@{0}^3:caminho`;
`execute_sql` com DDL pede confirmação interativa que vence em ~10 min (por isso o ensaio exige a Adriana na tela); ensaio de RLS =
DO block com `set_config('request.jwt.claims', ...)` + `set local role` e um `raise exception` no fim; comentário de código e
`CLAUDE.md` envelhecem (o "campo órfão" `preco_revenda` e o "NAO altera veiculos" estavam errados) — conferir o código e o banco;
`tsc` tem erros antigos em `usuarios.ts`, `wm-sync.ts` e `getFipeHistoricoVeiculo` (tabela `fipe_valores_veiculo` fora de `types.ts`).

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
