// Criativo "Vitrine Carro e Cia" (15/12/2026): Feed 4:5 e Stories 9:16.
// Reproduz o "Modelo 01 · Cabeçalho dividido" que a Adriana montou no Magnific/Codex em
// 13/12/2026 (medidas tiradas do plano de páginas daquele trabalho), mas desenhado aqui no
// navegador com os dados do cadastro no momento da geração. Assim o preço gravado na arte é
// sempre o do dia, e a arte vai para o R2 e para a fila de aprovação como as demais.
//
// Diferenças em relação ao arquivo do Magnific (decisões a confirmar no PR):
// - Aviso do rodapé: usa o texto aprovado em 07/11 (AVISO_RODAPE_CRIATIVO), não a frase do Magnific.
// - Selo "Cautelar Aprovada": mantido no canto da foto principal (regra de 03/11).
// - Rodapé com "Chame no WhatsApp" e o número da Clara visível (pedido de 27/11).
// - Stories: o cabeçalho começa em 250 px (área segura do Instagram, igual ao Padrão) e tudo
//   termina antes dos 340 px de baixo, que ficam livres para o adesivo de link.
// - Logo: a oficial (branca e vermelha) com o branco trocado por quase-preto, porque aqui ela
//   fica sobre a faixa clara. Não depende de um segundo arquivo de logo.
// O 1:1 continua no Padrão (criativo-padrao.ts), que é o usado em tráfego pago.

import type { DadosCriativoPadrao } from '@/lib/criativo-padrao'

export type FormatoVitrine = '4:5' | '9:16'

export const MODELO_VITRINE_SLUG = 'criativo_vitrine_carro_e_cia'

// Número da Clara (atendimento geral do site), como aparece escrito na arte.
// O mesmo número é o padrão de getWhatsAppLink (src/lib/whatsapp.ts).
export const WHATSAPP_CLARA_EXIBICAO = '(34) 99738-4177'
export const CTA_WHATSAPP = 'Chame no WhatsApp'

const COR = {
  fundo: '#101011',
  faixaClara: '#FAFAFA',
  vermelho: '#E3322A',
  rotulo: '#FF706A',
  branco: '#FFFFFF',
  cinzaTexto: '#CAC9CC',
  borda: '#5C5D63',
  card: '#15161B',
  caixaPreco: '#08090B',
}

const BARLOW = "'Barlow', Arial, sans-serif"
const BARLOW_COND = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif"

// Medidas de cada formato. Feed: igual ao Magnific. Stories: mesmas peças, com a foto e o
// preço um pouco maiores, a partir da área segura de cima.
interface Medidas {
  w: number
  h: number
  topo: number
  fotoH: number
  precoH: number
  precoFonte: number
}

export const MEDIDAS_VITRINE: Record<FormatoVitrine, Medidas> = {
  '4:5': { w: 1080, h: 1350, topo: 43, fotoH: 635, precoH: 127, precoFonte: 82 },
  '9:16': { w: 1080, h: 1920, topo: 250, fotoH: 663, precoH: 147, precoFonte: 91 },
}

const MARGEM = 40
const LARGURA = 1000

export async function prepararFontesVitrine(): Promise<void> {
  try {
    const id = 'fonte-barlow-criativo'
    if (!document.getElementById(id)) {
      const link = document.createElement('link')
      link.id = id
      link.rel = 'stylesheet'
      link.href =
        'https://fonts.googleapis.com/css2?family=Barlow:wght@500;600;700;800&family=Barlow+Condensed:wght@800&display=swap'
      document.head.appendChild(link)
      await new Promise<void>((resolve) => {
        link.onload = () => resolve()
        link.onerror = () => resolve()
        setTimeout(resolve, 4000)
      })
    }
    await Promise.all([
      ...[500, 700, 800].map((peso) => document.fonts.load(`${peso} 40px Barlow`)),
      document.fonts.load(`800 40px 'Barlow Condensed'`),
    ])
  } catch {
    // segue com a fonte alternativa
  }
}

// Logo oficial (branca e vermelha) adaptada para fundo claro: o que é branco/cinza vira
// quase-preto; o vermelho fica como está.
export function logoParaFundoClaro(logo: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = logo.width
  c.height = logo.height
  const ctx = c.getContext('2d')
  if (!ctx) return logo
  ctx.drawImage(logo, 0, 0)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const p = img.data
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue
    const max = Math.max(p[i], p[i + 1], p[i + 2])
    const min = Math.min(p[i], p[i + 1], p[i + 2])
    if (max - min < 40) {
      p[i] = 17
      p[i + 1] = 17
      p[i + 2] = 17
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

function formatarPreco(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  })
}

// Diminui a fonte até o texto caber. Nunca corta nem usa reticências.
function ajustar(
  ctx: CanvasRenderingContext2D,
  texto: string,
  fonte: (t: number) => string,
  larguraMax: number,
  maximo: number,
  minimo: number,
): number {
  let t = maximo
  while (t > minimo) {
    ctx.font = fonte(t)
    if (ctx.measureText(texto).width <= larguraMax) return t
    t -= 1
  }
  ctx.font = fonte(minimo)
  return minimo
}

