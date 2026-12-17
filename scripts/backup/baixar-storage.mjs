// Backup diário (17/12/2026): baixa TODOS os arquivos do Supabase Storage
// (contratos, documentos, propostas etc.) para uma pasta local, que depois é
// criptografada junto com o banco. Roda só no robô do GitHub (backup-diario.yml).
//
// Repositório público: este script NUNCA imprime nome de arquivo nem de pasta
// (nomes podem ter nome de cliente). Só imprime contagens.
//
// Uso: node scripts/backup/baixar-storage.mjs <pasta-destino>
// Precisa de SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const URL_BASE = process.env.SUPABASE_URL
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY
const DESTINO = process.argv[2]

if (!URL_BASE || !CHAVE || !DESTINO) {
  console.error('Faltam SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ou a pasta de destino.')
  process.exit(1)
}

// Chave nova (sb_secret_...) vai só no apikey; a antiga (JWT) também no Authorization.
const cabecalho = CHAVE.startsWith('eyJ')
  ? { Authorization: `Bearer ${CHAVE}`, apikey: CHAVE }
  : { apikey: CHAVE }

async function api(caminho, opcoes = {}) {
  const resp = await fetch(`${URL_BASE}/storage/v1/${caminho}`, {
    ...opcoes,
    headers: { ...cabecalho, ...(opcoes.headers ?? {}) },
  })
  if (!resp.ok) throw new Error(`Storage respondeu HTTP ${resp.status}`)
  return resp
}

async function listar(bucket, prefixo) {
  const itens = []
  for (let offset = 0; ; offset += 1000) {
    const resp = await api(`object/list/${encodeURIComponent(bucket)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: prefixo, limit: 1000, offset }),
    })
    const pagina = await resp.json()
    itens.push(...pagina)
    if (pagina.length < 1000) break
  }
  const arquivos = []
  for (const item of itens) {
    const caminho = prefixo ? `${prefixo}/${item.name}` : item.name
    // Pasta: id nulo. Desce nela.
    if (item.id === null) arquivos.push(...(await listar(bucket, caminho)))
    else arquivos.push(caminho)
  }
  return arquivos
}

function seguro(parte) {
  // Impede caminho saindo da pasta de destino.
  return parte
    .split('/')
    .filter((p) => p && p !== '.' && p !== '..')
    .join('/')
}

const buckets = await (await api('bucket')).json()
let total = 0
let bytes = 0
for (const bucket of buckets) {
  const arquivos = await listar(bucket.id, '')
  for (const caminho of arquivos) {
    const codificado = caminho.split('/').map(encodeURIComponent).join('/')
    const resp = await api(`object/${encodeURIComponent(bucket.id)}/${codificado}`)
    const conteudo = Buffer.from(await resp.arrayBuffer())
    const alvo = join(DESTINO, seguro(bucket.id), seguro(caminho))
    await mkdir(dirname(alvo), { recursive: true })
    await writeFile(alvo, conteudo)
    total += 1
    bytes += conteudo.length
  }
}

console.log(
  `Storage: ${buckets.length} pastas, ${total} arquivos, ${(bytes / 1048576).toFixed(1)} MB`,
)
// Saída para o próximo passo do workflow.
if (process.env.GITHUB_OUTPUT) {
  await writeFile(process.env.GITHUB_OUTPUT, `arquivos=${total}\n`, { flag: 'a' })
}
