// Fotos .HEIC já gravadas no cadastro do veículo (veiculos.fotos).
// 18/12/2026 (Dryka): o "Sync Drive" copia a foto do Google Drive do jeito que está; foto de
// iPhone chega em HEIC e Chrome, Edge, Firefox e Android não mostram HEIC (só o Safari 17+,
// caniuse.com/heif). A Edge Function não tem como decodificar HEIC, então a conversão é feita
// AQUI, no navegador da equipe, com o mesmo conversor do chat (heic-to-jpeg.ts):
// baixa o HEIC do R2 (CORS do bucket libera GET do painel), converte para JPEG de até 1920 px,
// sobe o JPEG para o R2 e troca o endereço na MESMA posição da lista (a capa continua capa).
// O arquivo HEIC original NÃO é apagado do R2 (fica como cópia de segurança).
// O JPEG mantém o nome original (IMG_9403.HEIC → IMG_9403.jpg): o sync-google-drive usa esse
// nome para saber que a foto do Drive já está no cadastro e não baixá-la de novo.
import { converterHeicParaJpeg } from '@/lib/heic-to-jpeg'
import { uploadToR2 } from '@/lib/r2-upload'

export function urlEhHeic(url: string): boolean {
  return /\.(heic|heif)(\?.*)?$/i.test(url || '')
}

export interface ResultadoConversao {
  fotos: string[]
  convertidas: number
  falhas: number
}

export async function converterFotosHeicDaLista(
  fotos: string[],
  aoAvancar?: (feitas: number, total: number) => void,
): Promise<ResultadoConversao> {
  const novas = [...fotos]
  const indices = fotos.map((u, i) => (urlEhHeic(u) ? i : -1)).filter((i) => i >= 0)
  let convertidas = 0
  let falhas = 0

  for (const [n, i] of indices.entries()) {
    const url = fotos[i]
    try {
      const resp = await fetch(url, { mode: 'cors', cache: 'no-store' })
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const blob = await resp.blob()
      const caminho = new URL(url).pathname.replace(/^\/+/, '')
      const nomeArquivo = caminho.split('/').pop() || `foto_${i}.heic`
      const pasta = caminho.split('/').slice(-2, -1)[0] || 'veiculo'
      const heic = new File([blob], nomeArquivo, { type: 'image/heic' })
      const jpeg = await converterHeicParaJpeg(heic)
      const { publicUrl } = await uploadToR2(jpeg, `${pasta}/${jpeg.name}`, 'image/jpeg', 'media')
      novas[i] = publicUrl
      convertidas++
    } catch (e) {
      console.error('Falha ao converter foto HEIC', url, e)
      falhas++
    }
    aoAvancar?.(n + 1, indices.length)
  }

  return { fotos: novas, convertidas, falhas }
}
