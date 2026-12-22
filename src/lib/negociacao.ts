// Listas únicas da negociação (21/12/2026). Os valores são os aceitos pelo banco
// (migration 20261221212657): mudar aqui exige mudar lá.

export interface Opcao {
  id: string
  rotulo: string
}

export const INTENCOES: Opcao[] = [
  { id: 'compra', rotulo: 'Compra' },
  { id: 'troca', rotulo: 'Troca' },
  { id: 'venda', rotulo: 'Venda (quer vender o carro dele)' },
  { id: 'consignacao', rotulo: 'Consignação' },
]

export const FAIXAS_ORCAMENTO: Opcao[] = [
  { id: 'ate_50mil', rotulo: 'Até R$ 50 mil' },
  { id: '50_a_80mil', rotulo: 'De R$ 50 a 80 mil' },
  { id: '80_a_120mil', rotulo: 'De R$ 80 a 120 mil' },
  { id: '120_a_200mil', rotulo: 'De R$ 120 a 200 mil' },
  { id: 'acima_200mil', rotulo: 'Acima de R$ 200 mil' },
]

/** Como o cliente PRETENDE pagar (leads.forma_pagamento, a mesma lista que a Clara usa). */
export const PAGAMENTOS_LEAD: Opcao[] = [
  { id: 'a_vista', rotulo: 'À vista' },
  { id: 'financiamento', rotulo: 'Financiamento' },
  { id: 'troca_valor_menor', rotulo: 'Troca (carro dele vale menos)' },
  { id: 'troca_valor_maior', rotulo: 'Troca (carro dele vale mais)' },
]

/** Como a venda FOI paga (vendas.forma_pagamento). O carro na troca é campo à parte. */
export const PAGAMENTOS_VENDA: Opcao[] = [
  { id: 'a_vista', rotulo: 'À vista' },
  { id: 'financiamento', rotulo: 'Financiamento' },
  { id: 'cartao', rotulo: 'Cartão de crédito' },
  { id: 'consorcio', rotulo: 'Consórcio' },
  { id: 'misto', rotulo: 'Mais de uma forma' },
]

export const MOTIVOS_SEM_LEAD: Opcao[] = [
  { id: 'passou_na_loja', rotulo: 'Passou na loja' },
  { id: 'ligou_na_loja', rotulo: 'Ligou na loja' },
  { id: 'indicacao', rotulo: 'Indicação' },
  { id: 'cliente_antigo', rotulo: 'Cliente antigo' },
  { id: 'outro', rotulo: 'Outro motivo' },
]

/** Motivo da venda sem lead por extenso: em "Outro motivo", mostra o texto escrito. */
export const rotuloMotivo = (motivo: string | null | undefined, texto?: string | null) =>
  motivo === 'outro' && texto
    ? `Outro motivo: ${texto}`
    : MOTIVOS_SEM_LEAD.find((m) => m.id === motivo)?.rotulo

/** "Outro motivo" só vale com o motivo escrito. */
export const motivoCompleto = (motivo: string, texto: string) =>
  !!motivo && (motivo !== 'outro' || !!texto.trim())

/** Texto antigo digitado à mão ("À Vista") vira o valor da lista; o resto fica como está. */
export function normalizarPagamento(valor: string | null | undefined): string {
  const v = (valor || '').trim()
  return /^[àa]\s*vista$/i.test(v) ? 'a_vista' : v
}

export function rotuloPagamento(valor: string | null | undefined): string {
  const v = normalizarPagamento(valor)
  return [...PAGAMENTOS_LEAD, ...PAGAMENTOS_VENDA].find((o) => o.id === v)?.rotulo ?? v
}

/** O lead quer financiar? Lê o campo atual e o texto livre antigo (payment_method). */
export function querFinanciar(
  lead: { forma_pagamento?: string | null; payment_method?: string | null } | null | undefined,
): boolean {
  return [lead?.forma_pagamento, lead?.payment_method].some((v) =>
    v?.toLowerCase().includes('financiamento'),
  )
}

/** "R$ 85.900,50", "85900.50" ou "85 mil" → número. null quando vazio ou não entendido. */
export function lerValorReais(texto: string): number | null {
  let t = texto.trim().toLowerCase()
  if (!t) return null
  const mil = /mil$/.test(t)
  t = t.replace(/mil$/, '').replace(/[r$\s]/g, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  // Só ponto: "85.900" é milhar; "85900.50" é centavo.
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const n = Number(t) * (mil ? 1000 : 1)
  return n > 0 ? n : null
}

export const emReais = (v: number | null | undefined) =>
  v == null ? '' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
