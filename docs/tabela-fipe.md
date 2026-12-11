# Página pública Tabela FIPE (`/tabela-fipe`)

Criada em 08/10/2026. Consulta de valor FIPE de **carros** por marca → modelo → ano,
para a equipe e para clientes. Sem tabela nova, sem Edge Function, sem escrita no banco.

## Como funciona

- `src/pages/TabelaFipe.tsx` (página) + `src/services/fipe.ts` (funções `getFipe*`, v2).
- O **navegador do visitante** chama `https://fipe.parallelum.com.br/api/v2` direto
  (a API libera CORS `*`). A cota gratuita é **por IP do visitante**, então não
  consome nada nosso e não há proxy (os termos proíbem "revender ou redistribuir
  o acesso à API").
- Mês: `/references` (cache 6 h) → o primeiro item é o mais recente. Todas as
  chamadas levam `?reference=<código>`. Mês novo = lista nova sozinha, sem cron.
- Cache em `localStorage` (chave `fipe-v2:*`, 30 dias; a troca de mês muda a chave).
  Falha de `localStorage` nunca quebra a página.
- Variação: 1 chamada extra com o mês anterior (`refs[1]`). Plano gratuito não tem
  histórico (`priceHistory`); gráfico de 12 meses exigiria o plano Pro.
- IDs validados por regex antes de entrar na URL; erros mostrados em português
  (`FIPE_ERRO_GENERICO`), nunca o erro cru.
- As funções v1 (`getMarcas`, `getModelos`, `getAnos`) seguem só porque a home
  (`Consignment.tsx`) as usa. A `fipe-auditoria-modelo-versao` também usa a v1.

## Fatos medidos em 08/10/2026

- Limite gratuito observado: **500/dia** sem token (cabeçalho `x-ratelimit-limit`;
  um teste anterior mostrou 1000, provavelmente com cache). Plano Pro: R$ 49–59/mês,
  ilimitado e com histórico.
- Volume: só a VW tem ~549 modelos; 108 marcas. Espelhar a tabela inteira
  (modelos × anos) passaria de centenas de milhares de chamadas — inviável no plano gratuito.
- Termos (`fipe.api.br/termos-de-uso`): sem cláusula sobre uso comercial ou
  cache; proíbem revender/redistribuir o acesso, scraping massivo e burlar limites.
  O texto diz que os dados vêm de fontes públicas da Fundação FIPE e que a
  fipe.api.br não é afiliada a ela.

## Pendências / riscos

- Confirmar uso comercial com a fipe.api.br (e-mail) — não provado nos termos.
- A API gratuita é de terceiros e pode mudar limite ou sair do ar.
- Token gratuito criado em 09/10/2026 (`FIPE_API_TOKEN`, secret do Supabase). Testado: com token o limite é 1000/dia (sem token, 500); `Authorization: Bearer` e `X-Subscription-Token` funcionam; token inválido dá 401 (a function futura precisa tratar e cair para modo sem token).
- CSP: `public/_headers` (`connect-src`) precisa listar `https://fipe.parallelum.com.br`, senão a página só mostra erro no site publicado (achado 08/10/2026; no localhost não aparece). A v1 `parallelum.com.br` (home) segue fora do CSP.
- Migrar `fipe-auditoria-modelo-versao` e `Consignment.tsx` da v1 para a v2.
- Motos e caminhões: só trocar `cars` por `motorcycles`/`trucks` e acrescentar um seletor.
- SEO: o site é SPA, e robôs que não rodam JS veem a página vazia. Uma página só
  não deve ser prometida como fonte de tráfego.
- Lista de modelos grande (VW, 549) deixou a aba lenta nos testes em modo de
  desenvolvimento; reavaliar no site publicado e, se necessário, trocar o `Select`
  por uma lista filtrada com limite de itens.

## Becos sem saída

- Auditar a página da Webmotors: bloqueio de robôs (403 "Access denied"), inclusive com User-Agent de navegador.
- Espelhar a FIPE no banco: ver "Volume" acima.

## FIPE do estoque — Fase 1 (09/10/2026)

Mecanismo que guarda o valor FIPE de cada veículo **disponível**, mês a mês. NÃO altera `veiculos`.

- Function `fipe-atualizar-estoque` (`verify_jwt = false`, valida `x-internal-secret`), cron
  `fipe-atualizar-estoque-cron-job` todo dia 10:00 UTC (07h Brasília). Usa o secret `FIPE_API_TOKEN`
  (1000 consultas/dia; se a API devolver 401, cai para modo sem token e avisa no WhatsApp).
- Fluxo: `/references` (1 chamada) → veículos disponíveis sem valor `ok` no mês mais recente → se não há, termina sem
  gravar nada. Senão, por veículo: `/cars/{codigo}/years` (acha o código do ano, ex. `2023-5`, usando ano do modelo e,
  se ambíguo, o combustível) + preço do mês atual + preço do mês anterior (histórico e trava de variação).
- Tabelas (RLS: service_role escreve, autenticados leem): `fipe_valores_veiculo` (único por veículo + mês;
  `situacao` ok/revisar + `motivo`) e `fipe_estoque_execucoes` (1 linha por execução que fez algo).
- Trava: variação > 15% contra o mês anterior, ano ambíguo, código não achado ou valor zero → `revisar`, nunca chuta.
  Linha `revisar` só é consultada de novo após 7 dias.
- Orçamento: para em 110 s e marca `parcial` (retoma no dia seguinte); pausa de 800 ms entre chamadas.
- Alerta WhatsApp (dono = `social_configuracoes.whatsapp_number`): mês novo concluído, execução parcial, token recusado
  ou itens para revisar. Erro: no máximo 1 aviso a cada 20 h. `alerta_enviado` registra se a Meta aceitou — texto
  livre só chega dentro da janela de 24 h da conversa, então confira se o aviso realmente chegou.
- Primeiro teste real (09/10/2026): outubro/2026, 32 processados, 32 ok, 0 revisar, 95 chamadas, maior variação mensal
  3,5%. Conferidos contra a API: ix35 PBB9J82 (R$ 84.079) e F-Pace TCT5A21 (R$ 444.066) — idênticos.
- **Achado:** 26 dos 32 `veiculos.valor_fipe` diferiam da FIPE de outubro (ex.: F-Pace 464.684 → 444.066), ou seja,
  o valor do cadastro é uma foto antiga da consulta paga por placa.

### Fase 2 — FEITA (09/10/2026): valor FIPE copiado para `veiculos.valor_fipe` / `fipe_ref`
- Decisão da Adriana: só no nosso cadastro; **não** reenvia às plataformas; valor digitado à mão é sobrescrito no mês seguinte.
- Função do banco `fipe_aplicar_valores_estoque(p_referencia, p_veiculo_id)` (SECURITY DEFINER, só service_role): copia linhas
  `ok` do mês **mais recente** para veículos `disponivel`, só onde difere; recusa mês que não seja o mais recente; devolve jsonb
  com o valor antigo de cada veículo (backup). A function diária a chama quando o mês fecha (`concluida`) e também nos dias
  "sem novidade" (se algo diferir). O backup fica em `fipe_estoque_execucoes.detalhes.aplicados`.
- Impacto verificado: gatilhos de ML/NaPista só reagem a colunas de uma lista que não inclui `valor_fipe`/`fipe_ref`; o da
  Webmotors só reage a campos específicos; nenhuma função do banco usa os campos. O que lê `valor_fipe`: validação do Mercado
  Livre (bloqueia se preço de venda difere >30% da FIPE — nenhum dos 32 muda de situação; maior desvio 15%, GLA200),
  `ml-diagnosis`, `ml-sync-advanced`, `VehicleQuickViewModal`.
- **Efeito colateral aceito:** o gatilho `registrar_alteracao_veiculo` troca `alterado_por`/`alterado_em` em qualquer UPDATE, então
  "Última alteração" passa a mostrar "sistema/automação" nos veículos atualizados. Tentativa de evitar via
  `session_replication_role` dentro da função **falhou** (permission denied — `20261009021259_*` fica só por histórico).
  Alternativa NÃO feita: o gatilho ignorar uma flag `app.fipe_sync` (mexe em gatilho existente).
- Teste ao vivo (09/10/2026): 1 veículo-piloto (F-Pace TCT5A21: 464.684 → 444.066), depois os 31 restantes pela function;
  resultado: 0 desatualizados, 32 com `fipe_ref=outubro/2026`, **32/32 idênticos à API**, publicações 261 → 261, 0 filas
  `pending*`, 0 filas novas; segunda chamada = `sem_novidade` (idempotente, sem novo WhatsApp). Variação média do estoque
  ≈ −2,6% contra o cadastro antigo (de −7,0% a 0%).
- Desfazer: `fipe_estoque_execucoes.detalhes->'aplicados'` (2 linhas: teste de 1 veículo e lote de 31) tem `valor_fipe_antigo` e
  `fipe_ref_antigo` por veículo.

### Decisão da Adriana (11/12/2026): o robô da FIPE NÃO mexe em portais nem anúncios
- O robô atualiza a FIPE só no estoque interno (`valor_fipe`/`fipe_ref`). Ele **não** deve atualizar `preco_revenda` (o "De"
  da Webmotors) nem reenviar anúncios: para portais e anúncios o que vale é o **preço de venda**.
- Efeito conhecido e aceito: `preco_revenda` pode ficar diferente de `valor_fipe` (21 de 22 veículos em 11/12/2026, de −2,5% a
  +12,1%). O formulário de cadastro (`VehicleFormModal.tsx`) e a `nina-estoque` ainda gravam `preco_revenda = valor_fipe` ao
  salvar, e o gatilho da Webmotors reage a `preco_revenda` (função `trigger_wm_sync_on_veiculo_change`), então salvar um veículo
  no formulário pode reenviar o anúncio dele com o "De" novo. ML e NaPista não reagem a esse campo.
- O `CLAUDE.md` chama `preco_revenda` de "campo órfão" (10/08/2026); isso ficou desatualizado pela regra de 12/08/2026.
- Não verificado: a tolerância da Webmotors a um "De" distante da FIPE (código 105).

### 0 km (10/10/2026) — linha própria "ano 32000", não é percentual
- A FIPE v2 lista o 0 km como ano-código `32000-X` (nome cru `"32000 Flex"`, `modelYear: 32000`) com preço próprio.
  Medido em 09/10/2026, Fiat Argo Drive 1.0 (marca 21, modelo 7965): 0 km R$ 91.910 × 2026 R$ 76.367 (+20,4%) × 2025 R$ 70.311.
  O ágio varia por modelo e nem todo modelo tem a linha (Mobi Drive 7825 só vai até 2020) — por isso não se calcula percentual.
- Cadastro: `veiculos.is_zero_km` + interruptor "Veículo 0 km" no `VehicleFormModal` (liga = Km 0 travado).
- Automação `fipe-atualizar-estoque`: `is_zero_km = true` escolhe a linha `32000-*` (ignora `ano_modelo`); se o código FIPE
  não tem essa linha, o veículo vai para `revisar` ("0 km não existe para este código na FIPE") — nunca cai no ano-modelo.
  Virou 0 km (ou deixou de ser) DEPOIS de já ter linha `ok` no mês: a function compara `ano_codigo` gravado (`32000-*` ou não)
  com `is_zero_km` e trata a divergência como pendente — recalcula na rodada seguinte (cron das 07h), sobrescreve a linha pelo
  upsert (`veiculo_id,referencia_codigo`) e o RPC copia o valor novo para o cadastro. Se não achar a linha 32000, grava
  `revisar` e AVISA por WhatsApp mesmo fora de mês novo (o valor de usado fica no cadastro até alguém resolver).
  Só tem efeito na rodada seguinte: o interruptor do cadastro NÃO busca a FIPE na hora (botão "buscar agora" não foi feito).
  Testado: 6 casos da regra (script) e 0 divergências hoje em 32 veículos; a function em si NÃO foi rodada.
- Página `/tabela-fipe`: `nomeAnoFipe`/`anoFipeLegivel` (`src/lib/fipe-ref.ts`) trocam "32000" por "0 km" na lista e no resultado.
- Fora do escopo: a consulta pela placa (`consultar-placa`, API Brasil `fipe-chassi`) não deixa escolher o ano — para 0 km o
  valor que ela traz pode ser o de usado; `Consignment.tsx` (v1) e `fipe-auditoria-modelo-versao` ainda não tratam 32000.

### Fase 3 (opcional)
**Feito (10/10/2026) — gráfico do histórico no cadastro:** o gráfico (aba ROI & Histórico do `VehicleFormModal`) agora junta
duas fontes com `montarHistoricoFipe` (`src/lib/fipe-ref.ts`): (1) `info_personalizadas.historico_fipe`, que a consulta de placa
guarda e que fica CONGELADO no dia da consulta (os 62 veículos têm ~22 meses reais, parando em ago/2026) e (2) os meses que a
automação grava em `fipe_valores_veiculo` (lidos por `getFipeHistoricoVeiculo`, que substitui a leitura de `fipe_anos`, sempre vazia).
Mês repetido: vale a automação. Pontos com mês que não é data ("Mês Atual") ou valor zero são descartados. Veículo 0 km ignora o
histórico guardado (é preço de usado). `consultar-placa` deixou de inventar 3 pontos (valor ×1,01 / ×1,02) quando a API não manda histórico.
Limite: o gráfico só ganha 1 ponto por mês novo (hoje setembro e outubro); não há preenchimento retroativo.
**Falta:** aviso "preço de venda x FIPE" no estoque; migrar `fipe-auditoria-modelo-versao` e `Consignment.tsx` da v1 para a v2
(confirmar uso comercial com a fipe.api.br).

### Becos sem saída / cuidados
- MCP do Supabase e `api.supabase.com` deram 502 por alguns minutos (09/10); a CLI (`supabase db query --linked -f`)
  também depende da API de gerenciamento. Esperar e repetir; não insistir em loop curto.
- Chamar a function à mão: `net.http_post` com `x-internal-secret := public.get_internal_service_secret()` e
  `timeout_milliseconds := 150000`; ler `net._http_response`. Isso envia o WhatsApp de verdade.
