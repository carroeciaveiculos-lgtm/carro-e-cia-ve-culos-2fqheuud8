// As regras do par ficam junto da Edge Function porque o aviso à equipe usa as mesmas.
import { combinar, type Ficha } from '../../supabase/functions/aviso-par-compra-venda/regras'

export * from '../../supabase/functions/aviso-par-compra-venda/regras'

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
