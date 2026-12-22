// Regras puras da tela inicial do painel (/admin). Sem acesso ao banco:
// recebem as linhas já buscadas por src/services/dashboard.ts e devolvem os
// números. Auditoria de 15/12/2026: a versão anterior classificava a origem por
// pedaço de texto ("ig", "ml"), misturava todo o histórico sem período e
// deixava o status "agendamento" fora dos cartões.

export type PeriodoDashboard = 'hoje' | '7d' | 'mes' | '90d' | 'tudo'

export const PERIODOS: { id: PeriodoDashboard; rotulo: string }[] = [
  { id: 'hoje', rotulo: 'Hoje' },
  { id: '7d', rotulo: 'Últimos 7 dias' },
  { id: 'mes', rotulo: 'Mês atual' },
  { id: '90d', rotulo: 'Últimos 90 dias' },
  { id: 'tudo', rotulo: 'Desde o início' },
]

export const PERIODO_PADRAO: PeriodoDashboard = 'mes'

// Brasília está em UTC-3 o ano todo (sem horário de verão desde 2019).
const OFFSET_BRASILIA_MS = 3 * 60 * 60 * 1000
const DIA_MS = 24 * 60 * 60 * 1000

/** Início do período em UTC (null = sem limite). "Hoje" e "Mês" seguem o relógio de Brasília. */
export function inicioDoPeriodo(periodo: PeriodoDashboard, agora: Date = new Date()): Date | null {
  if (periodo === 'tudo') return null
  if (periodo === '7d') return new Date(agora.getTime() - 7 * DIA_MS)
  if (periodo === '90d') return new Date(agora.getTime() - 90 * DIA_MS)
  // Data "de parede" em Brasília, representada num Date em UTC.
  const parede = new Date(agora.getTime() - OFFSET_BRASILIA_MS)
  const ano = parede.getUTCFullYear()
  const mes = parede.getUTCMonth()
  const dia = periodo === 'hoje' ? parede.getUTCDate() : 1
  return new Date(Date.UTC(ano, mes, dia) + OFFSET_BRASILIA_MS)
}

/**
 * Lê data do banco. Colunas `timestamp without time zone` (leads.created_at,
 * leads.updated_at) chegam sem fuso e são gravadas em UTC: sem este cuidado o
 * navegador as leria como hora local (3 h de diferença).
 */
