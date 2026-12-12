// Arquivo que o cliente mandou pelo WhatsApp (receive-leads grava o marcador abaixo em
// conversation_history.message_text). O arquivo fica no bucket PRIVADO `leads-documentos`.
//   "[ARQUIVO]<caminho>|<nome>|<mime>|<bytes>"  (+ legenda opcional numa linha depois)
export interface ArquivoDoLead {
  caminho: string
  nome: string
  mime: string
  bytes: number
  legenda: string
}

const PREFIXO = '[ARQUIVO]'

export function lerMarcadorArquivo(texto: string | null | undefined): ArquivoDoLead | null {
  if (!texto || !texto.startsWith(PREFIXO)) return null
  const [primeira, ...resto] = texto.slice(PREFIXO.length).split('\n')
  const partes = primeira.split('|')
  if (partes.length < 4) return null
  const [caminho, nome, mime, bytes] = partes
  // O caminho tem que ser "<uuid do lead>/<arquivo>": nunca confia em outro formato.
  if (!/^[0-9a-f-]{36}\/[\w.-]+$/i.test(caminho)) return null
  return { caminho, nome, mime, bytes: Number(bytes) || 0, legenda: resto.join('\n').trim() }
}

export function ehImagem(mime: string): boolean {
  return mime === 'image/jpeg' || mime === 'image/png'
}

export function rotuloDoTipo(mime: string): string {
  if (mime === 'application/pdf') return 'PDF'
  if (mime === 'image/jpeg') return 'Foto JPG'
  if (mime === 'image/png') return 'Foto PNG'
  if (mime.includes('word')) return 'Word'
  return 'Arquivo'
}

export function tamanhoLegivel(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}