function poligono(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

// Faixa de baixo de cada foto que NUNCA entra no criativo (15/12/2026). Celulares com edição
// por IA (ex.: Galaxy AI) gravam "Conteúdo gerado por IA" no canto inferior esquerdo, por volta
// de 96% da altura. A Adriana confirmou que nas fotos do estoque a IA só mexeu no fundo ou na
// luz (o carro é real) e pediu que a marca não apareça na arte, como já fazia no Magnific.
// Cortar 8% de baixo tira a marca e só perde chão.
export const CORTE_BASE_FOTO = 0.08

// Foto na janela. Se a proporção da foto (já sem a faixa de baixo) for parecida com a da
// janela, preenche e corta só as bordas (como no Magnific). Se for muito diferente (foto em
// pé, panorâmica), mostra a foto inteira com as sobras preenchidas pela própria foto
// desfocada, para não cortar o carro.
function foto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = COR.card
  ctx.fillRect(x, y, w, h)
  if (img && img.width && img.height) {
    const iw = img.width
    const ih = Math.round(img.height * (1 - CORTE_BASE_FOTO))
    const desenhar = (dx: number, dy: number, dw: number, dh: number) =>
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh)
    const razao = iw / ih / (w / h)
    if (razao > 0.75 && razao < 1.34) {
      const esc = Math.max(w / iw, h / ih)
      desenhar(x + (w - iw * esc) / 2, y + (h - ih * esc) / 2, iw * esc, ih * esc)
    } else {
      if (typeof ctx.filter === 'string') {
        const esc = Math.max(w / iw, h / ih) * 1.15
        ctx.filter = 'blur(22px) brightness(0.5)'
        desenhar(x + (w - iw * esc) / 2, y + (h - ih * esc) / 2, iw * esc, ih * esc)
        ctx.filter = 'none'
      }
      const esc = Math.min(w / iw, h / ih)
      desenhar(x + (w - iw * esc) / 2, y + (h - ih * esc) / 2, iw * esc, ih * esc)
    }
  }
  ctx.restore()
  ctx.strokeStyle = COR.borda
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

// Cards da ficha: ano, km e câmbio. Se faltar algum, entra o combustível no lugar.
function cardsDaFicha(d: DadosCriativoPadrao, combustivel: string): [string, string][] {
  const ano = [d.anoFabricacao, d.anoModelo].filter(Boolean).join('/')
  const lista: [string, string][] = []
  if (ano) lista.push(['ANO / MODELO', ano])
  if (d.km) lista.push(['QUILOMETRAGEM', d.km])
  if (d.cambio) lista.push(['CÂMBIO', d.cambio])
  if (lista.length < 3 && combustivel) lista.push(['COMBUSTÍVEL', combustivel])
  return lista.slice(0, 3)
}

