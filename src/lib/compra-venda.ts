// Kanban "Compra e Venda" (22/12/2026): acha o par entre quem quer comprar e quem quer vender.
// Regras fixas, sem IA, e cada par diz por que apareceu.

export type Lado = 'comprar' | 'vender'

export interface Ficha {
  id: string
  lado: Lado
  marca: string
  modelo: string
  versao: string | null
  /** Comprar: ano mínimo. Vender: ano do carro. */
  ano: number | null
  km: number | null
  /** Comprar: valor máximo. Vender: quanto o dono quer receber, sem a comissão. */
  valor: number | null
  comissao_pct: number | null
  disponibilidade: string | null
  pendencias: string | null
  autorizado: boolean
  valida_ate: string | null
  criado_em: string
  /** false = cliente de outro vendedor: sem nome nem lead. */
  pode_abrir: boolean
  lead_id: string | null
  cliente_nome: string | null
  responsavel_nome: string | null
}

export interface CarroEstoque {
  id: string
  marca: string
  modelo: string
  versao: string | null
  ano_modelo: number | null
  quilometragem: number | null
  preco_venda: number | null
}

export type SituacaoPar =
  | 'falei_comprador'
  | 'falei_vendedor'
  | 'visita_marcada'
  | 'vendido'
  | 'nao_serve'

export const SITUACOES_PAR: { id: SituacaoPar; rotulo: string }[] = [
  { id: 'falei_comprador', rotulo: 'Falei com o comprador' },
  { id: 'falei_vendedor', rotulo: 'Falei com o dono do carro' },
  { id: 'visita_marcada', rotulo: 'Visita marcada' },
  { id: 'vendido', rotulo: 'Vendido' },
  { id: 'nao_serve', rotulo: 'Não serve' },
]

export const FORMAS_AUTORIZACAO = [
  { id: 'pessoalmente', rotulo: 'Pessoalmente' },
  { id: 'whatsapp', rotulo: 'WhatsApp' },
  { id: 'telefone', rotulo: 'Telefone' },
  { id: 'email', rotulo: 'E-mail' },
]

export const COMISSAO_MIN = 10
export const COMISSAO_MAX = 15
/** Preço acima do máximo do comprador que ainda vale mostrar como possível. */
const FOLGA_PRECO = 1.1

/** Preço para o comprador: a comissão é um percentual do preço final. */
export const precoFinal = (querReceber: number, comissaoPct: number) =>
  Math.round((querReceber / (1 - comissaoPct / 100)) * 100) / 100

const palavras = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

const junto = (texto: string) => palavras(texto).join('')

/** "RAM" e "RAM Trucks", "VW" e "VW - VolksWagen" são a mesma marca. */
const mesmaMarca = (a: string, b: string) => {
  const pa = palavras(a)
  const pb = palavras(b)
  return junto(a) === junto(b) || pa.every((p) => pb.includes(p)) || pb.every((p) => pa.includes(p))
}

const compararModelo = (a: string, b: string): 'igual' | 'parecido' | null => {
  if (junto(a) === junto(b)) return 'igual'
  const pa = palavras(a)
  const pb = palavras(b)
  const [menor, maior] = pa.length <= pb.length ? [pa, pb] : [pb, pa]
  return menor.length > 0 && menor.every((p) => maior.includes(p)) ? 'parecido' : null
}

export interface Combinacao {
  forte: boolean
  motivos: string[]
}

interface CarroOferecido {
  marca: string
  modelo: string
  ano: number | null
  preco: number | null
}

export function combinar(comprador: Ficha, carro: CarroOferecido): Combinacao | null {
  if (!mesmaMarca(comprador.marca, carro.marca)) return null
  const modelo = compararModelo(comprador.modelo, carro.modelo)
  if (!modelo) return null

  let forte = modelo === 'igual'
  const motivos = [modelo === 'igual' ? 'Mesmo modelo' : 'Modelo parecido: confirme com o cliente']

  if (comprador.ano == null || carro.ano == null) {
    forte = false
    motivos.push('Ano não informado')
  } else if (carro.ano < comprador.ano) return null
  else motivos.push(`Ano ${carro.ano}, dentro do pedido (a partir de ${comprador.ano})`)

  if (comprador.valor == null || carro.preco == null) {
    forte = false
    motivos.push('Valor não informado')
  } else if (carro.preco <= comprador.valor) motivos.push('Preço dentro do valor máximo')
  else if (carro.preco <= comprador.valor * FOLGA_PRECO) {
    forte = false
    motivos.push('Preço até 10% acima do valor máximo')
  } else return null

  return { forte, motivos }
}

/** Dia de hoje em Uberaba, AAAA-MM-DD. */
export const hojeIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

export const estadoAutorizacao = (
  f: Pick<Ficha, 'autorizado' | 'valida_ate'>,
  hoje = hojeIso(),
): 'valida' | 'vencida' | 'sem' => {
  if (!f.autorizado || !f.valida_ate) return 'sem'
  return f.valida_ate >= hoje ? 'valida' : 'vencida'
}

export interface Par extends Combinacao {
  comprador: Ficha
  vendedor: Ficha
}

/** Só entra em par quem autorizou e está no prazo. A mesma pessoa não faz par consigo. */
export function acharPares(fichas: Ficha[], hoje = hojeIso()): Par[] {
  const validas = fichas.filter((f) => estadoAutorizacao(f, hoje) === 'valida')
  const vendedores = validas.filter((f) => f.lado === 'vender')
  const pares: Par[] = []
  for (const comprador of validas) {
    if (comprador.lado !== 'comprar') continue
    for (const vendedor of vendedores) {
      if (comprador.lead_id && comprador.lead_id === vendedor.lead_id) continue
      const c = combinar(comprador, {
        marca: vendedor.marca,
        modelo: vendedor.modelo,
        ano: vendedor.ano,
        preco:
          vendedor.valor != null && vendedor.comissao_pct != null
            ? precoFinal(vendedor.valor, vendedor.comissao_pct)
            : null,
      })
      if (c) pares.push({ ...c, comprador, vendedor })
    }
  }
  return pares.sort((a, b) => Number(b.forte) - Number(a.forte))
}

export function acharNoEstoque(comprador: Ficha, estoque: CarroEstoque[]) {
  if (comprador.lado !== 'comprar') return []
  return estoque
    .flatMap((carro) => {
      const c = combinar(comprador, {
        marca: carro.marca,
        modelo: carro.modelo,
        ano: carro.ano_modelo,
        preco: carro.preco_venda,
      })
      return c ? [{ carro, ...c }] : []
    })
    .sort((a, b) => Number(b.forte) - Number(a.forte))
}

export const chavePar = (compradorId: string, vendedorId: string) => `${compradorId}:${vendedorId}`
