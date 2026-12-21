import type { CriativoAds, DesempenhoDiario, PublicoDiario } from '@/services/ads-monitoramento'

// Contas e regras da aba Monitoramento de Campanhas (18/12/2026). Tudo aqui é regra fixa e
// explicável (sem IA): a Dryka pediu para saber o que "funcionou", e "funcionou" = conversa
// iniciada no WhatsApp (métrica da Meta onsite_conversion.messaging_conversation_started_7d).

export type Formato = 'imagem' | 'carrossel' | 'video' | 'outro'
export type Plataforma = 'meta' | 'google'

export const ROTULO_PLATAFORMA: Record<Plataforma, string> = {
  meta: 'Meta (Facebook e Instagram)',
  google: 'Google Ads',
}

export const ROTULO_FORMATO: Record<Formato, string> = {
  imagem: 'Imagem',
  carrossel: 'Carrossel',
  video: 'Vídeo',
  outro: 'Outro',
}

// No Google (20/12/2026) a coleta grava 'outro' para o anúncio de texto da Pesquisa e 'imagem'
// para o grupo da Performance Max (que é um veículo, com várias imagens).
export function rotuloFormato(plataforma: Plataforma, formato: Formato): string {
  if (plataforma === 'google') {
    if (formato === 'outro') return 'Texto (Pesquisa)'
    if (formato === 'imagem') return 'Performance Max'
  }
  return ROTULO_FORMATO[formato]
}

// Fase 3 (20/12/2026): objetivo e padrão de nomes. Regra fixa tirada do NOME do anúncio e da
// campanha; nada é gravado nas plataformas. Padrão combinado: CEC_<MÊS>_<Formato>_<Objetivo>_<Tema>
// (ex.: CEC_DEZ_Imagem_Venda_HB20X_2021), que a maior parte dos anúncios da Meta já segue.
export type Objetivo = 'venda' | 'consignacao' | 'troca' | 'institucional' | 'outros'

export const ROTULO_OBJETIVO: Record<Objetivo, string> = {
  venda: 'Venda de estoque',
  consignacao: 'Consignação / venda do carro do cliente',
  troca: 'Troca e financiamento',
  institucional: 'Institucional',
  outros: 'Sem objetivo no nome',
}

const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export function objetivoDoNome(nome: string | null, campanha: string | null): Objetivo {
  const t = semAcento(`${nome ?? ''} ${campanha ?? ''}`)
  if (/consigna|vender meu|vender ou|captacao/.test(t)) return 'consignacao'
  if (/troca|financ/.test(t)) return 'troca'
  if (/institucional/.test(t)) return 'institucional'
  if (/venda|estoque|carrossel|picape|suv|sedan|hatch|leads/.test(t)) return 'venda'
  return 'outros'
}

export const PADRAO_NOME = 'CEC_<MÊS>_<Formato>_<Objetivo>_<Tema>'
const REGEX_PADRAO =
  /^cec_[a-z]{3}_(imagem|carrossel|video)_(venda|consignacao|troca|institucional)_[^_\s]+/

export const segueOPadrao = (nome: string) => REGEX_PADRAO.test(semAcento(nome))

// Limites das etiquetas. Abaixo de MIN_IMPRESSOES o anúncio quase não foi mostrado: não dá para
// julgar. Vencedor precisa de pelo menos MIN_CONVERSAS_VENCEDOR conversas e custo por conversa
// igual ou menor que o da conta no período.
export const MIN_IMPRESSOES = 1000
export const MIN_CONVERSAS_VENCEDOR = 10
export const AMOSTRA_PEQUENA_CONVERSAS = 30

export type Etiqueta = 'vencedor' | 'em_teste' | 'pouca_entrega' | 'sem_conversa'

export const ROTULO_ETIQUETA: Record<Etiqueta, string> = {
  vencedor: 'Vencedor',
  em_teste: 'Em teste',
  pouca_entrega: 'Pouca entrega',
  sem_conversa: 'Gasta sem conversa',
}

