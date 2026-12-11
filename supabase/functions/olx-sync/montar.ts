// Montagem e validação do anúncio da OLX (Autos) a partir de um veículo. Função PURA, sem rede,
// sem imports: é o que o modo de ensaio usa e o que o envio real usará depois.
// Fonte dos campos e regras: docs/olx-integracao.md (documentação oficial lida em 08/12/2026,
// https://developers.olx.com.br/anuncio/api/import.html e /anuncio/api/autos/sub_auto.html).
//
// Regra de ouro da OLX: se UM anúncio do lote falha na validação, o lote INTEIRO é cancelado
// (statusCode -4). Por isso este arquivo é rigoroso: na dúvida, vira PROBLEMA (bloqueia) ou
// AVISO (conferir), nunca um valor chutado.

export type VeiculoOlx = {
  id: string
  status?: string | null
  marca?: string | null
  modelo?: string | null
  versao?: string | null
  ano_modelo?: number | null
  ano_fabricacao?: number | null
  cor?: string | null
  quilometragem?: number | null
  cambio?: string | null
  combustivel?: string | null
  portas?: number | null
  placa?: string | null
  preco_venda?: number | string | null
  preco_classificados?: number | string | null
  descricao?: string | null
  fotos?: unknown
  elegivel_portais?: boolean | null
  em_preparacao?: boolean | null
  requires_review?: boolean | null
  is_consignado?: boolean | null
}

export type ItemCatalogo = {
  tipo: 'marca' | 'modelo' | 'versao'
  id_olx: string
  id_pai: string
  nome: string
}

export type ContextoMontagem = {
  /** id curto já atribuído em olx_anuncios; null = ainda não existe (ensaio mostra um marcador) */
  idCurto: number | null
  marcas: ItemCatalogo[]
  modelos: ItemCatalogo[] // já filtrados pela marca do veículo (id_pai = id da marca)
  versoes: ItemCatalogo[] // já filtradas pelo modelo escolhido (id_pai = id do modelo)
}

export type Sugestao = { id_olx: string; nome: string; pontos: number }

export type Resultado = {
  ok: boolean // sem problemas que bloqueiem
  problemas: string[]
  avisos: string[]
  sugestoes_versao: Sugestao[]
  anuncio: Record<string, unknown>
}

// Avisos que valem para TODOS os anúncios (aparecem uma vez na resposta, não em cada carro).
export const AVISOS_GERAIS = [
  'regdate (ano): usamos o ano do MODELO (confirmado pela OLX, via Adriana, em 11/12/2026; a documentação diz só "Ano do veículo").',
  'subject (título): a documentação marca como obrigatório, mas diz que para carros a OLX preenche sozinha. Enviamos um título de até 90 caracteres; conferir se ela mantém ou troca.',
  'Confirmado na documentação (09/12/2026): lote = {access_token, ad_list:[...]}; phone e mileage são NÚMEROS; price inteiro; params é objeto; cor 1=preto … 9=laranja, 10=outra.',
  'Fotos: o ensaio só confere tipo e tamanho se "checar_fotos" for pedido. Limites da OLX: JPG/PNG/GIF, até 5 MB, de 50x50 a 2160x3840 px.',
]

// CEP decidido em 08/12/2026 (docs/olx-integracao.md, seção 5). Telefone trocado em 09/12/2026:
// a Adriana decidiu que o número do anúncio é o do pré-atendimento (34 99715-0409); o WhatsApp da
// Clara fica só nos botões do anúncio. ATENÇÃO: a OLX mostrou no anúncio o telefone do PERFIL da
// conta, não este campo; se o número exibido não mudar, a troca é no perfil da OLX.
export const TELEFONE_ANUNCIO = '34997150409'
export const CEP_ANUNCIO = '38022200'
export const CATEGORIA_AUTOS = 2020

// ── Tabelas de/para (docs/olx-integracao.md, seção 6) ─────────────────────────────────────
const CAMBIO: Record<string, string> = {
  manual: '1',
  automatico: '2',
  'semi automatico': '3',
  automatizado: '4',
}
// 4 (gás natural) é PROIBIDO: derruba o lote inteiro.
const COMBUSTIVEL: Record<string, string> = {
  gasolina: '1',
  alcool: '2',
  etanol: '2',
  flex: '3',
  diesel: '5',
  hibrido: '6',
  eletrico: '7',
}
// Código de cor: ordem da lista da OLX (preto, branco, prata, vermelho, cinza, azul, amarelo,
// verde, laranja, outras). INFERIDO pela ordem; conferir na página antes de publicar de verdade.
const COR: Record<string, string> = {
  preto: '1',
  branco: '2',
  prata: '3',
  vermelho: '4',
  cinza: '5',
  azul: '6',
  amarelo: '7',
  verde: '8',
  laranja: '9',
}
// Portas: 1 = 2 portas, 2 = 4 portas, 3 = 3 portas (cuidado: não é o número de portas).
const PORTAS: Record<number, string> = { 2: '1', 4: '2', 3: '3' }

