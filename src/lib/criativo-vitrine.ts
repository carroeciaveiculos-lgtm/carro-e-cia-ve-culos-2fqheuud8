// Criativo "Vitrine Carro e Cia" (15/12/2026): Feed 4:5 e Stories 9:16 nos 6 modelos que a
// Adriana montou no Magnific (arquivo "yikeUTcPW9"), desenhados aqui no navegador com os dados
// do cadastro no momento da geração. Assim o preço gravado na arte é sempre o do dia, e a arte
// vai para o R2 e para a fila de aprovação como as demais.
//
// - Medidas, cores e fontes: criativo-vitrine-modelos.ts (copiadas do Magnific bloco a bloco).
// - Os 6 modelos revezam entre os carros (pedido da Adriana, 15/12): o modelo sai da placa, então
//   o Feed e o Stories do mesmo carro usam o mesmo modelo e gerar de novo não troca o visual.
// - Ajuste de cor de cada foto (brilho, contraste, sombras, realces, temperatura, nitidez): os
//   mesmos valores do Magnific, aplicados aqui por aproximação (o canvas não tem os filtros do
//   Magnific; a conversão segue a mesma usada pelo Codex para renderizar fora do Magnific).
//
// Acréscimos ao Magnific (decisões já tomadas, ver PRs #154/#155):
// - Aviso do rodapé com o texto aprovado em 07/11 (AVISO_RODAPE_CRIATIVO) e, na mesma linha,
//   o botão "Chame no WhatsApp" com o número da Clara (pedido de 27/11).
// - Selo "Cautelar Aprovada" no canto da foto principal (regra de 03/11).
// - Os 8% de baixo de cada foto não entram na arte (marca "Conteúdo gerado por IA" do celular).
// - Logo: a oficial (branca e vermelha); onde o Magnific usa a versão para fundo claro, o branco
//   vira quase-preto por código.
// O 1:1 continua no Padrão (criativo-padrao.ts), que é o usado em tráfego pago.

import type { DadosCriativoPadrao } from '@/lib/criativo-padrao'
import { PAGINAS_VITRINE, type BlocoVitrine } from '@/lib/criativo-vitrine-modelos'

export type FormatoVitrine = '4:5' | '9:16'

export const TOTAL_MODELOS_VITRINE = 6
export const slugModeloVitrine = (modelo: number) => `criativo_vitrine_0${modelo}`

// Número da Clara (atendimento geral do site), como aparece escrito na arte.
// O mesmo número é o padrão de getWhatsAppLink (src/lib/whatsapp.ts).
export const WHATSAPP_CLARA_EXIBICAO = '(34) 99738-4177'
export const CTA_WHATSAPP = 'Chame no WhatsApp'

const VERMELHO = '#E3322A'
const CAIXA_ESCURA = '#08090B'
const CINZA_TEXTO = '#CAC9CC'
const BORDA_FOTO = '#5C5D63'

const BARLOW = "'Barlow', Arial, sans-serif"
const BARLOW_COND = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif"

// Revezamento: o mesmo carro sempre cai no mesmo modelo (1 a 6), carros diferentes se espalham.
export function modeloVitrineDoVeiculo(chave: string): number {
  let h = 2166136261
  for (const c of chave.toUpperCase()) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % TOTAL_MODELOS_VITRINE) + 1
}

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

const fonteDe = (b: BlocoVitrine, tam: number) =>
  `${b.peso ?? 700} ${tam}px ${b.cond ? BARLOW_COND : BARLOW}`

// Texto numa caixa do Magnific (altura de linha 1,2). Se não couber na largura, a fonte diminui
// (nunca corta nem usa reticências).
function texto(ctx: CanvasRenderingContext2D, b: BlocoVitrine, conteudo: string, cor?: string) {
  if (!conteudo) return
  let tam = b.tam ?? 27
  const minimo = Math.max(12, Math.round(tam * 0.55))
  ctx.font = fonteDe(b, tam)
  while (tam > minimo && ctx.measureText(conteudo).width > b.w) {
    tam -= 1
    ctx.font = fonteDe(b, tam)
  }
  const m = ctx.measureText(conteudo)
  const asc = m.fontBoundingBoxAscent || tam * 0.9
  const desc = m.fontBoundingBoxDescent || tam * 0.25
  const linha = (b.tam ?? tam) * 1.2
  const base = b.y + (linha - (asc + desc)) / 2 + asc
  ctx.fillStyle = cor ?? b.cor ?? '#FFFFFF'
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = b.alinha === 'center' ? 'center' : b.alinha === 'right' ? 'right' : 'left'
  const x = b.alinha === 'center' ? b.x + b.w / 2 : b.alinha === 'right' ? b.x + b.w : b.x
  ctx.fillText(conteudo, x, base)
}

