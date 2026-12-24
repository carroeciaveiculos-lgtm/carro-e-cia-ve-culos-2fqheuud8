// Regras puras do saldo da conta da Meta (23/12/2026). Sem rede, para poder testar à parte.

// 24/12/2026 (Dryka, com recarga automática no cartão): avisa só com menos de 1 dia de saldo,
// sinal de que a recarga falhou. Antes era 3 dias e tocaria todo dia.
export const DIAS_ALERTA = 1

export interface ContaMeta {
  spend_cap?: string | null // limite de gastos da conta, em centavos ("0" ou vazio = sem limite)
  amount_spent?: string | null // gasto acumulado contra o limite, em centavos
  is_prepay_account?: boolean
  account_status?: number
  funding_source_details?: { display_string?: string | null } | null
}

export interface Saldo {
  limite: number | null
  gasto_acumulado: number
  restante_limite: number | null
  saldo_pre_pago: number | null
  disponivel: number | null
  orcamento_diario: number
  dias_restantes: number | null
  alerta: boolean
  conta_ativa: boolean
}

const centavos = (v?: string | null) => {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n / 100 : 0
}

/** "Saldo disponível (R$127,99 BRL)" -> 127.99. Texto da própria Meta; null se o formato mudar. */
export function lerSaldoPrePago(texto?: string | null): number | null {
  const m = String(texto ?? '').match(/R\$\s*([\d.]+,\d{2})/)
  if (!m) return null
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** orcamentoDiario = soma dos orçamentos diários ativos, em reais. */
export function calcularSaldo(conta: ContaMeta, orcamentoDiario: number): Saldo {
  const limite = centavos(conta.spend_cap) > 0 ? centavos(conta.spend_cap) : null
  const gasto = centavos(conta.amount_spent)
  const restante = limite === null ? null : Math.max(0, round2(limite - gasto))
  const prePago = conta.is_prepay_account
    ? lerSaldoPrePago(conta.funding_source_details?.display_string)
    : null
  const candidatos = [restante, prePago].filter((v): v is number => v !== null)
  const disponivel = candidatos.length ? Math.min(...candidatos) : null
  const dias =
    disponivel !== null && orcamentoDiario > 0
      ? Math.floor((disponivel / orcamentoDiario) * 10) / 10
      : null
  return {
    limite,
    gasto_acumulado: round2(gasto),
    restante_limite: restante,
    saldo_pre_pago: prePago,
    disponivel,
    orcamento_diario: round2(orcamentoDiario),
    dias_restantes: dias,
    alerta: dias !== null && dias < DIAS_ALERTA,
    conta_ativa: conta.account_status === 1,
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

export const reais = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Texto do sino e parâmetros do modelo de WhatsApp (sem dado de cliente). */
export function montarAviso(s: Saldo) {
  const dias = s.dias_restantes === null ? '?' : String(s.dias_restantes).replace('.', ',')
  const parametros = [reais(s.disponivel), dias, reais(s.orcamento_diario)]
  const sino =
    `Faltam ${reais(s.disponivel)} na conta de anúncios da Meta, cerca de ${dias} dia(s) ` +
    `no ritmo de ${reais(s.orcamento_diario)} por dia. Suba o limite ou adicione saldo no Gerenciador.`
  return { parametros, sino }
}
