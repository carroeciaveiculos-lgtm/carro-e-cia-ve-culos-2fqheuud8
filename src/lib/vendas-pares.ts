// Sugestões de lead para uma venda antiga (15/12/2026; ampliado em 21/12/2026 para leads que
// não estão fechados). Só SUGERE: uma pessoa da equipe confirma cada venda na tela; nada é
// ligado sozinho. Critério: o modelo do carro vendido aparece no texto "veículo de interesse"
// do lead. Telefone não ajuda (o cadastro do veículo não guarda o comprador).

export interface LeadCandidato {
  id: string
  nome: string | null
  telefone: string | null
  veiculo_interesse: string | null
  status: string | null
  created_at: string | null
  updated_at: string | null
  veiculo_id: string | null
}

const semAcento = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

function lerData(v: string | null): number | null {
  if (!v) return null
  const s = v.trim().replace(' ', 'T')
  const t = new Date(/([zZ]|[+-]\d{2}(:?\d{2})?)$/.test(s) ? s : `${s}Z`).getTime()
  return Number.isNaN(t) ? null : t
}

/** Modelo "casa" com o texto quando aparece como palavra inteira (ignora acento e caixa). */
export function modeloCitado(modelo: string | null, texto: string | null): boolean {
  const m = semAcento((modelo || '').trim())
  if (m.length < 2 || !texto) return false
  const escapado = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9])${escapado}([^a-z0-9]|$)`).test(semAcento(texto))
}

/**
 * Leads que citaram o modelo, do mais provável para o menos: já fechados primeiro, depois os que
 * chegaram mais perto da venda. Fica de fora quem chegou depois da venda e quem já é o comprador
 * de outro carro.
 */
export function candidatosDaVenda(
  venda: { veiculoId: string; modelo: string | null; dataVenda: string | null },
  leads: LeadCandidato[],
  leadsComVenda: Set<string>,
): LeadCandidato[] {
  const dia = lerData(venda.dataVenda)
  const distancia = (l: LeadCandidato) => {
    const criado = lerData(l.created_at)
    return dia !== null && criado !== null ? Math.abs(dia - criado) : Number.MAX_SAFE_INTEGER
  }
  return leads
    .filter((l) => {
      if (leadsComVenda.has(l.id)) return false
      if (l.status === 'fechado' && l.veiculo_id && l.veiculo_id !== venda.veiculoId) return false
      const criado = lerData(l.created_at)
      // Um dia de folga: o lead pode ter sido cadastrado no fim do dia da venda.
      if (dia !== null && criado !== null && criado > dia + 86_400_000) return false
      return modeloCitado(venda.modelo, l.veiculo_interesse)
    })
    .sort(
      (a, b) =>
        Number(b.status === 'fechado') - Number(a.status === 'fechado') ||
        distancia(a) - distancia(b),
    )
}