// Máscaras do Magnific: caminhos com M, L, H, V e Z, em coordenadas da própria caixa.
function caminhoMascara(ctx: CanvasRenderingContext2D, b: BlocoVitrine) {
  const t = (b.mascara || '').match(/[MLHVZ]|-?\d*\.?\d+/gi) || []
  let x = 0
  let y = 0
  let i = 0
  ctx.beginPath()
  while (i < t.length) {
    const op = t[i++].toUpperCase()
    if (op === 'M' || op === 'L') {
      x = Number(t[i++])
      y = Number(t[i++])
      if (op === 'M') ctx.moveTo(b.x + x, b.y + y)
      else ctx.lineTo(b.x + x, b.y + y)
    } else if (op === 'H') {
      x = Number(t[i++])
      ctx.lineTo(b.x + x, b.y + y)
    } else if (op === 'V') {
      y = Number(t[i++])
      ctx.lineTo(b.x + x, b.y + y)
    } else if (op === 'Z') {
      ctx.closePath()
    }
  }
}

function forma(ctx: CanvasRenderingContext2D, b: BlocoVitrine) {
  ctx.fillStyle = b.cor ?? '#000000'
  if (b.mascara) {
    caminhoMascara(ctx, b)
    ctx.fill()
    return
  }
  ctx.fillRect(b.x, b.y, b.w, b.h)
  if (b.borda) {
    const e = b.esp ?? 1
    ctx.strokeStyle = b.borda
    ctx.lineWidth = e
    ctx.strokeRect(b.x + e / 2, b.y + e / 2, b.w - e, b.h - e)
  }
}

// Ajuste de cor de cada foto, com os valores do Magnific (iguais nas 12 páginas).
interface Ajuste {
  brilho: number
  contraste: number
  saturacao: number
  sombras: number
  realces: number
  temperatura: number
  nitidez: number
}
export const AJUSTES_FOTO_VITRINE: Ajuste[] = [
  {
    brilho: 0.04,
    contraste: 0.035,
    saturacao: -0.035,
    sombras: 0.085,
    realces: -0.025,
    temperatura: 0.03,
    nitidez: 0.12,
  },
  {
    brilho: 0.045,
    contraste: 0.037,
    saturacao: -0.025,
    sombras: 0.065,
    realces: -0.036,
    temperatura: -0.013,
    nitidez: 0.11,
  },
  {
    brilho: 0.025,
    contraste: 0.036,
    saturacao: -0.027,
    sombras: 0.061,
    realces: -0.07,
    temperatura: 0.016,
    nitidez: 0.14,
  },
  {
    brilho: 0.039,
    contraste: 0.031,
    saturacao: -0.021,
    sombras: 0.08,
    realces: -0.04,
    temperatura: 0.011,
    nitidez: 0.115,
  },
]

// Conversão dos ajustes do Magnific para pixels (mesma correspondência que o Codex usou com o
// ffmpeg): brilho +b*0,54; contraste 1+c*0,85; saturação 1+s; gama 1+sombras*0,78; realces
// mexem só acima de 85%; temperatura puxa vermelho/azul; nitidez = máscara de nitidez leve.
function ajustarCor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  a: Ajuste,
) {
  const X = Math.round(x)
  const Y = Math.round(y)
  const W = Math.round(w)
  const H = Math.round(h)
  if (W < 3 || H < 3) return
  let img: ImageData
  try {
    img = ctx.getImageData(X, Y, W, H)
  } catch {
    return // canvas "contaminado" por imagem sem CORS: segue sem ajuste
  }
  const p = img.data
  const orig = new Uint8ClampedArray(p)
  const brilho = a.brilho * 0.54
  const contraste = 1 + a.contraste * 0.85
  const sat = 1 + a.saturacao
  const gama = 1 / (1 + a.sombras * 0.78)
  const topo = 0.85 + a.realces * 0.34
  const temp = a.temperatura * 0.3
  const lut = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) {
    let n = v / 255
    n = Math.pow(n, gama)
    n = (n - 0.5) * contraste + 0.5 + brilho
    if (n > 0.55) {
      n =
        n <= 0.85
          ? 0.55 + ((n - 0.55) * (topo - 0.55)) / 0.3
          : topo + ((n - 0.85) * (1 - topo)) / 0.15
    }
    lut[v] = Math.round(Math.min(1, Math.max(0, n)) * 255)
  }
  const forca = a.nitidez * 2.15
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4
      const rgb = [0, 0, 0]
      for (let c = 0; c < 3; c++) {
        let v = orig[k + c]
        if (forca && i > 0 && j > 0 && i < W - 1 && j < H - 1) {
          const m =
            (orig[k + c - 4] + orig[k + c + 4] + orig[k + c - W * 4] + orig[k + c + W * 4] + v) / 5
          v = v + forca * (v - m)
        }
        rgb[c] = lut[Math.min(255, Math.max(0, Math.round(v)))]
      }
      const l = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
      p[k] = l + (rgb[0] - l) * sat + temp * 255 * 0.5
      p[k + 1] = l + (rgb[1] - l) * sat
      p[k + 2] = l + (rgb[2] - l) * sat - temp * 255 * 0.5
    }
  }
  ctx.putImageData(img, X, Y)
}

