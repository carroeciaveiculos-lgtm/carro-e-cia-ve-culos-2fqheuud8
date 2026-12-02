import { S3Client, PutObjectCommand } from 'npm:@aws-sdk/client-s3@3'
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@3'

// URL assinada de envio (PUT) para o R2 do site. Miolo da get-r2-presigned-url
// (painel logado), movido para cá em 01/12/2026 para a nina-estoque (ação
// `url_foto`) usar exatamente a mesma regra: mesmo bucket, mesmo padrão de
// chave (`<pasta>/<timestamp>_<nome sanitizado>`) e mesma validade (600 s).

const R2_PUBLIC_BASE = 'https://imagens.carroeciamotors.com.br'

export async function gerarUrlEnvioR2(
  fileName: string,
  fileType: string,
  pasta: string,
): Promise<{ uploadUrl: string; publicUrl: string; key: string }> {
  const R2_ACCESS_KEY_ID = Deno.env.get('R2_ACCESS_KEY_ID')
  const R2_SECRET_ACCESS_KEY = Deno.env.get('R2_SECRET_ACCESS_KEY')
  const R2_ENDPOINT = Deno.env.get('R2_ENDPOINT')
  const R2_BUCKET = Deno.env.get('R2_BUCKET') || 'carroeciamotors-imagens'

  if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_ENDPOINT) {
    throw new Error('R2 credentials not configured')
  }

  const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9._\-/]/g, '_')
  const key = `${pasta}/${Date.now()}_${sanitizedFileName}`

  const s3Client = new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  })

  const command = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    ContentType: fileType,
  })

  const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 600 })
  return { uploadUrl, publicUrl: `${R2_PUBLIC_BASE}/${key}`, key }
}