// `fotos[0]` = dianteira (principal); `fotos[1..3]` = traseira, painel e bancos.
// `logo` = logo oficial para fundo escuro já recortada (prepararLogo), ou null.
export function desenharCriativoVitrine(
  canvas: HTMLCanvasElement,
  formato: FormatoVitrine,
  fotos: HTMLImageElement[],
  logo: HTMLCanvasElement | null,
  d: DadosCriativoPadrao,
  selo: HTMLImageElement | null,
  aviso: string,
  combustivel = '',
) {
  const m = MEDIDAS_VITRINE[formato]
  canvas.width = m.w
  canvas.height = m.h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.textBaseline = 'top'

  ctx.fillStyle = COR.fundo
  ctx.fillRect(0, 0, m.w, m.h)

  // ---- Cabeçalho: faixa clara em diagonal com a logo + modelo e versão ----
  const top = m.topo
  ctx.fillStyle = COR.vermelho
  poligono(ctx, [
    [MARGEM, top],
    [MARGEM + 392, top],
    [MARGEM + 296, top + 116],
    [MARGEM, top + 116],
  ])
  ctx.fill()
  ctx.fillStyle = COR.faixaClara
  poligono(ctx, [
    [MARGEM, top],
    [MARGEM + 383, top],
    [MARGEM + 287, top + 114],
    [MARGEM, top + 114],
  ])
  ctx.fill()
  if (logo) {
    const escuro = logoParaFundoClaro(logo)
    const caixaW = 273
    const caixaH = 79
    const esc = Math.min(caixaW / escuro.width, caixaH / escuro.height)
    const lw = escuro.width * esc
    const lh = escuro.height * esc
    ctx.drawImage(escuro, MARGEM + 22 + (caixaW - lw) / 2, top + 19 + (caixaH - lh) / 2, lw, lh)
  }

  const tituloX = 452
  const tituloW = 577
  const titulo = [d.marca, d.modelo].filter(Boolean).join(' ')
  const versao = d.versao || d.linhaMotor
  ajustar(ctx, titulo, (t) => `800 ${t}px ${BARLOW}`, tituloW, 62, 34)
  ctx.fillStyle = COR.branco
  ctx.textAlign = 'left'
  ctx.fillText(titulo, tituloX, top + 8)
  if (versao) {
    ajustar(ctx, versao, (t) => `500 ${t}px ${BARLOW}`, tituloW, 32, 18)
    ctx.fillStyle = COR.cinzaTexto
    ctx.fillText(versao, tituloX, top + 85)
  }

  // ---- Foto principal ----
  const fotoY = top + 138
  foto(ctx, fotos[0], MARGEM, fotoY, LARGURA, m.fotoH)
  if (selo) {
    const s = 130
    ctx.drawImage(selo, MARGEM + LARGURA - s - 16, fotoY + 16, s, s)
  }

  // ---- Linha de miniaturas + ficha ----
  const linhaY = fotoY + m.fotoH + 20
  const miniW = 221
  const miniH = 191
  for (let i = 0; i < 3; i++) {
    foto(ctx, fotos[i + 1], MARGEM + i * 230, linhaY, miniW, miniH)
  }
  const cardX = 742
  const cardW = 298
  const cardH = 59
  cardsDaFicha(d, combustivel).forEach(([rotulo, valor], i) => {
    const y = linhaY + i * (cardH + 6)
    ctx.fillStyle = COR.card
    ctx.fillRect(cardX, y, cardW, cardH)
    ctx.strokeStyle = COR.borda
    ctx.lineWidth = 1
    ctx.strokeRect(cardX + 0.5, y + 0.5, cardW - 1, cardH - 1)
    ctx.textAlign = 'left'
    ctx.font = `800 17px ${BARLOW}`
    ctx.fillStyle = COR.rotulo
    ctx.fillText(rotulo, cardX + 14, y + 6)
    ajustar(ctx, valor, (t) => `700 ${t}px ${BARLOW}`, cardW - 28, 27, 16)
    ctx.fillStyle = COR.branco
    ctx.fillText(valor, cardX + 14, y + 26)
  })

  // ---- Preço em faixa diagonal ----
  const precoY = linhaY + miniH + 27
  const ph = m.precoH
  const inclina = Math.round(ph * 0.44)
  ctx.fillStyle = COR.vermelho
  poligono(ctx, [
    [MARGEM + inclina, precoY],
    [MARGEM + LARGURA, precoY],
    [MARGEM + LARGURA - inclina, precoY + ph],
    [MARGEM, precoY + ph],
  ])
  ctx.fill()
  ctx.fillStyle = COR.caixaPreco
  poligono(ctx, [
    [MARGEM + inclina + 2, precoY + 3],
    [MARGEM + LARGURA - 6, precoY + 3],
    [MARGEM + LARGURA - inclina - 2, precoY + ph - 3],
    [MARGEM + 6, precoY + ph - 3],
  ])
  ctx.fill()
  ctx.textBaseline = 'middle'
  const meioPreco = precoY + ph / 2
  if (d.precoVenda > 0) {
    const preco = formatarPreco(d.precoVenda)
    ajustar(ctx, preco, (t) => `800 ${t}px ${BARLOW_COND}`, 640, m.precoFonte, 40)
    ctx.fillStyle = COR.branco
    ctx.textAlign = 'center'
    ctx.fillText(preco, MARGEM + 367, meioPreco + 3)
    ctx.font = `800 22px ${BARLOW}`
    ctx.fillStyle = COR.rotulo
    ctx.fillText('PREÇO DE VENDA', MARGEM + 835, meioPreco)
  } else {
    // Sem preço cadastrado: nada é inventado, a faixa chama para o WhatsApp.
    ajustar(ctx, 'CONSULTE O VALOR', (t) => `800 ${t}px ${BARLOW_COND}`, 800, 70, 30)
    ctx.fillStyle = COR.branco
    ctx.textAlign = 'center'
    ctx.fillText('CONSULTE O VALOR', MARGEM + LARGURA / 2, meioPreco + 3)
  }

  // ---- Rodapé: botão do WhatsApp com o número + aviso ----
  const ctaY = precoY + ph + 24
  const ctaH = 48
  const ctaTexto = `${CTA_WHATSAPP}  ${WHATSAPP_CLARA_EXIBICAO}`
  ctx.font = `800 27px ${BARLOW}`
  const ctaW = Math.min(LARGURA, ctx.measureText(ctaTexto).width + 56)
  const ctaX = (m.w - ctaW) / 2
  ctx.fillStyle = COR.caixaPreco
  ctx.fillRect(ctaX, ctaY, ctaW, ctaH)
  ctx.strokeStyle = COR.vermelho
  ctx.lineWidth = 2
  ctx.strokeRect(ctaX + 1, ctaY + 1, ctaW - 2, ctaH - 2)
  ctx.fillStyle = COR.branco
  ctx.textAlign = 'center'
  ctx.fillText(ctaTexto, m.w / 2, ctaY + ctaH / 2 + 1)

  if (aviso) {
    ajustar(ctx, aviso, (t) => `500 ${t}px ${BARLOW}`, 984, 25, 16)
    ctx.fillStyle = COR.cinzaTexto
    ctx.fillText(aviso, m.w / 2, ctaY + ctaH + 30)
  }
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
}