export const EXPLICA_ETIQUETA: Record<Etiqueta, string> = {
  vencedor: `${MIN_CONVERSAS_VENCEDOR} conversas ou mais e custo por conversa igual ou menor que o da conta no período.`,
  em_teste: 'Já teve entrega, mas ainda não tem conversas suficientes para virar padrão.',
  pouca_entrega: `Menos de ${MIN_IMPRESSOES.toLocaleString('pt-BR')} impressões: a plataforma quase não mostrou. Não dá para julgar.`,
  sem_conversa:
    'Gastou o equivalente a duas conversas da conta (ou mais) sem nenhuma conversa iniciada.',
}

export interface LinhaAnuncio {
  anuncio_id: string
  plataforma: Plataforma
  objetivo: Objetivo
  nomeNoPadrao: boolean
  nome: string
  campanha_id: string | null
  campanha_nome: string | null
  conjunto_nome: string | null
  formato: Formato
  titulo: string | null
  texto: string | null
  imagem_url: string | null
  status: string | null
  gasto: number
  impressoes: number
  cliques: number
  conversas: number
  leads: number
  ctr: number | null // cliques no link / impressões, em %
  custoConversa: number | null
  etiqueta: Etiqueta
}

export interface Totais {
  gasto: number
  impressoes: number
  cliques: number
  conversas: number
  leads: number
  ctr: number | null
  custoConversa: number | null
}

