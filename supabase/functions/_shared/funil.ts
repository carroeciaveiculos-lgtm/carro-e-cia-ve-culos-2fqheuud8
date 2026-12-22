// Contas e textos do relatório do funil (21/12/2026, Etapa 5). Um lugar só para a tela
// (src/lib/funil.ts reexporta) e para o e-mail semanal, para os dois nunca divergirem.
// Meta e Google medem "conversa" de jeitos diferentes: nunca somar os dois.

export type Plataforma = 'meta' | 'google'

export interface Investimento {
  plataforma: Plataforma
  gasto: number | null
  conversas: number | null
  cliques: number | null
  coletado_em: string | null
}

export interface NumerosCanal {
  leads: number
  qualificados: number
  visitas: number
  vendas: number
  /** null quando a pessoa não pode ver valores. */
  valor: number | null
}

export interface Funil {
  inicio: string
  fim: string
  ve_valores: boolean
  investimento: Investimento[]
  canais: ({ canal: string } & NumerosCanal)[]
  campanhas: {
    canal: Plataforma
    campanha: string | null
    nome: string | null
    leads: number
    qualificados: number
    vendas: number
  }[]
  intencoes: Record<string, number>
  com_carro: number
  vendas_sem_valor: number
  vendidos_sem_registro: number
  qualificados_desde: string | null
  eventos: { plataforma: Plataforma; evento: string; status: string; total: number }[] | null
}

export const NOME_PLATAFORMA: Record<Plataforma, string> = { meta: 'Meta', google: 'Google' }

export const NOME_CANAL: Record<string, string> = {
  meta: 'Anúncio da Meta',
  google: 'Anúncio do Google',
  site: 'Site',
  whatsapp_direto: 'WhatsApp direto',
  napista: 'NaPista',
  webmotors: 'Webmotors',
  olx: 'OLX',
  mercadolivre: 'Mercado Livre',
  icarros: 'iCarros',
  redes_sociais: 'Facebook/Instagram (sem anúncio)',
  indicacao: 'Indicação',
  cliente_de_porta: 'Cliente de porta',
  ligacao: 'Ligação',
  cliente_antigo: 'Cliente antigo',
  prospeccao: 'Prospecção',
  feirao: 'Feirão',
  outros: 'Outros canais',
  sem_origem: 'Lead sem origem',
  sem_lead: 'Sem lead ligado',
}

export const nomeCanal = (canal: string) => NOME_CANAL[canal] ?? canal

export function totais(f: Funil): NumerosCanal {
  const soma = (campo: 'leads' | 'qualificados' | 'visitas' | 'vendas') =>
    f.canais.reduce((t, c) => t + c[campo], 0)
  return {
    leads: soma('leads'),
    qualificados: soma('qualificados'),
    visitas: soma('visitas'),
    vendas: soma('vendas'),
    valor: f.ve_valores ? f.canais.reduce((t, c) => t + Number(c.valor ?? 0), 0) : null,
  }
}

const dividir = (gasto: number | null, n: number | null) =>
  gasto != null && n ? Number(gasto) / n : null

export interface LinhaPlataforma extends NumerosCanal {
  plataforma: Plataforma
  /** null = a coleta não cobre o período; a tela diz isso em vez de mostrar zero. */
  gasto: number | null
  conversas: number | null
  porConversa: number | null
  porQualificado: number | null
  porVenda: number | null
  /** Coleta parou antes do fim do período. Dia da última, para avisar. */
  incompletaDesde: string | null
}

const diaBrasilia = (iso: string) =>
  new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

export function porPlataforma(f: Funil, hoje: string): LinhaPlataforma[] {
  return f.investimento.map((i) => {
    const c = f.canais.find((x) => x.canal === i.plataforma)
    const coletadoEm = i.coletado_em ? diaBrasilia(i.coletado_em) : null
    const semColeta = !coletadoEm || coletadoEm < f.inicio
    // Os números de um dia só fecham no dia seguinte.
    const cobre = coletadoEm !== null && (coletadoEm > f.fim || coletadoEm >= hoje)
    const gasto = semColeta ? null : Number(i.gasto ?? 0)
    const conversas = semColeta ? null : Number(i.conversas ?? 0)
    return {
      plataforma: i.plataforma,
      gasto,
      conversas,
      leads: c?.leads ?? 0,
      qualificados: c?.qualificados ?? 0,
      visitas: c?.visitas ?? 0,
      vendas: c?.vendas ?? 0,
      valor: c?.valor ?? (f.ve_valores ? 0 : null),
      porConversa: dividir(gasto, conversas),
      porQualificado: dividir(gasto, c?.qualificados ?? 0),
      porVenda: dividir(gasto, c?.vendas ?? 0),
      incompletaDesde: !semColeta && !cobre ? coletadoEm : null,
    }
  })
}

// PERÍODOS: datas 'AAAA-MM-DD' puras, contadas em UTC para o fuso de quem abre não mudar o dia.
export const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const hojeEmBrasilia = (agora = new Date()) => diaBrasilia(agora.toISOString())

/** Segunda-feira da semana do dia informado. */
export const segundaDaSemana = (dia: string) =>
  somarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7))

export const dataBR = (dia: string) => dia.split('-').reverse().join('/')

export const moeda = (v: number | null | undefined) =>
  v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Tudo o que impede ler os números ao pé da letra, em frases prontas. */
export function avisos(f: Funil, hoje: string): string[] {
  const lista: string[] = []
  for (const p of porPlataforma(f, hoje)) {
    const nome = NOME_PLATAFORMA[p.plataforma]
    if (p.gasto === null) lista.push(`${nome}: sem coleta de investimento neste período.`)
    else if (p.incompletaDesde)
      lista.push(
        `${nome}: investimento coletado só até ${dataBR(p.incompletaDesde)}; o gasto real é maior.`,
      )
  }
  const canal = (id: string) => f.canais.find((c) => c.canal === id)
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
  const semOrigem = canal('sem_origem')?.leads ?? 0
  if (semOrigem) lista.push(`${plural(semOrigem, 'lead entrou', 'leads entraram')} sem origem.`)
  const semLead = canal('sem_lead')?.vendas ?? 0
  if (semLead)
    lista.push(
      `${plural(semLead, 'venda não tem', 'vendas não têm')} lead ligado, então não dá para saber de qual anúncio veio.`,
    )
  if (f.vendidos_sem_registro)
    lista.push(
      `${plural(f.vendidos_sem_registro, 'carro vendido ainda não foi conciliado', 'carros vendidos ainda não foram conciliados')} e não entra na conta de vendas.`,
    )
  if (f.vendas_sem_valor)
    lista.push(`${plural(f.vendas_sem_valor, 'venda está', 'vendas estão')} sem o valor negociado.`)
  if (!f.qualificados_desde) lista.push('Ainda não há nenhum lead qualificado registrado.')
  else if (f.qualificados_desde > f.inicio)
    lista.push(`Leads qualificados são contados desde ${dataBR(f.qualificados_desde)}.`)
  return lista
}
