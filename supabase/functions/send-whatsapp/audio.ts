// Áudio gravado pela equipe no chat de Conversas (18/12/2026, pedido da Adriana).
// Fica dentro da pasta da função de propósito: mexer aqui redeploya só `send-whatsapp`.
// Meta: mensagem de VOZ só com OGG/OPUS mono ("voice": true); MP4/AAC vai como áudio comum.
// developers.facebook.com/documentation/business-messaging/whatsapp/messages/audio-messages

export const LIMITE_AUDIO_BYTES = 16 * 1024 * 1024
export const TIPOS_AUDIO_EQUIPE: Record<string, { ext: string; voz: boolean }> = {
  'audio/ogg': { ext: 'ogg', voz: true },
  'audio/mp4': { ext: 'm4a', voz: false },
}

export function base64ParaBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

// O conteúdo tem que bater com o tipo declarado (primeiros bytes).
export function audioConfere(mime: string, b: Uint8Array): boolean {
  if (mime === 'audio/ogg') {
    if (!(b.length > 36 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53))
      return false
    return new TextDecoder().decode(b.subarray(0, 64)).includes('OpusHead')
  }
  if (mime === 'audio/mp4') {
    return b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 // "ftyp"
  }
  return false
}

// Sobe o arquivo direto na Meta (POST /{phone-number-id}/media) e devolve o id da mídia.
// Assim o áudio não precisa de endereço público em lugar nenhum.
export async function subirAudioNaMeta(
  waToken: string,
  waPhoneId: string,
  bytes: Uint8Array,
  mime: string,
  ext: string,
): Promise<{ id: string } | { erro: unknown }> {
  const form = new FormData()
  form.append('messaging_product', 'whatsapp')
  form.append('type', mime)
  form.append('file', new Blob([bytes.slice()], { type: mime }), `audio.${ext}`)
  const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${waToken}` },
    body: form,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.id) return { erro: data ?? { status: res.status } }
  return { id: String(data.id) }
}
