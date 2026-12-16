# Compartilhar veículo do estoque (16/12/2026)

Pedido da Dryka: opção de compartilhar o veículo a partir do estoque do site.

## Como funciona
- Botão de compartilhar no card do `/estoque` e na página do veículo.
  - Celular: abre a lista de apps do aparelho (`handleShareCTA`, `src/lib/cta-router.ts`).
  - Computador: janela `ShareVehicleDialog` (Copiar link, WhatsApp, Facebook).
- Link compartilhado: `https://www.carroeciamotors.com.br/s/<slug>`.
- Texto que acompanha: "Olha esse Jeep Compass 2022 da Carro e Cia, em Uberaba: 58.000 km,
  R$ 139.900. Fotos e detalhes: <link>" (`getShareText`). Sem emojis.
- Quem responde `/s/*` e `/estoque/*` é o worker do site (`worker/index.ts`, `run_worker_first`
  no `wrangler.jsonc`):
  - Robô de prévia (WhatsApp, Facebook/Instagram, Telegram...): página curta com Open Graph
    (foto 1200x630 via images.weserv.nl, título "Marca Modelo Ano", "km · combustível · câmbio ·
    preço").
  - Pessoa: 302 para `/estoque/<slug>?utm_source=compartilhamento&utm_medium=link` (ou para
    `/estoque` se o carro saiu do site).
  - Googlebot/Bingbot NÃO recebem a página curta (precisam da página completa para o SEO).
- Origem no CRM: o `utm_source` fica no navegador (`capturarAtribuicaoAnuncio`), segue na
  referência do botão de WhatsApp e o `receive-leads` grava `origem = site_compartilhamento`.

## Becos sem saída
- Antes (até 16/12/2026) `/s/` era desviado por `public/_redirects` para a Edge Function
  `og-vehicle` no supabase.co. A Supabase reescreve GET `text/html` para `text/plain` no domínio
  dela (https://supabase.com/docs/guides/functions/http-methods), então a prévia e o
  redirecionamento não são confiáveis por lá. `og-vehicle` ficou sem uso (pode ser removida).
- O worker lê só colunas públicas com a chave pública; desde a correção LGPD de 16/12 o visitante
  (anon) só tem GRANT nas colunas do anúncio (ver `src/lib/veiculo-campos-publicos.ts`).
