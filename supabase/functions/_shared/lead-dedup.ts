// Trava de duplicidade de lead por telefone/email (12/08/2026, pedido da
// Adriana — achado da auditoria: cada ponto de entrada checava duplicado do
// seu próprio jeito, ou não checava nada, e o mesmo cliente virava vários
// leads soltos, cada um dando início a uma conversa nova com a Clara (SDR IA).
//
// Regra: se já existe um lead ATIVO (status != 'fechado'/'perdido') com o
// mesmo telefone (ou e-mail, se não tiver telefone), reaproveita esse lead em
// vez de criar um novo — mesmo padrão que já existia só pros webhooks da Meta
// em receive-leads. Se o lead encontrado já está fechado ou perdido, cria um
// novo (é um ciclo de venda diferente).

export function normalizarTelefone(telefone: string | null | undefined): string {
  // String(): um portal pode mandar o telefone como número ou objeto; antes isso derrubava o aviso.
  return typeof telefone === 'string' || typeof telefone === 'number'
    ? String(telefone).replace(/\D/g, '')
    : ''
}

const STATUS_TERMINAIS = ['fechado', 'perdido']

/**
 * Todas as formas em que o MESMO número brasileiro pode estar gravado num lead (14/12/2026).
 * A Meta costuma mandar o wa_id sem o 9º dígito (553491234567), os portais e formulários mandam
 * com o 9 (5534991234567) e formulário antigo pode ter ficado sem o 55. A busca exata por um só
 * formato criava lead duplicado e a conversa do cliente sumia do card do portal.
 * Número estrangeiro ou fora do padrão volta só com os próprios dígitos.
 */
export function variantesTelefoneBR(telefone: string | null | undefined): string[] {
  const bruto = normalizarTelefone(telefone)
  if (!bruto) return []
  let d = bruto
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (!d.startsWith('55') || (d.length !== 12 && d.length !== 13)) return [bruto]
  const formas = [d]
  if (d.length === 13 && d[4] === '9') formas.push(`${d.slice(0, 4)}${d.slice(5)}`)
  if (d.length === 12 && /[6-9]/.test(d[4])) formas.push(`${d.slice(0, 4)}9${d.slice(4)}`)
  // As mesmas formas sem o 55 (formulário do site antigo).
  for (const f of [...formas]) formas.push(f.slice(2))
  return [...new Set([bruto, ...formas])]
}

export interface LeadEncontrado {
  id: string
  status: string | null
  observacoes: string | null
  nome?: string | null
  telefone?: string | null
  email?: string | null
}

/**
 * Para avisos sem telefone nem e-mail (chat da OLX): acha o lead ativo do mesmo cliente pelo nome
 * e pelo início do nome do veículo (o assunto do aviso traz o veículo encurtado). Sem nome, só
 * reaproveita lead SEM contato do mesmo veículo, para não colar o aviso no lead de outra pessoa.
 */
export async function encontrarLeadPorNomeVeiculo(
  supabase: any,
  { nome, veiculo }: { nome?: string | null; veiculo?: string | null },
): Promise<LeadEncontrado | null> {
  const n = nome?.trim()
  const v = veiculo?.trim()
  if (!v && !n) return null
  // Escapa os curingas do ilike: o nome/veículo vêm de um e-mail.
  const escapa = (s: string) => s.replace(/[\\%_]/g, '\\$&')
  let q = supabase
    .from('leads')
    .select('id, status, observacoes, nome, telefone, email')
    .order('created_at', { ascending: false })
    .limit(5)
  if (n) q = q.ilike('nome', escapa(n))
  else q = q.is('telefone', null).is('email', null)
  if (v) q = q.ilike('veiculo_interesse', `${escapa(v)}%`)
  const { data } = await q
  return (data ?? []).find((l: { status: string }) => !STATUS_TERMINAIS.includes(l.status)) ?? null
}

export async function encontrarLeadAtivo(
  supabase: any,
  { telefone, email }: { telefone?: string | null; email?: string | null },
): Promise<LeadEncontrado | null> {
  const variantes = variantesTelefoneBR(telefone)

  if (variantes.length) {
    // Com e sem o 9 / o 55; lead já juntado a outro (motivo_perda = duplicado) nunca é escolhido.
    const { data } = await supabase
      .from('leads')
      .select('id, status, observacoes, nome, telefone, email')
      .in('telefone', variantes)
      .or('motivo_perda.is.null,motivo_perda.neq.duplicado')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data && !STATUS_TERMINAIS.includes(data.status)) return data
  }

  if (email) {
    const { data } = await supabase
      .from('leads')
      .select('id, status, observacoes, nome, telefone, email')
      .eq('email', email)
      .or('motivo_perda.is.null,motivo_perda.neq.duplicado')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data && !STATUS_TERMINAIS.includes(data.status)) return data
  }

  return null
}

