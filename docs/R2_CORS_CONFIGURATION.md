# R2 Bucket CORS Configuration

## Problem

Vehicle images hosted on the R2 bucket (`imagens.carroeciamotors.com.br`) fail to load with `Failed to fetch` errors when the browser requests them with `crossOrigin="anonymous"` (required for canvas/html-to-image operations). This happens because the R2 bucket does not have CORS rules configured to allow requests from the frontend origins.

## Solution

Configure CORS rules on the Cloudflare R2 bucket to allow GET requests from the frontend domains.

## Steps to Apply via Cloudflare Dashboard

1. Log in to the [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. Navigate to **R2 Object Storage** in the left sidebar
3. Click on the bucket named `carroeciamotors` (serves `imagens.carroeciamotors.com.br`)
4. Go to the **Settings** tab
5. Scroll to the **CORS Policy** section
6. Click **Add CORS policy**
7. Paste the following JSON configuration:

```json
[
  {
    "AllowedOrigins": [
      "https://www.carroeciamotors.com.br",
      "https://carroeciamotors.com.br",
      "https://carro-e-cia-veiculos-bf939--preview.goskip.app",
      "http://localhost:5173",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Type"],
    "MaxAgeSeconds": 86400
  }
]
```

8. Click **Save**

## Steps to Apply via Cloudflare API (Alternative)

```bash
curl -X PUT \
  "https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/r2/buckets/carroeciamotors/cors" \
  -H "Authorization: Bearer {CLOUDFLARE_API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "rules": [
      {
        "AllowedOrigins": [
          "https://www.carroeciamotors.com.br",
          "https://carroeciamotors.com.br",
          "https://carro-e-cia-veiculos-bf939--preview.goskip.app",
          "http://localhost:5173"
        ],
        "AllowedMethods": ["GET", "HEAD"],
        "AllowedHeaders": ["*"],
        "ExposeHeaders": ["ETag", "Content-Length", "Content-Type"],
        "MaxAgeSeconds": 86400
      }
    ]
  }'
```

## Verification

After applying the CORS policy, verify by running:

```bash
curl -I -H "Origin: https://www.carroeciamotors.com.br" \
  "https://imagens.carroeciamotors.com.br/media/test.jpg"
```

The response should include:

```
Access-Control-Allow-Origin: https://www.carroeciamotors.com.br
```

## Frontend Fallback

Even with CORS properly configured, the frontend includes robust fallback handling:

1. **`handleImageError`** in `src/lib/image-utils.ts` retries image loading without `crossOrigin` before falling back to a placeholder
2. **`getSafeImageUrlForCapture`** provides a transparent placeholder for `html-to-image` operations
3. **Global error handler** in `src/App.tsx` catches all image load failures and applies the fallback
4. **Database migration** `20260722233500` sanitizes unescaped spaces and parentheses in all vehicle photo/video URLs

## Estado real e becos sem saída (verificado em 04/11/2026)

- **CORS real do bucket (testado com preflight `OPTIONS`):** para `https://www.carroeciamotors.com.br` responde
  `Access-Control-Allow-Methods: GET, PUT, POST, HEAD, DELETE` e `Allow-Headers: content-type`. O JSON acima
  (`GET, HEAD`) está **desatualizado**; `http://localhost:5173` recebe `403` no `PUT`.
- **O envio de imagem (`uploadToR2`, `PUT` em URL pré-assinada) também precisa da CSP.** O `connect-src` de
  `public/_headers` precisa listar `https://*.r2.cloudflarestorage.com`. Sem isso o navegador bloqueia o envio **só no site publicado**
  (no `localhost` não há CSP) e o painel mostra "Failed to fetch". Achado em 04/11/2026: "Salvar no sistema" e "Criar post orgânico"
  do criativo nunca tinham gravado nada (`veiculo_criativos` e posts do botão = 0 registros). Correção: PR `fix/csp-envio-r2`.
- Como testar: só depois do deploy. Conferir o cabeçalho com `curl -sI https://www.carroeciamotors.com.br/admin/login` e repetir o envio no painel.
- Prova da CSP no navegador: `document.addEventListener('securitypolicyviolation', ...)` + `fetch` a um host não listado
  gera evento com `disposition: "enforce"`.

## Origens do CRM Nina — APLICADO em 02/12/2026

- Motivo: a ação `url_foto` da `nina-estoque` devolve um PUT assinado e o navegador da Nina envia a foto direto ao R2.
- Bucket: `carroeciamotors-imagens` (conta Lgacomerciodeveiculos). **O JSON do topo deste doc está desatualizado**; a regra
  real é esta (lida com `npx wrangler r2 bucket cors list carroeciamotors-imagens`).
- Antes (lida em 02/12/2026): 1 regra, origens `https://www.carroeciamotors.com.br`, `https://carroeciamotors.com.br`,
  `https://carro-e-cia-veiculos-bf939--preview.goskip.app`, `https://htpcqdbhktmvppfemnad.supabase.co`; métodos
  `GET, PUT, POST, HEAD, DELETE`; headers `*`; expõe `ETag, Content-Length, Content-Type`; max-age 3600.
- Depois (aplicado em 02/12/2026 com autorização da Adriana): igual, **mais** `http://localhost:8080` e
  `https://crm.carroeciamotors.com.br`. Comando: `npx wrangler r2 bucket cors set carroeciamotors-imagens --file <json>`
  (formato `{"rules":[{"allowed":{"origins":[],"methods":[],"headers":[]},"exposeHeaders":[],"maxAgeSeconds":3600}]}`).
  **O comando substitui a regra inteira**: sempre repetir todas as origens atuais.
- Teste (02/12/2026, preflight `OPTIONS` com `Access-Control-Request-Method: PUT` no endpoint S3 do bucket): site = 204,
  `crm.carroeciamotors.com.br` = 204, `localhost:8080` = 204, origem não listada = 403.
- Rollback: aplicar a regra "Antes" acima.
- A Nina hoje não tem CSP; se um dia tiver, o `connect-src` dela precisa de `https://*.r2.cloudflarestorage.com` — o
  mesmo valor que o nosso `public/_headers` usa (conferido em 01/12/2026; funciona no painel desde 04/11/2026).
