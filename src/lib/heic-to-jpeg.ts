// Fotos .heic/.heif (padrão da câmera do iPhone) no botão "Enviar imagem" do chat.
// 16/12/2026 (pedido da Dryka): a equipe precisa mandar HEIC ao cliente.
// A API do WhatsApp (Meta) só aceita imagem JPEG ou PNG de até 5 MB, e o Chrome/Edge
// não mostram HEIC na conversa — então a foto é convertida para JPEG AQUI, no navegador,
// antes de subir para o R2. Nada sai do computador para converter.
// A biblioteca (heic-to, ~3 MB) só é baixada quando alguém escolhe um HEIC (import dinâmico).
// A heic-to converte num worker criado de um blob: por isso public/_headers ganhou
// "worker-src 'self' blob:" na CSP (sem isso a conversão falha no site publicado; testado em 16/12/2026).
// Licença da heic-to: LGPL-3.0 (usada sem modificação, num arquivo separado do bundle).
import { resizeImage } from '@/lib/image-resize'

export const ACCEPT_IMAGEM_COM_HEIC = 'image/*,.heic,.heif,image/heic,image/heif'

export function ehHeic(file: File): boolean {
  const tipo = (file.type || '').toLowerCase()
  if (tipo === 'image/heic' || tipo === 'image/heif') return true
  // No Windows o navegador costuma mandar o arquivo HEIC com type vazio.
  return /\.(heic|heif)$/i.test(file.name)
}

// Devolve um File JPEG pronto para envio. Arquivos que não são HEIC voltam como vieram.
export async function converterHeicParaJpeg(file: File): Promise<File> {
  if (!ehHeic(file)) return file

  const { heicTo } = await import('heic-to')
  let jpeg: Blob
  try {
    jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
  } catch {
    throw new Error('Não foi possível converter a foto HEIC. Tente outra foto ou envie em JPG.')
  }

  const nome = file.name.replace(/\.(heic|heif)$/i, '') + '.jpg'
  const convertido = new File([jpeg], nome, { type: 'image/jpeg' })
  // Foto do iPhone tem 4032 px; reduz o lado maior (mesma regra do cadastro) para
  // ficar bem abaixo do limite de 5 MB da Meta.
  const reduzido = await resizeImage(convertido)
  return reduzido instanceof File ? reduzido : new File([reduzido], nome, { type: 'image/jpeg' })
}

// Cadastro do estoque (18/12/2026, caso do Compass com 20 fotos .HEIC): os botões de
// enviar fotos convertem os HEIC da lista antes de reduzir e subir. Os outros voltam iguais.
export async function converterHeicsParaJpeg(files: File[]): Promise<File[]> {
  const saida: File[] = []
  for (const f of files) saida.push(await converterHeicParaJpeg(f))
  return saida
}
