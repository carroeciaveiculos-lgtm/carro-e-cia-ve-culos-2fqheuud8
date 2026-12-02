# Roteiro de teste — `nina-estoque` bloco 6 (para quem desenvolve a Nina)

Preparado em 02/12/2026. A versão nova da `nina-estoque` já está no ar (publicada sozinha, a partir do PR #67, antes do
merge). As funções do painel do site continuam na versão antiga até o merge.

- Endereço: `POST https://htpcqdbhktmvppfemnad.supabase.co/functions/v1/nina-estoque`
- Cabeçalhos: `Content-Type: application/json` e `x-nina-estoque-secret: <NINA_ESTOQUE_SECRET>`
- Erro sempre vem como `{ ok: false, erros: [...] }`: 401 segredo, 400 entrada, 404 não encontrado, 409 placa repetida,
  422 regra, 502 serviço externo falhou, 503 serviço externo não configurado.

**Combine o horário com a Adriana antes** (o site acompanha pelo banco e limpa no fim). Não rodar entre 6h50 e 8h10.
Criar o carro dispara o aviso de "veículo novo" no WhatsApp da equipe (autorizado).

## Passo a passo

1. **Consulta de placa** (a Adriana passa a placa de teste; ela já está no cache, então não gasta crédito):
   `{ "acao": "consultar_placa", "placa": "<placa>" }` → esperado `ok: true, cached: true, data: {...}`.
2. **Fotos** — 8 vezes, uma por foto (imagem qualquer, pode ser genérica):
   `{ "acao": "url_foto", "nome_arquivo": "teste-1.jpg", "content_type": "image/jpeg" }` → `url_envio`, `url_publica`.
   Envie a foto com `PUT url_envio`, corpo = bytes da imagem, cabeçalho `Content-Type` **igual** ao `content_type` pedido.
   A URL vale 10 minutos. Teste também `content_type: "application/pdf"` → esperado 422.
3. **Rascunho** — `gravar` com os dados da consulta (marca, modelo, versao, ano_fabricacao, ano_modelo, cor, combustivel,
   cambio, categoria, quilometragem, valor_fipe, codigo_fipe, url_fipe, historico_fipe) + `preco_venda` dentro de 65%–135%
   da FIPE + as 8 `url_publica` em `fotos` + **`descricao`: "CARRO DE TESTE — não está à venda"**:
   `{ "acao": "gravar", "campos": { ... } }` → esperado `ok: true`, carro `rascunho`. Guarde o `id`.
4. **Publicar antes de mapear** (tem que recusar): `{ "acao": "publicar", "id": "<id>" }` → esperado **422** com
   `pendencias` dizendo que falta mapear.
5. **Mapear**: `{ "acao": "mapear", "id": "<id>" }` → blocos `webmotors` e `napista` com modelo, versão e candidatos.
6. **Trocar (opcional)**: `{ "acao": "opcoes_mapeamento", "id": "<id>", "plataforma": "webmotors" }` → modelos; com
   `"modelo_id"` → versões do ano do carro.
7. **Confirmar as duas plataformas**:
   `{ "acao": "confirmar_mapeamento", "id": "<id>", "plataforma": "webmotors" }` e o mesmo com `"napista"`
   (sem ids = confirma o que já está mapeado, como o "Está certo" do admin). → `confirmado_manualmente: true`.
8. **Publicar** — **só no começo de um intervalo de 10 minutos (hh:01 a hh:03, hh:11 a hh:13 ...)**:
   `{ "acao": "publicar", "id": "<id>" }` → esperado `ok: true`, `veiculo.status: "disponivel"`, `exibir_no_site: true`.
9. **Despublicar na hora, no mesmo minuto** (é a limpeza; não espere):
   `{ "acao": "gravar", "id": "<id>", "campos": { "status": "devolvido" } }` → o banco tira o carro do site e fecha a
   fila do Mercado Livre antes da rodada seguinte.
10. Avise a Adriana com o `id` e o horário de cada passo. O site faz o resto da limpeza (status `excluido`, fila do ML,
    esteira de posts) e confere que nada foi anunciado.

## O que mandar de volta

O corpo de resposta de cada passo (pode cortar `data` da placa) e qualquer resposta diferente da esperada.

## Resultado (02/12/2026, conferido pelo banco e pelos logs do site; horários UTC)

- 13:52 consulta de placa (200). 13:54–13:55 8 × `url_foto` (200). 13:55:19 um 422 (pela ordem, o teste com PDF —
  inferido, o log não mostra o corpo). 13:56:04 `gravar` criou o rascunho com 8 fotos e a descrição de teste;
  13:56:06 aviso de "veículo novo" (200). 13:56:05 `publicar` antes de mapear = 422 (esperado).
- 13:57–13:58 `mapear` e `confirmar_mapeamento`: Webmotors e NaPista `mapeado` + `confirmado_manualmente`.
- 14:00:03 rodada do `ml-sync`. **14:01:05 `publicar`** (rascunho → disponível). **14:01:25 `gravar devolvido`**: o
  banco ocultou o carro e fechou a fila do ML (`closed`, sem anúncio). Rodadas do `ml-sync` de 14:10 e 14:20 não acharam nada.
  O carro ficou 20 s visível no site; a esteira (roda 14:00/14:15) não o pegou; nenhum envio a Webmotors/NaPista.
- Limpeza (site): status `excluido`, linha de `ml_listings` apagada, remoção das 8 fotos do R2 reagendada
  (`r2_limpeza_fila`, motivo `excluido`, 01/01/2027) — passar de `devolvido` para `excluido` cancela o agendamento
  automático. Feed público do catálogo da Meta sem o carro.
