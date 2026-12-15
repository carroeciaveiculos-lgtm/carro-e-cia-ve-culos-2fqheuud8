// Sugestões de par "lead fechado ↔ veículo vendido" para vendas antigas, feitas
// antes de o CRM pedir o carro ao fechar o lead (15/12/2026). Só SUGERE: uma
// pessoa da equipe confirma cada par na tela; nada é ligado sozinho.
// Critério: o modelo do carro vendido aparece no texto "veículo de interesse" do
// lead. Telefone não ajuda (o cadastro do veículo não guarda o comprador).

export interface LeadFechadoPar {
  id: string
  nome: string | null
  veiculo_interesse: string | null
  updated_at: string | null
  veiculo_id: string | null
}

export interface VeiculoVendidoPar {
  id: string
  marca: string | null
  modelo: string | null
  placa: string | null
  data_venda: string | null
}

export interface SugestaoPar {
  lead: LeadFechadoPar
  veiculo: VeiculoVendidoPar
  /** Diferença em dias entre a venda e a última atualização do lead (null sem data). */
  dias: number | null
  /** Este veículo tem só este lead como candidato. */
  unico: boolean
}

const semAcento = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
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

export function sugerirPares(
  leads: LeadFechadoPar[],
  veiculos: VeiculoVendidoPar[],
): SugestaoPar[] {
  const jaLigados = new Set(leads.map((l) => l.veiculo_id).filter(Boolean) as string[])
  const livres = leads.filter((l) => !l.veiculo_id)
  const pares: SugestaoPar[] = []
  for (const v of veiculos) {
    if (jaLigados.has(v.id)) continue
    const candidatos = livres.filter((l) => modeloCitado(v.modelo, l.veiculo_interesse))
    for (const lead of candidatos) {
      const a = lerData(v.data_venda)
      const b = lerData(lead.updated_at)
      pares.push({
        lead,
        veiculo: v,
        dias: a !== null && b !== null ? Math.round(Math.abs(a - b) / 86_400_000) : null,
        unico: candidatos.length === 1,
      })
    }
  }
  // Mais prováveis primeiro: par único e datas próximas.
  return pares.sort(
    (x, y) => Number(y.unico) - Number(x.unico) || (x.dias ?? 9999) - (y.dias ?? 9999),
  )
}