// ---------------------------------------------------------------------------------------------
// Lead "gêmeo" do mesmo portal (13/12/2026, achado no banco): o mesmo cliente chega por DOIS avisos
// do mesmo portal, um com telefone e outro sem, e virava dois leads.
//   - Mercado Livre: a pergunta no anúncio (sem contato) e o aviso de "pessoa interessada" (com
//     telefone) chegam no mesmo minuto.
//   - OLX: o chat traz o telefone; o e-mail de aviso do mesmo chat não traz.
// As travas por telefone/e-mail não pegam esse caso (um dos lados não tem contato). Aqui se procura,
// entre os leads ATIVOS do mesmo portal criados há pouco, o do mesmo cliente.
// Regra conservadora (melhor um lead a mais do que colar o aviso no lead de outra pessoa):
//   - os dois lados com nome de verdade → o nome tem de bater;
//   - um dos lados sem nome de verdade (ex.: "Pergunta ML 123") → o anúncio/veículo tem de bater.
// ---------------------------------------------------------------------------------------------

export interface CandidatoGemeo {
  id: string
  status: string | null
  observacoes: string | null
  nome: string | null
  telefone: string | null
  email: string | null
  veiculo_id: string | null
  veiculo_interesse: string | null
  created_at: string
}

export interface CriterioGemeo {
  nome?: string | null
  veiculoId?: string | null
  veiculo?: string | null
  /** true: procura o gêmeo QUE TEM telefone/e-mail; false: o gêmeo SEM nenhum contato. */
  gemeoComContato: boolean
}

/** Nome genérico que o sistema põe quando o aviso não traz o nome do cliente. */
export function ehNomeGenerico(nome: string | null | undefined): boolean {
  const n = (nome ?? '').trim()
  return !n || /^(lead\b|pergunta ml\b|cliente\b|sem nome\b)/i.test(n)
}

export function normalizarNome(nome: string | null | undefined): string {
  return (nome ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Mesmo nome; ou o mesmo primeiro nome quando um dos lados só tem o primeiro nome. */
export function nomesBatem(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normalizarNome(a)
  const y = normalizarNome(b)
  if (!x || !y) return false
  if (x === y) return true
  const px = x.split(' ')
  const py = y.split(' ')
  return (px.length === 1 || py.length === 1) && px[0] === py[0]
}

/** Escolhe o gêmeo mais recente que obedece à regra acima. Lógica pura (testável sem banco). */
export function escolherGemeo(
  candidatos: CandidatoGemeo[],
  criterio: CriterioGemeo,
): CandidatoGemeo | null {
  const veiculo = criterio.veiculo?.trim().toLowerCase() || null
  const ordenados = [...candidatos].sort((a, b) => b.created_at.localeCompare(a.created_at))
  for (const c of ordenados) {
    if (STATUS_TERMINAIS.includes(c.status ?? '')) continue
    const temContato = !!(normalizarTelefone(c.telefone) || c.email?.trim())
    if (criterio.gemeoComContato !== temContato) continue
    const nomesReais = !ehNomeGenerico(criterio.nome) && !ehNomeGenerico(c.nome)
    if (nomesReais) {
      if (nomesBatem(criterio.nome, c.nome)) return c
      continue
    }
    const mesmoVeiculo =
      (!!criterio.veiculoId && c.veiculo_id === criterio.veiculoId) ||
      (!!veiculo && (c.veiculo_interesse ?? '').trim().toLowerCase() === veiculo)
    if (mesmoVeiculo) return c
  }
  return null
}

export async function encontrarGemeoRecente(
  supabase: any,
  origem: string,
  janelaHoras: number,
  criterio: CriterioGemeo,
): Promise<CandidatoGemeo | null> {
  if (janelaHoras <= 0) return null
  const desde = new Date(Date.now() - janelaHoras * 3_600_000).toISOString()
  const { data, error } = await supabase
    .from('leads')
    .select(
      'id, status, observacoes, nome, telefone, email, veiculo_id, veiculo_interesse, created_at',
    )
    .eq('origem', origem)
    .gte('created_at', desde)
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) {
    console.error('[lead-dedup] gêmeo recente:', error.message)
    return null
  }
  return escolherGemeo(data ?? [], criterio)
}

/**
 * Campos que faltam no lead existente e que o aviso novo traz (nunca troca um dado que já existe).
 * O nome só é trocado quando o atual é genérico ("Lead olx", "Pergunta ML 123").
 */
export function camposParaCompletar(
  existente: { nome?: string | null; telefone?: string | null; email?: string | null },
  novo: { nome?: string | null; telefone?: string | null; email?: string | null },
): Record<string, string> {
  const campos: Record<string, string> = {}
  if (!normalizarTelefone(existente.telefone) && normalizarTelefone(novo.telefone))
    campos.telefone = novo.telefone as string
  if (!existente.email?.trim() && novo.email?.trim()) campos.email = novo.email.trim().toLowerCase()
  if (ehNomeGenerico(existente.nome) && !ehNomeGenerico(novo.nome)) campos.nome = novo.nome!.trim()
  return campos
}

// Anexa uma nota de "novo contato" às observações existentes, sem apagar
// histórico — quem vê o lead no Kanban precisa saber que o cliente voltou.
export function anexarNotaContato(observacoesAtuais: string | null, origem: string): string {
  const nota = `[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] Novo contato recebido via ${origem} — lead reaproveitado (mesmo telefone/e-mail).`
  return observacoesAtuais ? `${observacoesAtuais}\n${nota}` : nota
}
