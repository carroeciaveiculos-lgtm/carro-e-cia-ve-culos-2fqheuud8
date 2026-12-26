// Republicação automática de anúncio vencido (pedido da Dryka, 24/12/2026).
// Parte pura, sem rede nem banco, para poder testar. Só vale quando a chamada pede `republicar: true`.

import type { AnuncioML } from './regras.ts'

// Mais que isto de uma vez parece engano: nada é republicado e a equipe é avisada.
export const MAX_REPUBLICACOES = 8

// Vencido e também barrado, excluído ou suspenso: quem resolve é uma pessoa.
const IMPEDEM = ['forbidden', 'deleted', 'suspended', 'freezed', 'frozen', 'waiting_for_patch']

export interface CarroConferido {
  listing_id: string
  veiculo_id: string
  veiculo: string
  modelo: string
  ano: number | null
  ml_item_id: string
  /** O CRM ainda o mostrava como publicado: o vencimento foi descoberto agora. */
  estava_publicado: boolean
  no_site: boolean
  em_revisao: boolean
  /** Tipo do anúncio já traduzido para o código do Mercado Livre, ex.: "silver". */
  tipo: string
  ml: AnuncioML
}

export interface Vagas {
  /** Vagas livres por tipo, somando os pacotes ativos. Null = não foi possível ler. */
  porTipo: Record<string, number> | null
}

export function lerVagas(pacotes: unknown, agora: number): Vagas {
  if (!Array.isArray(pacotes)) return { porTipo: null }
  const porTipo: Record<string, number> = {}
  for (const p of pacotes) {
    if (p?.status !== 'active' || !(Date.parse(p.date_expires) > agora)) continue
    for (const d of p.listing_details ?? []) {
      porTipo[d.listing_type_id] = (porTipo[d.listing_type_id] ?? 0) + (d.remaining_listings ?? 0)
    }
  }
  return { porTipo }
}

const palavras = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 1)

/** Anúncio no ar, fora do CRM, com o mesmo ano e alguma palavra do modelo. Na dúvida, é parecido. */
export function parecido(carro: CarroConferido, titulos: string[]): boolean {
  if (!carro.ano) return titulos.length > 0
  const modelo = palavras(carro.modelo)
  return titulos.some((t) => {
    const p = palavras(t)
    return p.includes(String(carro.ano)) && modelo.some((m) => p.includes(m))
  })
}

export function escolher(
  carros: CarroConferido[],
  vagas: Vagas,
  /** Títulos dos anúncios no ar sem veículo no CRM. Null = não foi possível ler. */
  titulosSoltos: string[] | null,
): {
  freio: boolean
  republicar: CarroConferido[]
  pulados: { veiculo: string; motivo: string }[]
} {
  const vencidos = carros.filter((c) => {
    const sub = c.ml.sub_status ?? []
    return (
      c.ml.status === 'closed' &&
      sub.includes('expired') &&
      !sub.some((s) => IMPEDEM.includes(s)) &&
      c.estava_publicado
    )
  })
  const pulados: { veiculo: string; motivo: string }[] = []
  if (vencidos.length > MAX_REPUBLICACOES) {
    return {
      freio: true,
      republicar: [],
      pulados: vencidos.map((c) => ({
        veiculo: c.veiculo,
        motivo: `mais de ${MAX_REPUBLICACOES} anúncios venceram de uma vez`,
      })),
    }
  }
  const livres = { ...vagas.porTipo }
  const republicar: CarroConferido[] = []
  for (const c of vencidos) {
    const motivo = !c.no_site
      ? 'o carro está oculto no site'
      : c.em_revisao
        ? 'o cadastro está marcado para revisão'
        : titulosSoltos === null || vagas.porTipo === null
          ? 'não foi possível conferir o pacote ou os anúncios no ar'
          : parecido(c, titulosSoltos)
            ? 'já existe um anúncio parecido no ar'
            : (livres[c.tipo] ?? 0) <= 0
              ? 'não há vaga desse tipo de anúncio no pacote'
              : null
    if (motivo) pulados.push({ veiculo: c.veiculo, motivo })
    else {
      livres[c.tipo]--
      republicar.push(c)
    }
  }
  return { freio: false, republicar, pulados }
}
