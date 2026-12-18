// Áudio gravado no chat de Conversas (18/12/2026, pedido da Adriana): vira MENSAGEM DE VOZ no
// WhatsApp do cliente. A Meta só mostra o microfone (e a transcrição) para arquivo OGG com o
// codec OPUS, mono (developers.facebook.com/documentation/business-messaging/whatsapp/messages/audio-messages).
// Chrome, Edge e Android gravam OPUS dentro de WebM: aqui o mesmo áudio é só "trocado de caixa"
// (WebM -> OGG), sem recodificar. Funções puras, sem dependência: testadas com ffprobe/ffmpeg.

// ---------- leitura do WebM (EBML) ----------

const ID_SEGMENT = 0x18538067
const ID_CLUSTER = 0x1f43b675
const ID_TRACKS = 0x1654ae6b
const ID_TRACK_ENTRY = 0xae
const ID_BLOCK_GROUP = 0xa0
const ID_AUDIO = 0xe1
const ID_CODEC_PRIVATE = 0x63a2
const ID_CODEC_ID = 0x86
const ID_SIMPLE_BLOCK = 0xa3
const ID_BLOCK = 0xa1
const ID_CHANNELS = 0x9f

// Elementos "caixa": entramos neles em vez de pular (vale também para tamanho desconhecido).
const CONTAINERS = new Set([
  ID_SEGMENT,
  ID_CLUSTER,
  ID_TRACKS,
  ID_TRACK_ENTRY,
  ID_BLOCK_GROUP,
  ID_AUDIO,
])

function lerId(b: Uint8Array, p: number): { valor: number; tam: number } | null {
  const primeiro = b[p]
  if (primeiro === undefined) return null
  let tam = 1
  let mascara = 0x80
  while (tam <= 4 && !(primeiro & mascara)) {
    mascara >>= 1
    tam++
  }
  if (tam > 4 || p + tam > b.length) return null
  let valor = 0
  for (let i = 0; i < tam; i++) valor = valor * 256 + b[p + i]
  return { valor, tam }
}

function lerTamanho(
  b: Uint8Array,
  p: number,
): { valor: number; tam: number; desconhecido: boolean } | null {
  const primeiro = b[p]
  if (primeiro === undefined) return null
  let tam = 1
  let mascara = 0x80
  while (tam <= 8 && !(primeiro & mascara)) {
    mascara >>= 1
    tam++
  }
  if (tam > 8 || p + tam > b.length) return null
  let valor = primeiro & (mascara - 1)
  let todosUm = valor === mascara - 1
  for (let i = 1; i < tam; i++) {
    valor = valor * 256 + b[p + i]
    if (b[p + i] !== 0xff) todosUm = false
  }
  return { valor, tam, desconhecido: todosUm }
}

export interface WebmOpus {
  pacotes: Uint8Array[]
  cabecalhoOpus: Uint8Array | null
  canais: number
}

export function lerWebmOpus(b: Uint8Array): WebmOpus {
  const pacotes: Uint8Array[] = []
  let cabecalhoOpus: Uint8Array | null = null
  let codec = ''
  let canais = 1
  let p = 0
  while (p < b.length) {
    const id = lerId(b, p)
    if (!id) break
    const tam = lerTamanho(b, p + id.tam)
    if (!tam) break
    const inicio = p + id.tam + tam.tam
    if (CONTAINERS.has(id.valor)) {
      p = inicio
      continue
    }
    if (tam.desconhecido) break
    const fim = Math.min(inicio + tam.valor, b.length)
    const dados = b.subarray(inicio, fim)
    if (id.valor === ID_CODEC_ID) codec = new TextDecoder().decode(dados)
    else if (id.valor === ID_CODEC_PRIVATE) cabecalhoOpus = dados.slice()
    else if (id.valor === ID_CHANNELS) canais = dados[0] || 1
    else if (id.valor === ID_SIMPLE_BLOCK || id.valor === ID_BLOCK) {
      const trilha = lerTamanho(dados, 0)
      if (trilha) {
        const flags = dados[trilha.tam + 2]
        if ((flags & 0x06) !== 0) throw new Error('webm_com_lacing')
        const quadro = dados.subarray(trilha.tam + 3)
        if (quadro.length > 0) pacotes.push(quadro.slice())
      }
    }
    p = fim
  }
  if (codec && codec !== 'A_OPUS') throw new Error('webm_sem_opus')
  return { pacotes, cabecalhoOpus, canais }
}

// ---------- escrita do OGG ----------

// Amostras (a 48 kHz) de um pacote Opus, pelo byte TOC (RFC 6716, seção 3.1).
export function amostrasDoPacote(pacote: Uint8Array): number {
  if (pacote.length === 0) return 0
  const toc = pacote[0]
  const config = toc >> 3
  let ms: number
  if (config < 12) ms = [10, 20, 40, 60][config % 4]
  else if (config < 16) ms = [10, 20][config % 2]
  else ms = [2.5, 5, 10, 20][config % 4]
  const c = toc & 3
  const quadros = c === 0 ? 1 : c === 3 ? (pacote[1] ?? 0) & 0x3f : 2
  return Math.round(quadros * ms * 48)
}

const TABELA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let r = i << 24
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1
    t[i] = r >>> 0
  }
  return t
})()

export function crcOgg(b: Uint8Array): number {
  let crc = 0
  for (let i = 0; i < b.length; i++)
    crc = ((crc << 8) ^ TABELA_CRC[((crc >>> 24) ^ b[i]) & 0xff]) >>> 0
  return crc >>> 0
}

