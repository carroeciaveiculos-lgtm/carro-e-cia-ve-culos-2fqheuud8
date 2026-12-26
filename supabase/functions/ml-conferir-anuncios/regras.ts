// Regras puras da conferência (sem rede, sem banco): dá para testar isoladas.

export interface AnuncioML {
  id: string
  status: string
  sub_status?: string[]
  date_created?: string
  start_time?: string
  stop_time?: string
  last_updated?: string
  listing_type_id?: string
}

export interface Decisao {
  /** Novo status em ml_listings. */
  status: string
  /** O anúncio está visível para o comprador no Mercado Livre. */
  publicado: boolean
  /** Situação exatamente como o Mercado Livre devolveu, ex.: "closed (expired)". */
  situacao: string
  /** Texto para a equipe. Null quando está no ar. */
  motivo: string | null
  /** Fim do anúncio: `stop_time` quando venceu o prazo; senão, a última alteração no Mercado Livre. */
  encerradoEm: string | null
}

const SUB: Record<string, string> = {
  expired: 'o prazo do anúncio venceu',
  deleted: 'o anúncio foi excluído',
  suspended: 'o Mercado Livre suspendeu o anúncio',
  freezed: 'o Mercado Livre congelou o anúncio',
  frozen: 'o Mercado Livre congelou o anúncio',
  out_of_stock: 'o anúncio está sem quantidade disponível',
  waiting_for_patch: 'o Mercado Livre pede uma correção no anúncio',
  picture_download_pending: 'as fotos ainda estão sendo processadas',
  forbidden: 'o Mercado Livre proibiu o anúncio',
}

// Só informam que o anúncio usa vaga do pacote contratado; não explicam nada (visto ao vivo em
// 24/12/2026 em todos os anúncios, no ar ou não).
const INFORMATIVOS = ['pack_quota_assigned']

const PRINCIPAL: Record<string, string> = {
  closed: 'Anúncio encerrado no Mercado Livre',
  paused: 'Anúncio pausado no Mercado Livre',
  under_review: 'Anúncio em revisão pelo Mercado Livre',
  inactive: 'Anúncio inativo no Mercado Livre',
  payment_required: 'Anúncio aguardando pagamento no Mercado Livre',
  not_yet_active: 'Anúncio ainda não ativado pelo Mercado Livre',
}

export function decidir(statusCrm: string, ml: AnuncioML): Decisao {
  const sub = ml.sub_status ?? []
  const situacao = sub.length ? `${ml.status} (${sub.join(', ')})` : ml.status
  const encerrado = ml.status === 'closed' || sub.includes('deleted')
  const publicado = ml.status === 'active' && !encerrado

  if (publicado) {
    // Fila (pending_*), bloqueio e erro de envio são de outro robô: não apagar esse aviso.
    // Só "closed"/"paused" são corrigidos: o Mercado Livre acabou de dizer que está no ar.
    const status = ['closed', 'paused'].includes(statusCrm) ? 'active' : statusCrm
    return { status, publicado, situacao, motivo: null, encerradoEm: null }
  }

  const base = PRINCIPAL[ml.status] ?? `Situação no Mercado Livre: ${ml.status}`
  const detalhes = sub
    .filter((s) => !INFORMATIVOS.includes(s))
    .map((s) => SUB[s] ?? `código "${s}"`)
  const motivo = detalhes.length
    ? `${base}: ${detalhes.join('; ')}.`
    : ml.status === 'closed'
      ? `${base}. O Mercado Livre não informou o motivo.`
      : `${base}.`

  // Pedido em andamento (criar/encerrar) não é atropelado. Atualização pendente de anúncio encerrado
  // sempre falharia, então vira "closed" também.
  const emAndamento = ['pending_create', 'pending_close', 'creating'].includes(statusCrm)
  // Fora do ar sem estar encerrado (pausado, em revisão...): "active" deixa de valer no CRM.
  const status =
    encerrado && !emAndamento ? 'closed' : statusCrm === 'active' ? 'paused' : statusCrm
  return {
    status,
    publicado,
    situacao,
    motivo,
    encerradoEm: !encerrado
      ? null
      : ((sub.includes('expired') ? ml.stop_time : ml.last_updated) ?? ml.last_updated ?? null),
  }
}
