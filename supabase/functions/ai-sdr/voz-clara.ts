// Resposta da IA em ÁUDIO (voz clonada na ElevenLabs). Existe desde 26/08/2026; em 18/12/2026
// (pedido da Adriana) passou a chegar como MENSAGEM DE VOZ de verdade: OGG/OPUS + "voice": true,
// com o microfone e a transcrição do próprio WhatsApp. Antes ia MP3, que aparece como arquivo de
// música (um cliente respondeu em 16/12 que "esse áudio de vocês não aparece").
// Fica na pasta do ai-sdr (não em _shared) para o deploy afetar só esta função.

export type Preferencia = 'audio' | 'texto' | null

// Decide se a resposta vai em áudio. A preferência dita pelo cliente vence; sem ela, segue o
// formato da mensagem dele (mandou áudio, recebe áudio).
export function responderEmAudio(preferencia: Preferencia, clienteMandouAudio: boolean): boolean {
  if (preferencia === 'texto') return false
  if (preferencia === 'audio') return true
  return clienteMandouAudio
}

export function preferenciaValida(v: unknown): Preferencia {
  return v === 'audio' || v === 'texto' ? v : null
}

export function ehOggOpus(b: Uint8Array): boolean {
  if (b.length < 36) return false
  if (!(b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53)) return false
  return new TextDecoder().decode(b.subarray(0, 64)).includes('OpusHead')
}

export interface VozGerada {
  bytes: Uint8Array
  mime: 'audio/ogg' | 'audio/mpeg'
  voz: boolean
}

async function pedirElevenLabs(texto: string, formato: string): Promise<Uint8Array | null> {
  const apiKey = Deno.env.get('ELEVENLABS_API_KEY')
  const voiceId = Deno.env.get('ELEVENLABS_VOICE_ID')
  if (!apiKey || !voiceId) return null
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=${formato}`,
      {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: texto, model_id: 'eleven_multilingual_v2' }),
      },
    )
    if (!res.ok) {
      console.error(`ElevenLabs TTS (${formato}) falhou:`, res.status, await res.text())
      return null
    }
    return new Uint8Array(await res.arrayBuffer())
  } catch (err) {
    console.error(`Erro ao gerar áudio na ElevenLabs (${formato}):`, err)
    return null
  }
}

// Tenta OPUS (vira mensagem de voz). Se a ElevenLabs não devolver um OGG/OPUS válido, cai para o
// MP3 de antes (áudio comum). Nunca lança erro: null = quem chama manda texto.
export async function gerarVozClara(texto: string): Promise<VozGerada | null> {
  const opus = await pedirElevenLabs(texto, 'opus_48000_32')
  if (opus && ehOggOpus(opus)) return { bytes: opus, mime: 'audio/ogg', voz: true }
  if (opus) console.error('ElevenLabs não devolveu OGG/OPUS; usando MP3.')
  const mp3 = await pedirElevenLabs(texto, 'mp3_44100_128')
  return mp3 ? { bytes: mp3, mime: 'audio/mpeg', voz: false } : null
}

// Sobe o áudio na Meta (sem endereço público) e manda. Devolve o wamid ou null.
export async function enviarVozWhatsApp(
  waToken: string,
  waPhoneId: string,
  para: string,
  voz: VozGerada,
): Promise<string | null> {
  const form = new FormData()
  form.append('messaging_product', 'whatsapp')
  form.append('type', voz.mime)
  form.append(
    'file',
    new Blob([voz.bytes.slice()], { type: voz.mime }),
    voz.mime === 'audio/ogg' ? 'resposta.ogg' : 'resposta.mp3',
  )
  const subida = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${waToken}` },
    body: form,
  })
  const midia = await subida.json().catch(() => null)
  if (!subida.ok || !midia?.id) {
    console.error('Meta recusou a subida do áudio da IA:', JSON.stringify(midia))
    return null
  }
  const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: para,
      type: 'audio',
      audio: voz.voz ? { id: midia.id, voice: true } : { id: midia.id },
    }),
  })
  if (!res.ok) {
    console.error('WhatsApp recusou o áudio da IA:', await res.text())
    return null
  }
  return (await res.json().catch(() => null))?.messages?.[0]?.id ?? null
}

// Ferramenta da IA: o cliente pediu para receber em áudio ou em texto.
export const DEFINIR_PREFERENCIA_RESPOSTA = {
  name: 'definir_preferencia_resposta',
  description:
    'Gravar como o cliente prefere receber as respostas: "audio" quando ele pedir para você mandar áudio/falar por áudio; "texto" quando ele pedir mensagem escrita ou disser que não consegue ouvir ou abrir áudio. Não chame só porque ele mandou um áudio.',
  parameters: {
    type: 'OBJECT',
    properties: {
      preferencia: {
        type: 'STRING',
        enum: ['audio', 'texto'],
        description: 'audio ou texto, como o cliente pediu',
      },
    },
    required: ['preferencia'],
  },
}