const n = (v: unknown) => {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

export const dividir = (a: number, b: number) => (b > 0 ? a / b : null)

export function somarPorAnuncio(
  desempenho: DesempenhoDiario[],
  criativos: CriativoAds[],
  leadsPorAnuncio: Record<string, number>,
): { linhas: LinhaAnuncio[]; totais: Totais } {
  const soma = new Map<
    string,
    { gasto: number; impressoes: number; cliques: number; conversas: number }
  >()
  for (const d of desempenho) {
    const s = soma.get(d.anuncio_id) ?? { gasto: 0, impressoes: 0, cliques: 0, conversas: 0 }
    s.gasto += n(d.gasto)
    s.impressoes += n(d.impressoes)
    s.cliques += n(d.cliques)
    s.conversas += n(d.conversas)
    soma.set(d.anuncio_id, s)
  }
  const porId = new Map(criativos.map((c) => [c.anuncio_id, c]))

  const totais: Totais = {
    gasto: 0,
    impressoes: 0,
    cliques: 0,
    conversas: 0,
    leads: 0,
    ctr: null,
    custoConversa: null,
  }
  for (const [id, s] of soma) {
    totais.gasto += s.gasto
    totais.impressoes += s.impressoes
    totais.cliques += s.cliques
    totais.conversas += s.conversas
    totais.leads += leadsPorAnuncio[id] ?? 0
  }
  totais.ctr = dividir(totais.cliques * 100, totais.impressoes)
  totais.custoConversa = dividir(totais.gasto, totais.conversas)

  const linhas: LinhaAnuncio[] = [...soma.entries()].map(([id, s]) => {
    const c = porId.get(id)
    const nome = c?.nome || `Anúncio ${id}`
    const plataforma: Plataforma = c?.plataforma === 'google' ? 'google' : 'meta'
    const custoConversa = dividir(s.gasto, s.conversas)
    let etiqueta: Etiqueta = 'em_teste'
    if (s.impressoes < MIN_IMPRESSOES) etiqueta = 'pouca_entrega'
    else if (
      s.conversas >= MIN_CONVERSAS_VENCEDOR &&
      custoConversa !== null &&
      (totais.custoConversa === null || custoConversa <= totais.custoConversa)
    )
      etiqueta = 'vencedor'
    else if (
      s.conversas === 0 &&
      totais.custoConversa !== null &&
      s.gasto >= 2 * totais.custoConversa
    )
      etiqueta = 'sem_conversa'
    return {
      anuncio_id: id,
      plataforma,
      objetivo: objetivoDoNome(nome, c?.campanha_nome ?? null),
      // O padrão de nomes vale para a Meta; no Google o nome vem do grupo de anúncios.
      nomeNoPadrao: plataforma === 'google' || segueOPadrao(nome),
      nome,
      campanha_id: c?.campanha_id ?? null,
      campanha_nome: c?.campanha_nome ?? null,
      conjunto_nome: c?.conjunto_nome ?? null,
      formato: (c?.formato as Formato) || 'outro',
      titulo: c?.titulo ?? null,
      texto: c?.texto ?? null,
      imagem_url: c?.imagem_url ?? null,
      status: c?.status ?? null,
      gasto: s.gasto,
      impressoes: s.impressoes,
      cliques: s.cliques,
      conversas: s.conversas,
      leads: leadsPorAnuncio[id] ?? 0,
      ctr: dividir(s.cliques * 100, s.impressoes),
      custoConversa,
      etiqueta,
    }
  })
  linhas.sort((a, b) => b.conversas - a.conversas || b.gasto - a.gasto)
  return { linhas, totais }
}

export interface LinhaGrupo {
  chave: string
  rotulo: string
  gasto: number
  impressoes: number
  cliques: number
  conversas: number
  ctr: number | null
  custoConversa: number | null
  pctGasto: number | null
  pctConversas: number | null
}

function fecharGrupos(mapa: Map<string, LinhaGrupo>): LinhaGrupo[] {
  const lista = [...mapa.values()]
  const gastoTotal = lista.reduce((s, l) => s + l.gasto, 0)
  const convTotal = lista.reduce((s, l) => s + l.conversas, 0)
  for (const l of lista) {
    l.ctr = dividir(l.cliques * 100, l.impressoes)
    l.custoConversa = dividir(l.gasto, l.conversas)
    l.pctGasto = dividir(l.gasto * 100, gastoTotal)
    l.pctConversas = dividir(l.conversas * 100, convTotal)
  }
  return lista.sort((a, b) => b.conversas - a.conversas || b.gasto - a.gasto)
}

function novoGrupo(chave: string, rotulo: string): LinhaGrupo {
  return {
    chave,
    rotulo,
    gasto: 0,
    impressoes: 0,
    cliques: 0,
    conversas: 0,
    ctr: null,
    custoConversa: null,
    pctGasto: null,
    pctConversas: null,
  }
}

export function somarPorFormato(linhas: LinhaAnuncio[]): LinhaGrupo[] {
  const mapa = new Map<string, LinhaGrupo>()
  for (const l of linhas) {
    const g = mapa.get(l.formato) ?? novoGrupo(l.formato, rotuloFormato(l.plataforma, l.formato))
    g.gasto += l.gasto
    g.impressoes += l.impressoes
    g.cliques += l.cliques
    g.conversas += l.conversas
    mapa.set(l.formato, g)
  }
  return fecharGrupos(mapa)
}

export function somarPorObjetivo(linhas: LinhaAnuncio[]): LinhaGrupo[] {
  const mapa = new Map<string, LinhaGrupo>()
  for (const l of linhas) {
    const g = mapa.get(l.objetivo) ?? novoGrupo(l.objetivo, ROTULO_OBJETIVO[l.objetivo])
    g.gasto += l.gasto
    g.impressoes += l.impressoes
    g.cliques += l.cliques
    g.conversas += l.conversas
    mapa.set(l.objetivo, g)
  }
  return fecharGrupos(mapa)
}

// Comparação com o período anterior de mesmo tamanho (relatório semanal: 7 dias x 7 dias antes).
export interface Comparacao {
  gasto: number | null
  conversas: number | null
  custoConversa: number | null
  ctr: number | null
}

const variacao = (atual: number | null, antes: number | null) =>
  atual === null || antes === null || antes === 0 ? null : ((atual - antes) / antes) * 100

export function compararTotais(atual: Totais, anterior: Totais): Comparacao {
  return {
    gasto: variacao(atual.gasto, anterior.gasto),
    conversas: variacao(atual.conversas, anterior.conversas),
    custoConversa: variacao(atual.custoConversa, anterior.custoConversa),
    ctr: variacao(atual.ctr, anterior.ctr),
  }
}

export const textoVariacao = (v: number | null) =>
  v === null
    ? 'sem base de comparação'
    : `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% vs período anterior`

const SEXO: Record<string, string> = {
  male: 'Homens',
  female: 'Mulheres',
  unknown: 'Não informado',
}

const POSICAO: Record<string, string> = {
  feed: 'Feed',
  story: 'Stories',
  instagram_stories: 'Stories',
  facebook_stories: 'Stories',
  instagram_reels: 'Reels',
  facebook_reels: 'Reels',
  facebook_reels_overlay: 'Reels (sobreposição)',
  instagram_explore: 'Explorar',
  instagram_explore_grid_home: 'Explorar (grade)',
  instagram_profile_feed: 'Feed do perfil',
  marketplace: 'Marketplace',
  video_feeds: 'Feed de vídeos',
  search: 'Busca',
  right_hand_column: 'Coluna da direita',
  instream_video: 'Vídeo in-stream',
  messenger_inbox: 'Caixa do Messenger',
  an_classic: 'Rede de público',
  rewarded_video: 'Vídeo com recompensa',
}
const REDE: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  messenger: 'Messenger',
  audience_network: 'Audience Network',
  threads: 'Threads',
}