export function lerDataBanco(valor: string | null | undefined): Date | null {
  if (!valor) return null
  let v = valor.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v += 'T00:00:00Z'
  v = v.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00')
  const temFuso = /([zZ]|[+-]\d{2}:?\d{2})$/.test(v)
  const d = new Date(temFuso ? v : `${v}Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

function dentroDoPeriodo(data: Date | null, inicio: Date | null): boolean {
  if (!data) return false
  return inicio === null || data.getTime() >= inicio.getTime()
}

// Valores reais de `leads.origem` (conferidos no banco em 15/12/2026), por valor exato.
const ORIGENS: Record<string, string> = {
  facebook_ads: 'Facebook Ads',
  instagram_ads: 'Instagram Ads',
  facebook: 'Facebook/Instagram orgânico',
  instagram: 'Facebook/Instagram orgânico',
  facebook_marketplace: 'Facebook/Instagram orgânico',
  whatsapp_organico: 'WhatsApp orgânico',
  whatsapp: 'WhatsApp orgânico',
  clara: 'WhatsApp orgânico',
  google_ads: 'Google Ads',
  webmotors: 'Webmotors',
  napista: 'NaPista',
  mercadolivre: 'Mercado Livre',
  mercado_livre: 'Mercado Livre',
  olx: 'OLX',
  icarros: 'iCarros',
  indicacao: 'Indicação',
  cliente_de_porta: 'Cliente de porta',
  ligacao: 'Ligação',
  cliente_antigo: 'Cliente antigo',
  prospeccao: 'Prospecção',
  feirao: 'Feirão',
  // 16/12/2026: lead que veio de link de veículo compartilhado (/s/<slug>).
  site_compartilhamento: 'Compartilhamento',
}

export function classificarOrigem(
  origem: string | null | undefined,
  source?: string | null,
): string {
  for (const valor of [origem, source]) {
    const v = (valor || '').trim().toLowerCase()
    if (!v || v === 'skalo_import' || v === 'importacao_planilha') continue
    if (ORIGENS[v]) return ORIGENS[v]
    if (v.startsWith('site')) return 'Site'
  }
  return 'Outros'
}

export interface LeadDashboard {
  status: string | null
  origem: string | null
  source: string | null
  motivo_perda: string | null
  created_at: string | null
  updated_at: string | null
  /** Dia da venda registrada (AAAA-MM-DD), quando há registro. */
  data_venda?: string | null
}

export const STATUS_PENDENTE = ['novo', 'pendente']
export const STATUS_EM_ATENDIMENTO = ['em_contato', 'agendamento', 'negociando']

const norm = (s: string | null | undefined) => (s || '').trim().toLowerCase()

/** Lead marcado como duplicado ao juntar cadastros (motivo de perda "duplicado"). */
export function ehDuplicado(l: Pick<LeadDashboard, 'motivo_perda'>): boolean {
  return norm(l.motivo_perda).startsWith('duplicad')
}

export interface OrigemLinha {
  name: string
  total: number
  vendidos: number
}

export interface MetricasLeads {
  pendentes: number
  pendentesMais24h: number
  emAtendimento: number
  leadsNoPeriodo: number
  fechadosDaCoorte: number
  conversaoPct: number
  vendasNoPeriodo: number
  duplicadosIgnorados: number
  porOrigem: OrigemLinha[]
}

/**
 * - Pendentes e Em atendimento: situação de AGORA (não dependem do período).
 * - Leads no período / por origem / conversão: leads CRIADOS no período (inclui
 *   os importados do Skalo, que guardam a data original), sem os duplicados.
 * - Vendas no período: leads em "fechado" pela data da venda registrada; sem
 *   registro (vendas antigas), aproxima pela última atualização do lead.
 */
export function calcularMetricasLeads(
  leads: LeadDashboard[],
  periodo: PeriodoDashboard,
  agora: Date = new Date(),
): MetricasLeads {
  const inicio = inicioDoPeriodo(periodo, agora)
  const limite24h = agora.getTime() - DIA_MS
  let pendentes = 0
  let pendentesMais24h = 0
  let emAtendimento = 0
  let leadsNoPeriodo = 0
  let fechadosDaCoorte = 0
  let vendasNoPeriodo = 0
  let duplicadosIgnorados = 0
  const origens: Record<string, OrigemLinha> = {}

  for (const l of leads) {
    if (ehDuplicado(l)) {
      duplicadosIgnorados++
      continue
    }
    const status = norm(l.status)
    const criado = lerDataBanco(l.created_at)

    if (STATUS_PENDENTE.includes(status)) {
      pendentes++
      if (criado && criado.getTime() < limite24h) pendentesMais24h++
    }
    if (STATUS_EM_ATENDIMENTO.includes(status)) emAtendimento++
    // Meio-dia de Brasília: dia sem hora não pode cair no dia anterior.
    const vendido = l.data_venda
      ? new Date(`${l.data_venda}T12:00:00-03:00`)
      : lerDataBanco(l.updated_at)
    if (status === 'fechado' && dentroDoPeriodo(vendido, inicio)) {
      vendasNoPeriodo++
    }

    if (dentroDoPeriodo(criado, inicio)) {
      leadsNoPeriodo++
      const nome = classificarOrigem(l.origem, l.source)
      if (!origens[nome]) origens[nome] = { name: nome, total: 0, vendidos: 0 }
      origens[nome].total++
      if (status === 'fechado') {
        fechadosDaCoorte++
        origens[nome].vendidos++
      }
    }
  }

  return {
    pendentes,
    pendentesMais24h,
    emAtendimento,
    leadsNoPeriodo,
    fechadosDaCoorte,
    conversaoPct: leadsNoPeriodo > 0 ? (fechadosDaCoorte / leadsNoPeriodo) * 100 : 0,
    vendasNoPeriodo,
    duplicadosIgnorados,
    porOrigem: Object.values(origens).sort((a, b) => b.total - a.total),
  }
}

export interface VeiculoDashboard {
  status: string | null
  fotos: unknown
  created_at: string | null
  entrada_estoque_em: string | null
  data_venda: string | null
}

export interface MetricasEstoque {
  ativos: number
  semFoto: number
  parados30d: number
  vendidosNoPeriodo: number
  vendidosSemData: number
}

export function calcularMetricasEstoque(
  veiculos: VeiculoDashboard[],
  periodo: PeriodoDashboard,
  agora: Date = new Date(),
): MetricasEstoque {
  const inicio = inicioDoPeriodo(periodo, agora)
  const limite30d = agora.getTime() - 30 * DIA_MS
  const r: MetricasEstoque = {
    ativos: 0,
    semFoto: 0,
    parados30d: 0,
    vendidosNoPeriodo: 0,
    vendidosSemData: 0,
  }
  for (const v of veiculos) {
    const status = norm(v.status)
    if (status === 'disponivel') {
      r.ativos++
      if (!Array.isArray(v.fotos) || v.fotos.length === 0) r.semFoto++
      // Data real de entrada no estoque; cai para created_at só se faltar.
      const entrada = lerDataBanco(v.entrada_estoque_em) ?? lerDataBanco(v.created_at)
      if (entrada && entrada.getTime() < limite30d) r.parados30d++
    } else if (status === 'vendido') {
      const venda = lerDataBanco(v.data_venda)
      if (!venda) r.vendidosSemData++
      else if (dentroDoPeriodo(venda, inicio)) r.vendidosNoPeriodo++
    }
  }
  return r
}

export type SituacaoSync = 'ok' | 'com_erro' | 'atrasado' | 'nunca'

export const STATUS_SYNC_OK = ['success', 'sucesso']
export const STATUS_SYNC_ERRO = ['erro', 'error']
export const STATUS_SYNC_AVISO = ['warning']
const SYNC_ATRASADO_MS = 48 * 60 * 60 * 1000
/** Com batimento: "parado" depois de 3 rodadas perdidas, nunca menos de 1 hora. */
const RODADAS_PERDIDAS = 3
const MIN_ATRASO_RODADA_MS = 60 * 60 * 1000

export interface SituacaoSyncEntrada {
  /** Último registro no sync_log (só existe quando houve anúncio para mexer). */
  ultimaSincronizacao: string | null
  erros24h: number
  /** Última rodada do robô (integracao_batimentos), mesmo sem nada para mexer. */
  ultimaRodada?: string | null
  resultadoRodada?: string | null
  intervaloEsperadoMin?: number | null
}

/**
 * Situação de um portal no painel. Desde 15/12/2026 o robô anota cada rodada
 * (integracao_batimentos): com essa anotação, "atrasado" quer dizer que o robô parou de rodar,
 * e não que ficou sem anúncio para mexer. Sem anotação, vale a regra antiga das 48 h.
 */
export function situacaoSync(s: SituacaoSyncEntrada, agora: Date = new Date()): SituacaoSync {
  const rodada = lerDataBanco(s.ultimaRodada ?? null)
  if (rodada) {
    const intervaloMs = Math.max(1, s.intervaloEsperadoMin ?? 10) * 60 * 1000
    const limite = Math.max(RODADAS_PERDIDAS * intervaloMs, MIN_ATRASO_RODADA_MS)
    if (agora.getTime() - rodada.getTime() > limite) return 'atrasado'
    if (s.resultadoRodada === 'erro' || s.erros24h > 0) return 'com_erro'
    return 'ok'
  }
  const d = lerDataBanco(s.ultimaSincronizacao)
  if (!d) return 'nunca'
  if (agora.getTime() - d.getTime() > SYNC_ATRASADO_MS) return 'atrasado'
  if (s.erros24h > 0) return 'com_erro'
  return 'ok'
}