function pagina(
  pacotes: Uint8Array[],
  granulo: number,
  serial: number,
  sequencia: number,
  tipo: number,
): Uint8Array {
  const lacing: number[] = []
  for (const pk of pacotes) {
    let n = pk.length
    while (n >= 255) {
      lacing.push(255)
      n -= 255
    }
    lacing.push(n)
  }
  const corpo = pacotes.reduce((s, pk) => s + pk.length, 0)
  const out = new Uint8Array(27 + lacing.length + corpo)
  const v = new DataView(out.buffer)
  out.set([0x4f, 0x67, 0x67, 0x53], 0) // "OggS"
  out[4] = 0
  out[5] = tipo
  v.setUint32(6, granulo % 0x100000000, true)
  v.setUint32(10, Math.floor(granulo / 0x100000000), true)
  v.setUint32(14, serial, true)
  v.setUint32(18, sequencia, true)
  out[26] = lacing.length
  out.set(lacing, 27)
  let p = 27 + lacing.length
  for (const pk of pacotes) {
    out.set(pk, p)
    p += pk.length
  }
  v.setUint32(22, crcOgg(out), true)
  return out
}

function cabecalhoPadrao(canais: number): Uint8Array {
  const h = new Uint8Array(19)
  h.set(new TextEncoder().encode('OpusHead'), 0)
  const v = new DataView(h.buffer)
  h[8] = 1
  h[9] = canais
  v.setUint16(10, 312, true) // pre-skip típico do libopus
  v.setUint32(12, 48000, true)
  return h
}

function etiquetas(): Uint8Array {
  const fornecedor = new TextEncoder().encode('carroecia-crm')
  const t = new Uint8Array(8 + 4 + fornecedor.length + 4)
  t.set(new TextEncoder().encode('OpusTags'), 0)
  new DataView(t.buffer).setUint32(8, fornecedor.length, true)
  t.set(fornecedor, 12)
  return t
}

// Pacotes Opus -> arquivo OGG/OPUS. Cada página leva no máximo 255 segmentos.
export function montarOggOpus(
  pacotes: Uint8Array[],
  cabecalhoOpus: Uint8Array | null,
  canais = 1,
  serial = 0x43415243,
): Uint8Array {
  const cab =
    cabecalhoOpus &&
    cabecalhoOpus.length >= 19 &&
    new TextDecoder().decode(cabecalhoOpus.subarray(0, 8)) === 'OpusHead'
      ? cabecalhoOpus
      : cabecalhoPadrao(canais)
  const paginas: Uint8Array[] = [
    pagina([cab], 0, serial, 0, 0x02),
    pagina([etiquetas()], 0, serial, 1, 0),
  ]
  let seq = 2
  let granulo = 0
  let lote: Uint8Array[] = []
  let segmentos = 0
  const fecharLote = (ultimo: boolean) => {
    paginas.push(pagina(lote, granulo, serial, seq++, ultimo ? 0x04 : 0))
    lote = []
    segmentos = 0
  }
  pacotes.forEach((pk, i) => {
    const seg = Math.floor(pk.length / 255) + 1
    if (segmentos + seg > 255 || lote.length >= 50) fecharLote(false)
    lote.push(pk)
    segmentos += seg
    granulo += amostrasDoPacote(pk)
    if (i === pacotes.length - 1) fecharLote(true)
  })
  const total = paginas.reduce((s, pg) => s + pg.length, 0)
  const out = new Uint8Array(total)
  let p = 0
  for (const pg of paginas) {
    out.set(pg, p)
    p += pg.length
  }
  return out
}

export function webmParaOgg(webm: Uint8Array): Uint8Array {
  const { pacotes, cabecalhoOpus, canais } = lerWebmOpus(webm)
  if (pacotes.length === 0) throw new Error('audio_vazio')
  return montarOggOpus(pacotes, cabecalhoOpus, canais)
}

export function ehOggOpus(b: Uint8Array): boolean {
  if (b.length < 36) return false
  if (!(b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53)) return false
  const inicio = new TextDecoder().decode(b.subarray(0, 64))
  return inicio.includes('OpusHead')
}

// ---------- gravação no navegador ----------

// Ordem de preferência: OGG direto (Firefox), WebM/OPUS (Chrome, Edge, Android, Safari novo),
// MP4/AAC (Safari antigo: vai como áudio comum, sem o microfone).
export function formatoDeGravacao(suporta: (tipo: string) => boolean): string | null {
  for (const tipo of ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4']) {
    if (suporta(tipo)) return tipo
  }
  return null
}

export interface AudioPronto {
  bytes: Uint8Array
  mime: 'audio/ogg' | 'audio/mp4'
  segundos: number
}

// Converte o que o MediaRecorder gravou no arquivo que vai para o WhatsApp.
export function prepararAudioGravado(
  bytes: Uint8Array,
  tipoGravado: string,
  segundos: number,
): AudioPronto {
  if (tipoGravado.startsWith('audio/ogg')) {
    if (!ehOggOpus(bytes)) throw new Error('ogg_invalido')
    return { bytes, mime: 'audio/ogg', segundos }
  }
  if (tipoGravado.startsWith('audio/webm'))
    return { bytes: webmParaOgg(bytes), mime: 'audio/ogg', segundos }
  if (tipoGravado.startsWith('audio/mp4')) return { bytes, mime: 'audio/mp4', segundos }
  throw new Error('formato_nao_suportado')
}

export function emBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(s)
}