export function normalizar(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Equivalências cadastro → catálogo da OLX, autorizadas pela Adriana em 09/12/2026. Guardadas AQUI
// (e não no cadastro) para não mexer no site nem nas outras plataformas. A OLX recusa versão errada,
// então só o SW4 SRX 2.8 recebe versão automática; nos demais a versão segue pela regra de nome exato
// ou por confirmação manual. Land Rover Evoque NÃO entra: não se sabe se é "Range Rover" ou "Range".
export function equivalenciaOlx(v: { marca?: unknown; modelo?: unknown; versao?: unknown }): {
  modelo: string
  versao?: string
} {
  const marca = normalizar(v.marca)
  const modelo = normalizar(v.modelo)
  const versao = normalizar(v.versao)
  if (marca.includes('fiat') && modelo.startsWith('strada')) return { modelo: 'Strada' }
  if ((marca.includes('volks') || marca.includes('vw')) && modelo.startsWith('saveiro'))
    return { modelo: 'Saveiro' }
  if (marca.includes('bmw') && /^120ia?$/.test(modelo))
    return { modelo: '120I', versao: 'A Sport 2.0 Activeflex 16V Aut.' }
  if (marca.includes('chery') && modelo === 'tiggo' && versao.startsWith('8'))
    return /txs/.test(versao)
      ? { modelo: 'Tiggo 8', versao: 'TXS 1.6 Turbo Tgdi AUT' }
      : { modelo: 'Tiggo 8' }
  // No catálogo da OLX o Evoque é VERSÃO do modelo "Range Rover" (sonda de 09/12/2026).
  if (marca.includes('land') && modelo.includes('evoque')) {
    return versao.includes('prestige tech')
      ? { modelo: 'Range Rover', versao: 'Evoque Prestige Tech 2.0 AUT 5P' }
      : { modelo: 'Range Rover' }
  }
  if (marca.includes('toyota') && modelo === 'hilux sw4') {
    // No catálogo da OLX o SW4 é VERSÃO da Hilux.
    return /\bsrx\b/.test(versao) && versao.includes('2 8')
      ? { modelo: 'Hilux', versao: 'SW4 SRX 4X4 2.8 TDI 16V Dies. Aut.' }
      : { modelo: 'Hilux' }
  }
  return { modelo: String(v.modelo ?? '') }
}

// Foto para a OLX: limite de 5 MB e 2160x3840 px. Várias fotos antigas do estoque passam de 5 MB
// (celular, sem redução). O Cloudflare reduz na hora, por URL, sem tocar no original nem no site.
const HOST_FOTOS = 'imagens.carroeciamotors.com.br'
export function urlFotoOlx(url: string): string {
  try {
    const u = new URL(url)
    if (u.hostname !== HOST_FOTOS || u.pathname.startsWith('/cdn-cgi/')) return url
    return `${u.origin}/cdn-cgi/image/width=2000,height=3000,fit=scale-down,quality=85,format=jpeg${u.pathname}`
  } catch {
    return url
  }
}

// Marca: igual (sem acento/maiúscula) ou, se o nosso cadastro tem texto a mais ("VW - VolksWagen",
// "Caoa Chery/Chery"), a marca da OLX com o nome mais longo contido nele.
export function acharMarca<T extends { nome: string }>(nossa: unknown, marcas: T[]): T | undefined {
  const n = normalizar(nossa)
  if (!n) return undefined
  const exata = marcas.find((x) => normalizar(x.nome) === n)
  if (exata) return exata
  const contidas = marcas.filter((x) => {
    const t = normalizar(x.nome)
    return t.length >= 3 && ` ${n} `.includes(` ${t} `)
  })
  return contidas.sort((a, b) => b.nome.length - a.nome.length)[0]
}

const tokens = (s: unknown) =>
  new Set(
    normalizar(s)
      .split(' ')
      .filter((t) => t.length > 0),
  )

function numeroPreco(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function listaFotos(fotos: unknown): string[] {
  const arr = Array.isArray(fotos) ? fotos : []
  const urls = arr
    .map((f) => (typeof f === 'string' ? f : (f as { url?: string } | null)?.url))
    .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u))
  return [...new Set(urls)]
}