export function rotuloPublico(dimensao: PublicoDiario['dimensao'], chave: string): string {
  const [a, b] = chave.split('|')
  if (dimensao === 'idade_sexo')
    return `${SEXO[b] ?? b} · ${a === 'Unknown' ? 'idade não informada' : `${a} anos`}`
  return `${REDE[a] ?? a} · ${POSICAO[b] ?? (b ?? '').replace(/_/g, ' ')}`
}

export function somarPublico(
  publico: PublicoDiario[],
  dimensao: PublicoDiario['dimensao'],
): LinhaGrupo[] {
  const mapa = new Map<string, LinhaGrupo>()
  for (const p of publico) {
    if (p.dimensao !== dimensao) continue
    const g = mapa.get(p.chave) ?? novoGrupo(p.chave, rotuloPublico(dimensao, p.chave))
    g.gasto += n(p.gasto)
    g.impressoes += n(p.impressoes)
    g.cliques += n(p.cliques)
    g.conversas += n(p.conversas)
    mapa.set(p.chave, g)
  }
  return fecharGrupos(mapa)
}

export interface ResumoCopy {
  melhorObjetivo: LinhaGrupo | null
  foraDoPadrao: number
  melhores: LinhaAnuncio[]
  piores: LinhaAnuncio[]
  melhorFormato: LinhaGrupo | null
  publicoTop: LinhaGrupo | null
  posicaoTop: LinhaGrupo | null
  amostraPequena: boolean
}

// Resumo para a copywriter: só fatos tirados dos números, sem opinião de IA.
export function montarResumoCopy(
  linhas: LinhaAnuncio[],
  formatos: LinhaGrupo[],
  idadeSexo: LinhaGrupo[],
  posicoes: LinhaGrupo[],
  totais: Totais,
  objetivos: LinhaGrupo[] = [],
): ResumoCopy {
  const comConversa = linhas.filter((l) => l.conversas >= 3 && l.custoConversa !== null)
  const melhores = [...comConversa]
    .sort((a, b) => (a.custoConversa ?? 0) - (b.custoConversa ?? 0))
    .slice(0, 3)
  const idsMelhores = new Set(melhores.map((l) => l.anuncio_id))
  const piores = linhas
    .filter((l) => l.impressoes >= MIN_IMPRESSOES && l.gasto > 0 && !idsMelhores.has(l.anuncio_id))
    .sort((a, b) => {
      // sem conversa primeiro (pelo gasto), depois o custo por conversa mais alto
      if (a.conversas === 0 && b.conversas === 0) return b.gasto - a.gasto
      if (a.conversas === 0) return -1
      if (b.conversas === 0) return 1
      return (b.custoConversa ?? 0) - (a.custoConversa ?? 0)
    })
    .slice(0, 3)
  const melhorEntre = (grupos: LinhaGrupo[]) =>
    [...grupos]
      .filter((g) => g.conversas >= 3 && g.custoConversa !== null)
      .sort((a, b) => (a.custoConversa ?? 0) - (b.custoConversa ?? 0))[0] ?? null
  return {
    melhorObjetivo: melhorEntre(objetivos),
    foraDoPadrao: linhas.filter((l) => !l.nomeNoPadrao).length,
    melhores,
    piores,
    melhorFormato: melhorEntre(formatos),
    publicoTop: idadeSexo.find((g) => g.conversas > 0) ?? null,
    posicaoTop: melhorEntre(posicoes),
    amostraPequena: totais.conversas < AMOSTRA_PEQUENA_CONVERSAS,
  }
}

export const moeda = (v: number | null) =>
  v === null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const inteiro = (v: number) => Math.round(v).toLocaleString('pt-BR')
export const pct = (v: number | null, casas = 1) =>
  v === null
    ? '—'
    : `${v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: casas })}%`
