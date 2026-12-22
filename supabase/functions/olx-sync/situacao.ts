// Situação real dos anúncios na OLX (só leitura). Partes puras, sem rede, para poder testar.
// Fontes: /anuncio/api/published_ads.html e /destaque/bumps_get.html (lidas em 22/12/2026).

export interface AnuncioOlx {
  id?: string | number | null
  list_id?: string | number | null
  status?: string | null
  url?: string | null
}

export interface DestaqueOlx {
  id?: string | number | null
  reason?: string | null
  // A tabela da documentação usa snake_case e os exemplos usam camelCase: aceitamos os dois.
  last_bumps?: unknown
  lastBumps?: unknown
  next_bumps?: unknown
  nextBumps?: unknown
  nextBump?: unknown
}

export interface SituacaoVeiculo {
  veiculo_id: string
  list_id: string | null
  status: string
  url: string | null
  // null = a OLX não informou (não é o mesmo que "sem destaque")
  destaque: boolean | null
}

const SETE_DIAS = 7 * 24 * 60 * 60 * 1000

const datas = (v: unknown): number[] =>
  (Array.isArray(v) ? v : v ? [v] : []).map((d) => Date.parse(String(d))).filter(Number.isFinite)

// O destaque vale 7 dias a partir de cada aplicação; com aplicação futura marcada, segue em uso.
export function destaqueAtivo(d: DestaqueOlx | undefined, agora: number): boolean | null {
  if (!d) return null
  if (d.reason === 'NOT_FOUND') return false
  if (d.reason) return null
  const ultimas = datas(d.last_bumps ?? d.lastBumps)
  const proximas = datas(d.next_bumps ?? d.nextBumps ?? d.nextBump)
  if (!ultimas.length && !proximas.length) return null
  return ultimas.some((t) => agora - t < SETE_DIAS) || proximas.some((t) => t > agora)
}

// Liga cada anúncio da OLX ao nosso veículo: pelo nosso id curto ou, na falta, pelo list_id.
export function montarSituacao(
  anuncios: AnuncioOlx[],
  ligacoes: { id: number; veiculo_id: string; list_id: string | null }[],
  destaques: Map<string, DestaqueOlx>,
  agora: number,
): { veiculos: SituacaoVeiculo[]; sem_ligacao: number } {
  const porId = new Map(ligacoes.map((l) => [String(l.id), l.veiculo_id]))
  const porLista = new Map(
    ligacoes.filter((l) => l.list_id).map((l) => [String(l.list_id), l.veiculo_id]),
  )
  const saida = new Map<string, SituacaoVeiculo>()
  let sem_ligacao = 0
  for (const a of anuncios) {
    const list_id = a.list_id != null ? String(a.list_id) : null
    const veiculo_id =
      (list_id ? porLista.get(list_id) : undefined) ?? porId.get(String(a.id ?? ''))
    const status = String(a.status ?? '')
    if (!veiculo_id) {
      if (status === 'published') sem_ligacao++
      continue
    }
    // Um veículo pode ter anúncio antigo apagado e outro no ar: o que está no ar vence.
    if (saida.get(veiculo_id)?.status === 'published') continue
    saida.set(veiculo_id, {
      veiculo_id,
      list_id,
      status,
      url: a.url ?? null,
      destaque:
        status === 'published' && list_id ? destaqueAtivo(destaques.get(list_id), agora) : null,
    })
  }
  return { veiculos: [...saida.values()], sem_ligacao }
}