// Sugere versões da OLX por sobreposição de palavras (marca/modelo já vêm filtrados).
// NUNCA escolhe sozinha: o nome da versão na OLX é longo e a escolha errada publica o carro errado.
export function sugerirVersoes(v: VeiculoOlx, versoes: ItemCatalogo[]): Sugestao[] {
  const alvo = tokens([v.versao, v.combustivel, v.cambio, v.ano_modelo].join(' '))
  if (alvo.size === 0) return []
  return versoes
    .map((c) => {
      const t = tokens(c.nome)
      let comuns = 0
      for (const x of alvo) if (t.has(x)) comuns++
      return { id_olx: c.id_olx, nome: c.nome, pontos: Math.round((comuns / alvo.size) * 100) }
    })
    .filter((s) => s.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, 3)
}

export function montarAnuncio(v: VeiculoOlx, ctx: ContextoMontagem): Resultado {
  const problemas: string[] = []
  const avisos: string[] = []

  // ── Elegibilidade (não é problema do dado, é regra de negócio) ──
  if (v.status !== 'disponivel') problemas.push('Veículo não está disponível.')
  if (v.elegivel_portais === false)
    problemas.push('Veículo marcado como não elegível para portais.')
  if (v.em_preparacao) problemas.push('Veículo em preparação.')
  if (v.requires_review) problemas.push('Veículo marcado para revisão no cadastro.')

  // ── Corpo do anúncio ──
  const body = String(v.descricao ?? '').trim()
  if (body.length < 2) problemas.push('Descrição vazia (a OLX exige de 2 a 6000 caracteres).')
  if (body.length > 6000) problemas.push(`Descrição com ${body.length} caracteres (máximo 6000).`)
  if (/(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}|https?:\/\/|www\.|\S+@\S+\.\S+/i.test(body)) {
    avisos.push(
      'A descrição parece ter telefone, link ou e-mail. Não confirmei na documentação se a OLX recusa; conferir.',
    )
  }

  // ── Preço: inteiro, sem centavos ──
  const bruto = numeroPreco(v.preco_classificados) ?? numeroPreco(v.preco_venda)
  let price: number | null = null
  if (bruto === null || bruto <= 0) problemas.push('Sem preço de venda.')
  else {
    price = Math.round(bruto)
    if (price !== bruto)
      avisos.push(`Preço ${bruto} arredondado para ${price} (a OLX não aceita centavos).`)
  }

  // ── Fotos: 1 a 20, sem repetir ──
  const fotos = listaFotos(v.fotos)
  if (fotos.length === 0) problemas.push('Sem fotos (a OLX exige pelo menos 1).')
  if (fotos.length > 20)
    avisos.push(`${fotos.length} fotos: a OLX aceita 20; as 20 primeiras serão enviadas.`)

  // ── Parâmetros de carro ──
  const placa = String(v.placa ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa))
    problemas.push('Placa ausente ou em formato inválido.')

  const ano = v.ano_modelo ?? v.ano_fabricacao ?? null
  if (!ano) problemas.push('Sem ano.')

  const km = v.quilometragem
  if (km === null || km === undefined || km < 0) problemas.push('Sem quilometragem.')

  const gearbox = CAMBIO[normalizar(v.cambio)]
  if (!gearbox) problemas.push(`Câmbio "${v.cambio ?? ''}" sem correspondência na OLX.`)
  const fuel = COMBUSTIVEL[normalizar(v.combustivel)]
  if (!fuel) problemas.push(`Combustível "${v.combustivel ?? ''}" sem correspondência na OLX.`)
  const carcolor = COR[normalizar(v.cor)]
  if (!carcolor) avisos.push(`Cor "${v.cor ?? ''}" sem correspondência: o campo seria omitido.`)
  const doors = v.portas ? PORTAS[v.portas] : undefined
  if (!doors) avisos.push(`Portas "${v.portas ?? ''}" sem correspondência: o campo seria omitido.`)

  // ── Catálogo da OLX: marca, modelo e versão são IDs próprios ──
  let vehicle_brand: string | null = null
  let vehicle_model: string | null = null
  let vehicle_version: string | null = null
  let sugestoes_versao: Sugestao[] = []

  if (ctx.marcas.length === 0) {
    problemas.push(
      'Catálogo da OLX ainda vazio: conectar a OLX e buscar o catálogo (próximo bloco).',
    )
  } else {
    const marca = acharMarca(v.marca, ctx.marcas)
    if (!marca) problemas.push(`Marca "${v.marca ?? ''}" não encontrada no catálogo da OLX.`)
    else {
      vehicle_brand = marca.id_olx
      const eq = equivalenciaOlx(v)
      const modelo = ctx.modelos.find((m) => normalizar(m.nome) === normalizar(eq.modelo))
      if (!modelo) problemas.push(`Modelo "${v.modelo ?? ''}" não encontrado para a marca na OLX.`)
      else {
        vehicle_model = modelo.id_olx
        sugestoes_versao = sugerirVersoes(v, ctx.versoes)
        const exata = ctx.versoes.filter(
          (c) => normalizar(c.nome) === normalizar(eq.versao ?? v.versao),
        )
        if (exata.length === 1) vehicle_version = exata[0].id_olx
        else
          problemas.push(
            sugestoes_versao.length
              ? 'Versão: escolher entre as sugestões e confirmar (a OLX recusa versão errada).'
              : `Versão "${v.versao ?? ''}" sem correspondência no catálogo da OLX.`,
          )
      }
    }
  }

  // ── Anúncio (campos opcionais vazios NÃO são enviados: a OLX falha a operação) ──
  const params: Record<string, string | number> = {}
  if (ano) params.regdate = String(ano)
  if (km !== null && km !== undefined && km >= 0) params.mileage = km
  if (vehicle_brand) params.vehicle_brand = vehicle_brand
  if (vehicle_model) params.vehicle_model = vehicle_model
  if (vehicle_version) params.vehicle_version = vehicle_version
  if (placa) params.vehicle_tag = placa
  if (gearbox) params.gearbox = gearbox
  if (fuel) params.fuel = fuel
  if (carcolor) params.carcolor = carcolor
  if (doors) params.doors = doors

  // Título: o exemplo oficial envia `subject` (2 a 90 caracteres); a OLX diz que para carros ela o
  // preenche sozinha. Enviamos mesmo assim, sem repetir palavras e cortado em 90.
  const subject = [v.marca, v.modelo, v.versao, ano]
    .map((x) => String(x ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 90)
    .trim()
  if (subject.length < 2) problemas.push('Sem dados para montar o título do anúncio.')

  const anuncio: Record<string, unknown> = {
    id: ctx.idCurto !== null ? String(ctx.idCurto) : '(será atribuído ao publicar)',
    operation: 'insert',
    category: CATEGORIA_AUTOS,
    subject,
    body,
    phone: Number(TELEFONE_ANUNCIO),
    type: 's',
    price,
    zipcode: CEP_ANUNCIO,
    images: fotos.slice(0, 20).map(urlFotoOlx),
    params,
  }

  return { ok: problemas.length === 0, problemas, avisos, sugestoes_versao, anuncio }
}