// Faixa de baixo de cada foto que NUNCA entra no criativo (15/12/2026). Celulares com edição
// por IA (ex.: Galaxy AI) gravam "Conteúdo gerado por IA" no canto inferior esquerdo, por volta
// de 96% da altura. A Adriana confirmou que nas fotos do estoque a IA só mexeu no fundo ou na
// luz (o carro é real) e pediu que a marca não apareça na arte, como já fazia no Magnific.
// Cortar 8% de baixo tira a marca e só perde chão.
/** Onde o conteúdo do Stories começa, abaixo da faixa que o Instagram cobre. */
export const TOPO_SEGURO_STORIES = 250

export const CORTE_BASE_FOTO = 0.08

// Foto na caixa: preenche e corta as bordas (como no Magnific). Se a proporção for muito
// diferente (foto em pé, panorâmica), mostra a foto inteira com as sobras preenchidas pela
// própria foto desfocada, para não cortar o carro.
function foto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  b: BlocoVitrine,
  ajuste: Ajuste | undefined,
  borda = true,
  sempreCobrir = false,
) {
  const { x, y, w, h } = b
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = '#15161B'
  ctx.fillRect(x, y, w, h)
  if (img && img.width && img.height) {
    const iw = img.width
    const ih = Math.round(img.height * (1 - CORTE_BASE_FOTO))
    const desenhar = (dx: number, dy: number, dw: number, dh: number) =>
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh)
    const razao = iw / ih / (w / h)
    if (sempreCobrir || (razao > 0.75 && razao < 1.34)) {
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
  if (img && ajuste) ajustarCor(ctx, x, y, w, h, ajuste)
  if (!borda) return
  ctx.strokeStyle = BORDA_FOTO
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

function logoNaCaixa(ctx: CanvasRenderingContext2D, logo: HTMLCanvasElement, b: BlocoVitrine) {
  const esc = Math.min(b.w / logo.width, b.h / logo.height)
  const lw = logo.width * esc
  const lh = logo.height * esc
  ctx.drawImage(logo, b.x + (b.w - lw) / 2, b.y + (b.h - lh) / 2, lw, lh)
}

// Linha do rodapé no lugar do aviso do Magnific: botão do WhatsApp com o número e, ao lado, o
// aviso em até 2 linhas.
function rodape(ctx: CanvasRenderingContext2D, b: BlocoVitrine, aviso: string) {
  const alt = 46
  const y = b.y + ((b.tam ?? 27) * 1.2 - alt) / 2
  const cta = `${CTA_WHATSAPP}  ${WHATSAPP_CLARA_EXIBICAO}`
  ctx.font = `800 24px ${BARLOW}`
  const bw = Math.ceil(ctx.measureText(cta).width) + 36
  ctx.fillStyle = CAIXA_ESCURA
  ctx.fillRect(b.x, y, bw, alt)
  ctx.strokeStyle = VERMELHO
  ctx.lineWidth = 2
  ctx.strokeRect(b.x + 1, y + 1, bw - 2, alt - 2)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(cta, b.x + bw / 2, y + alt / 2 + 1)
  if (!aviso) return
  const ax = b.x + bw + 22
  const largura = b.x + b.w - ax
  ctx.textAlign = 'left'
  ctx.fillStyle = CINZA_TEXTO
  let tam = 22
  ctx.font = `500 ${tam}px ${BARLOW}`
  if (ctx.measureText(aviso).width <= largura) {
    ctx.fillText(aviso, ax, y + alt / 2 + 1)
    return
  }
  const palavras = aviso.split(' ')
  let melhor = 1
  let menor = Infinity
  for (let i = 1; i < palavras.length; i++) {
    const l = Math.max(
      ctx.measureText(palavras.slice(0, i).join(' ')).width,
      ctx.measureText(palavras.slice(i).join(' ')).width,
    )
    if (l < menor) {
      menor = l
      melhor = i
    }
  }
  const linhas = [palavras.slice(0, melhor).join(' '), palavras.slice(melhor).join(' ')]
  while (tam > 14 && Math.max(...linhas.map((l) => ctx.measureText(l).width)) > largura) {
    tam -= 1
    ctx.font = `500 ${tam}px ${BARLOW}`
  }
  ctx.fillText(linhas[0], ax, y + alt / 2 - tam * 0.55)
  ctx.fillText(linhas[1], ax, y + alt / 2 + tam * 0.6)
}

// Ficha: ano, km e câmbio. Se faltar algum, entra o combustível no lugar.
function ficha(d: DadosCriativoPadrao, combustivel: string): [string, string][] {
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
// Google Ads (15/12/2026): a política do Google não aceita texto, logo ou selo por cima da
// foto (o logo vai como recurso separado na campanha). Aqui sai só a foto, com o mesmo corte
// da marca de IA e o mesmo ajuste de cor da foto principal dos modelos do Magnific. A foto
// sempre preenche o quadro (sem faixas desfocadas), porque o Google reprova bordas e vazios.
export function desenharFotoSemTexto(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  largura: number,
  altura: number,
) {
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  foto(
    ctx,
    img,
    { p: 'foto0', x: 0, y: 0, w: largura, h: altura },
    AJUSTES_FOTO_VITRINE[0],
    false,
    true,
  )
}

export function desenharCriativoVitrine(
  canvas: HTMLCanvasElement,
  formato: FormatoVitrine,
  modelo: number,
  fotos: HTMLImageElement[],
  logo: HTMLCanvasElement | null,
  d: DadosCriativoPadrao,
  selo: HTMLImageElement | null,
  aviso: string,
  combustivel = '',
) {
  const pagina =
    PAGINAS_VITRINE.find((p) => p.modelo === modelo && p.formato === formato) ||
    PAGINAS_VITRINE.find((p) => p.modelo === 1 && p.formato === formato)
  if (!pagina) return
  canvas.width = 1080
  canvas.height = formato === '4:5' ? 1350 : 1920
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = pagina.fundo
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const nome = [d.marca, d.modelo].filter(Boolean).join(' ')
  const versao = d.versao || d.linhaMotor
  const itens = ficha(d, combustivel)
  const logoClaro = logo ? logoParaFundoClaro(logo) : null

  // Stories: o perfil do Instagram cobre o topo da tela. A Dryka escolheu (15/12) descer
  // o conteúdo para começar em y=250, em vez da posição exata do Magnific (195 a 225).
  const topo = Math.min(...pagina.blocos.map((b) => b.y))
  const descer = formato === '9:16' ? Math.max(0, TOPO_SEGURO_STORIES - topo) : 0

  for (const original of pagina.blocos) {
    const b = descer ? { ...original, y: original.y + descer } : original
    if (b.p === 'forma') forma(ctx, b)
    else if (b.p === 'logoClaro') {
      if (logoClaro) logoNaCaixa(ctx, logoClaro, b)
    } else if (b.p === 'logoEscuro') {
      if (logo) logoNaCaixa(ctx, logo, b)
    } else if (b.p.startsWith('foto')) {
      const i = Number(b.p.slice(4))
      foto(ctx, fotos[i], b, AJUSTES_FOTO_VITRINE[i])
      if (i === 0 && selo) {
        const s = Math.min(130, Math.round(b.w * 0.13))
        ctx.drawImage(selo, b.x + b.w - s - 16, b.y + 16, s, s)
      }
    } else if (b.p === 'modelo') texto(ctx, b, b.maiusculo ? nome.toUpperCase() : nome)
    else if (b.p === 'versao') texto(ctx, b, versao)
    else if (b.p === 'titulo') texto(ctx, b, [nome, versao].filter(Boolean).join(' '))
    else if (b.p === 'preco')
      texto(ctx, b, d.precoVenda > 0 ? formatarPreco(d.precoVenda) : 'CONSULTE O VALOR')
    else if (b.p === 'rotuloPreco') {
      if (d.precoVenda > 0) texto(ctx, b, b.texto || '')
    } else if (b.p.startsWith('rotulo')) texto(ctx, b, itens[Number(b.p.slice(6))]?.[0] || '')
    else if (b.p.startsWith('dado')) texto(ctx, b, itens[Number(b.p.slice(4))]?.[1] || '')
    else if (b.p === 'aviso') rodape(ctx, b, aviso)
  }
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}
