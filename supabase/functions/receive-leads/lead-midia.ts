// Documentos e fotos que o cliente manda pelo WhatsApp (12/12/2026, pedido da Adriana).
// Ficam no bucket PRIVADO `leads-documentos`, em `<lead_id>/<arquivo>`; só quem enxerga o lead lê o
// arquivo (policy em storage.objects). O painel gera um link temporário na hora de abrir.
// Fica dentro da pasta da função de propósito: mexer aqui redeploya só `receive-leads`, não as 56 funções.

export const LIMITE_BYTES = 20 * 1024 * 1024

// Tipos aceitos: pdf, jpg, jpeg, png, doc, docx.
const TIPOS: Record<string, { ext: string; rotulo: string }> = {
  'application/pdf': { ext: 'pdf', rotulo: 'PDF' },
  'image/jpeg': { ext: 'jpg', rotulo: 'Foto JPG' },
  'image/png': { ext: 'png', rotulo: 'Foto PNG' },
  'application/msword': { ext: 'doc', rotulo: 'Word' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    rotulo: 'Word',
  },
}

// 18/12/2026: áudio do cliente também fica guardado (a equipe ouve no chat). Só entra quando quem
// chama pede (aceitarAudio): documento com tipo de áudio continua recusado como documento.
const TIPOS_AUDIO: Record<string, { ext: string; rotulo: string }> = {
  'audio/ogg': { ext: 'ogg', rotulo: 'Áudio' },
  'audio/mpeg': { ext: 'mp3', rotulo: 'Áudio' },
  'audio/mp4': { ext: 'm4a', rotulo: 'Áudio' },
  'audio/aac': { ext: 'aac', rotulo: 'Áudio' },
  'audio/amr': { ext: 'amr', rotulo: 'Áudio' },
}

export function tipoAudioAceito(mime: string | null | undefined): boolean {
  return !!mime && mime.split(';')[0].trim().toLowerCase() in TIPOS_AUDIO
}

export function tipoAceito(mime: string | null | undefined): boolean {
  return !!mime && mime.split(';')[0].trim().toLowerCase() in TIPOS
}

function mimeLimpo(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase()
}

// Confere os primeiros bytes: o tipo declarado pelo WhatsApp tem que bater com o conteúdo real.
export function assinaturaConfere(mime: string, bytes: Uint8Array): boolean {
  const m = mimeLimpo(mime)
  const b = bytes
  if (m === 'application/pdf')
    return b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46
  if (m === 'image/jpeg') return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  if (m === 'image/png')
    return b.length > 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  if (m.endsWith('wordprocessingml.document')) return b.length > 4 && b[0] === 0x50 && b[1] === 0x4b // zip "PK"
  if (m === 'application/msword')
    return b.length > 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0
  if (m === 'audio/ogg')
    return b.length > 4 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53 // "OggS"
  if (m === 'audio/mpeg')
    return (
      b.length > 3 &&
      ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) ||
        (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))
    )
  if (m === 'audio/mp4')
    return b.length > 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70
  if (m === 'audio/aac') return b.length > 2 && b[0] === 0xff && (b[1] & 0xf6) === 0xf0
  if (m === 'audio/amr')
    return b.length > 5 && new TextDecoder().decode(b.subarray(0, 5)) === '#!AMR'
  return false
}

// Nome para mostrar: sem separadores de caminho nem o "|" que usamos como divisor do marcador.
export function nomeParaExibir(nome: string | null | undefined, ext: string): string {
  const base = (nome || '')
    .replace(/[\\/|\n\r]+/g, ' ')
    .trim()
    .slice(0, 80)
  return base || `arquivo.${ext}`
}

// Marcador gravado em conversation_history.message_text e lido pelo painel (src/lib/lead-arquivo.ts):
// "[ARQUIVO]<caminho>|<nome>|<mime>|<bytes>" e, opcionalmente, a legenda em outra linha.
export function montarMarcador(
  caminho: string,
  nome: string,
  mime: string,
  bytes: number,
  legenda?: string,
): string {
  return `[ARQUIVO]${caminho}|${nome}|${mimeLimpo(mime)}|${bytes}${legenda ? '\n' + legenda : ''}`
}

export type ResultadoMidia =
  | { ok: true; marcador: string; nome: string; caminho: string }
  | { ok: false; motivo: string }

// deno-lint-ignore no-explicit-any
type Supabase = any

export async function salvarMidiaPrivada(
  supabase: Supabase,
  leadId: string,
  mediaId: string,
  nomeOriginal: string | null | undefined,
  legenda: string | undefined,
  aceitarAudio = false,
): Promise<ResultadoMidia> {
  try {
    const waToken = Deno.env.get('WHATSAPP_TOKEN')
    if (!waToken) return { ok: false, motivo: 'sem_token' }

    const metaRes = await fetch(`https://graph.facebook.com/v20.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${waToken}` },
    })
    if (!metaRes.ok) return { ok: false, motivo: `meta_${metaRes.status}` }
    const meta = await metaRes.json()
    if (!meta.url) return { ok: false, motivo: 'sem_url' }

    const mime = mimeLimpo(String(meta.mime_type || ''))
    const ehAudio = aceitarAudio && mime in TIPOS_AUDIO
    if (!ehAudio && !tipoAceito(mime)) return { ok: false, motivo: 'tipo_nao_aceito' }
    if (Number(meta.file_size) > LIMITE_BYTES) return { ok: false, motivo: 'grande_demais' }

    const arq = await fetch(meta.url, { headers: { Authorization: `Bearer ${waToken}` } })
    if (!arq.ok) return { ok: false, motivo: `download_${arq.status}` }
    const bytes = new Uint8Array(await arq.arrayBuffer())
    if (bytes.length > LIMITE_BYTES) return { ok: false, motivo: 'grande_demais' }
    if (!assinaturaConfere(mime, bytes)) return { ok: false, motivo: 'conteudo_nao_confere' }

    const { ext } = ehAudio ? TIPOS_AUDIO[mime] : TIPOS[mime]
    const caminho = `${leadId}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`
    const { error } = await supabase.storage
      .from('leads-documentos')
      .upload(caminho, bytes, { contentType: mime, upsert: false })
    if (error) return { ok: false, motivo: 'falha_ao_gravar' }

    const nome = nomeParaExibir(nomeOriginal, ext)
    return {
      ok: true,
      marcador: montarMarcador(caminho, nome, mime, bytes.length, legenda),
      nome,
      caminho,
    }
  } catch (e) {
    console.error('Falha ao salvar mídia do cliente:', e)
    return { ok: false, motivo: 'erro_inesperado' }
  }
}