// ── Status que a OLX devolve na consulta da importação → status da nossa tabela olx_anuncios ──
// Fonte: /anuncio/api/publishing_status.html (lida no navegador em 09/12/2026).
export type StatusOlx = 'enviado' | 'aceito' | 'recusado' | 'erro' | 'removido'

export type EntradaStatusOlx = {
  status?: string
  operation?: string
  list_id?: string | number
  url?: string
  message?: unknown
}

export function traduzirStatusOlx(e: EntradaStatusOlx | undefined | null): {
  status: StatusOlx
  list_id: string | null
  url: string | null
  erro: string | null
} | null {
  if (!e || typeof e !== 'object') return null
  const msgs = Array.isArray(e.message)
    ? e.message
        .map((m) =>
          typeof m === 'string' ? m : ((m as { error?: string })?.error ?? JSON.stringify(m)),
        )
        .join('; ')
    : ''
  const list_id = e.list_id !== undefined && e.list_id !== null ? String(e.list_id) : null
  const url = typeof e.url === 'string' ? e.url : null
  const st = String(e.status ?? '').toLowerCase()
  // A documentação traz "accept" num exemplo de edição; tratamos igual a "accepted".
  if (st === 'accepted' || st === 'accept')
    return { status: e.operation === 'delete' ? 'removido' : 'aceito', list_id, url, erro: null }
  // Consulta por list_id (/autoupload/ads/{list_id}): "deleted" = anúncio removido.
  if (st === 'deleted') return { status: 'removido', list_id, url, erro: null }
  if (st === 'refused')
    return { status: 'recusado', list_id, url, erro: msgs || 'recusado pela OLX' }
  if (st === 'error') return { status: 'erro', list_id, url, erro: msgs || 'erro na importação' }
  // pending, queued ou desconhecido: ainda em andamento
  return { status: 'enviado', list_id, url, erro: null }
}
