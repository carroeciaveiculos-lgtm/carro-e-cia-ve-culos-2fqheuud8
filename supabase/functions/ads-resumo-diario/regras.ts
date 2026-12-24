// Regras puras do resumo diário dos anúncios (24/12/2026, pedido da Dryka). Sem rede e sem banco,
// para poder testar com `deno test`. Nenhum dado de cliente passa por aqui: só números agregados
// dos anúncios e os nomes que a própria equipe deu a eles.

export interface LinhaAnuncio {
  plataforma: 'meta' | 'google'
  nome: string
  conjunto: string | null
  gasto: number
  cliques: number
  conversas: number
}

export interface VeiculoEstoque {
  modelo: string
  ano: number
}

export interface SaldoResumo {
  disponivel: number | null
  dias_restantes: number | null
}

/** Gasto mínimo para entrar em "gastou sem conversa" (evita listar centavos). */
export const GASTO_MINIMO_SEM_CONVERSA = 3
const TOP = 3
const MAX_PARAMETRO = 220

export const reais = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ')

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`)

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')

const NOMES_ESPECIAIS: Record<string, string> = { FPACE: 'F-Pace' }

/** Só palavras de letras com mais de 3 letras viram "Maiúscula": BMW, SUV, HB20X ficam como estão. */
function capitalizar(texto: string) {
  return texto
    .split(' ')
    .filter(Boolean)
    .map((p) => {
      if (NOMES_ESPECIAIS[p.toUpperCase()]) return NOMES_ESPECIAIS[p.toUpperCase()]
      return /^[A-Za-zÀ-ÿ]{4,}$/.test(p) ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p
    })
    .join(' ')
}

const ehCaptacao = (conjunto: string | null) => /CAPTA[CÇ]/i.test(conjunto ?? '')

interface NomeLido {
  curto: string
  /** Chave do veículo (modelo + ano) quando o anúncio é de um carro só. */
  veiculo: { chave: string; rotulo: string } | null
}

function chaveVeiculo(modelo: string, ano: number) {
  return { chave: `${normalizar(modelo)}${ano}`, rotulo: `${capitalizar(modelo)} ${ano}` }
}

/** Ano do estoque quando o modelo aparece uma vez só (anúncio sem ano no nome, ex.: FPACE). */
function anoPeloEstoque(modelo: string, estoque: VeiculoEstoque[]) {
  const alvo = normalizar(modelo)
  const achados = estoque.filter((v) => normalizar(v.modelo.split(' ')[0]) === alvo)
  return achados.length === 1 ? achados[0].ano : null
}

export function lerNome(linha: LinhaAnuncio, estoque: VeiculoEstoque[] = []): NomeLido {
  return linha.plataforma === 'google' ? lerNomeGoogle(linha.nome) : lerNomeMeta(linha, estoque)
}

function lerNomeMeta(linha: LinhaAnuncio, estoque: VeiculoEstoque[]): NomeLido {
  let nome = linha.nome.replace(/\s+[—-]\s+(Cópia|Copia|Captação|Captacao)\s*$/i, '').trim()

  // Carrosséis de vários carros: "TR-B | Carrossel | SUVs, Sedans..." vira "Carrossel TR-B".
  if (nome.includes(' | ')) {
    const [primeiro] = nome.split(' | ')
    const curto = /carrossel/i.test(nome) ? `Carrossel ${primeiro.trim()}` : primeiro.trim()
    return { curto, veiculo: null }
  }

  nome = nome
    .replace(/^CEC_[A-Z]{3}_/i, '')
    .replace(/^(Imagem|Video|Vídeo|Carrossel_Individual|Carrossel)_/i, '')
    .replace(/^Venda_/i, '')
    .replace(/^Consignacao_/i, 'Consignação_')
    .replace(/^Avaliacao_/i, 'Avaliação_')
    .replace(/_[A-Z]{3}\d[A-Z0-9]\d{2}$/i, '') // placa no fim do nome
    .replace(/_/g, ' ')
  let curto = capitalizar(nome)

  const generico = /^(Consignação|Avaliação)\b/.test(curto) || ehCaptacao(linha.conjunto)
  if (ehCaptacao(linha.conjunto))
    curto = `Captação ${curto.replace(/^(Consignação|Avaliação)\s+/, '')}`
  if (generico) return { curto, veiculo: null }

  const palavras = nome.split(' ').filter(Boolean)
  const ultimo = palavras[palavras.length - 1]
  const modelo = palavras[0]
  let ano = /^\d{4}$/.test(ultimo) ? Number(ultimo) : null
  if (ano === null) ano = anoPeloEstoque(modelo, estoque)
  return { curto, veiculo: ano && modelo ? chaveVeiculo(modelo, ano) : null }
}

function lerNomeGoogle(nomeOriginal: string): NomeLido {
  // Anúncio por carro: "CEC - [LEADS] - [JEEP RENEGADE Longitude 1.8 Flex/2021]".
  const m = nomeOriginal.match(/\[([^\]]+)\/(\d{4})\]\s*$/)
  if (m) {
    const palavras = m[1].split(' ').filter(Boolean)
    const ano = Number(m[2])
    const duasMarcas =
      /^(LAND|RANGE)$/i.test(palavras[0] ?? '') && /^ROVER$/i.test(palavras[1] ?? '')
    const marca = duasMarcas ? palavras.slice(0, 2).join(' ') : (palavras[0] ?? '')
    const modelo = (duasMarcas ? palavras[2] : palavras[1]) ?? marca
    return {
      curto: `${capitalizar(marca)} ${capitalizar(modelo)} ${ano}`,
      // Modelo que começa com número (120iA) fica com a marca na frente, para ser reconhecível.
      veiculo: /^\d/.test(modelo)
        ? { ...chaveVeiculo(modelo, ano), rotulo: `${capitalizar(marca)} ${modelo} ${ano}` }
        : chaveVeiculo(modelo, ano),
    }
  }
  // Demais: "G4 | Sedans e Hatches automaticos · anúncio 833959707572".
  let nome = nomeOriginal.replace(/\s*·\s*anúncio\s+\d+\s*$/i, '').trim()
  if (nome.includes(' | ')) nome = nome.split(' | ').slice(1).join(' ').trim()
  return { curto: nome, veiculo: null }
}

/** O WhatsApp recusa parâmetro com quebra de linha, tab ou mais de 4 espaços seguidos. */
export function limparParametro(texto: string) {
  let t = texto.replace(/\s+/g, ' ').trim()
  if (t.length > MAX_PARAMETRO) {
    const corte = t.lastIndexOf('; ', MAX_PARAMETRO - 1)
    t = corte > 0 ? t.slice(0, corte) : `${t.slice(0, MAX_PARAMETRO - 1)}…`
  }
  return t || '—'
}

const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

const soma = (linhas: LinhaAnuncio[], campo: 'gasto' | 'cliques' | 'conversas') =>
  linhas.reduce((t, l) => t + (Number(l[campo]) || 0), 0)

export interface EntradaResumo {
  ontem: string // AAAA-MM-DD (Brasília)
  anteontem: string
  linhasOntem: LinhaAnuncio[]
  linhasAnteontem: LinhaAnuncio[]
  estoque: VeiculoEstoque[]
  saldo: SaldoResumo | null
}

/** Os 9 parâmetros do modelo `resumo_anuncios_diario`, na ordem do texto. */
export function montarResumo(e: EntradaResumo): string[] {
  const meta = e.linhasOntem.filter((l) => l.plataforma === 'meta' && l.gasto > 0)
  const google = e.linhasOntem.filter((l) => l.plataforma === 'google' && l.gasto > 0)
  const googleAntes = e.linhasAnteontem.filter((l) => l.plataforma === 'google')
  const nome = (l: LinhaAnuncio) => lerNome(l, e.estoque)

  // 2. Saldo
  let saldo = 'não consegui ler agora'
  if (e.saldo?.disponivel != null) {
    const dias =
      e.saldo.dias_restantes == null
        ? ''
        : ` (cerca de ${String(e.saldo.dias_restantes).replace('.', ',')} dia${e.saldo.dias_restantes === 1 ? '' : 's'})`
    saldo = `${reais(e.saldo.disponivel)} para gastar${dias}`
  }

  // 3. Meta, totais
  const gMeta = soma(meta, 'gasto')
  const cMeta = soma(meta, 'conversas')
  const metaTotais =
    meta.length === 0
      ? 'sem gasto ontem'
      : `${reais(gMeta)} gastos | ${plural(cMeta, 'conversa', 'conversas')} | ` +
        (cMeta > 0 ? `${reais(gMeta / cMeta)} por conversa` : 'nenhuma conversa')

  // 4. Mais conversas (Meta)
  const comConversa = meta
    .filter((l) => l.conversas > 0)
    .sort((a, b) => b.conversas - a.conversas || a.gasto - b.gasto)
    .slice(0, TOP)
    .map((l) =>
      l.conversas === 1
        ? `${nome(l).curto} 1 (${reais(l.gasto)})`
        : `${nome(l).curto} ${l.conversas} (${reais(l.gasto / l.conversas)} cada)`,
    )
  const maisConversas = comConversa.length ? comConversa.join('; ') : 'nenhuma ontem'

  // 5. Gastou sem conversa (Meta)
  const semConversa = meta
    .filter((l) => l.conversas === 0 && l.gasto >= GASTO_MINIMO_SEM_CONVERSA)
    .sort((a, b) => b.gasto - a.gasto)
    .slice(0, TOP)
    .map((l) => `${nome(l).curto} ${reais(l.gasto)}`)
  const gastouSem = semConversa.length
    ? semConversa.join('; ')
    : `nenhum acima de ${reais(GASTO_MINIMO_SEM_CONVERSA)}`

  // 6. Google, totais
  const gGoogle = soma(google, 'gasto')
  const kGoogle = soma(google, 'cliques')
  const googleTotais =
    google.length === 0
      ? 'sem gasto ontem'
      : `${reais(gGoogle)} gastos | ${plural(kGoogle, 'clique', 'cliques')} | ` +
        (kGoogle > 0 ? `${reais(gGoogle / kGoogle)} por clique` : 'nenhum clique')

  // 7. Conversas do Google já confirmadas: o Google fecha o dia com 1 dia de atraso.
  const cAntes = soma(googleAntes, 'conversas')
  const gAntes = soma(googleAntes, 'gasto')
  const confirmadas =
    cAntes > 0
      ? `${dataCurta(e.anteontem)}, ${plural(cAntes, 'conversa', 'conversas')}, ${reais(gAntes / cAntes)} cada`
      : `${dataCurta(e.anteontem)}, nenhuma conversa`

  // 8. Mais cliques (Google)
  const cliques = google
    .filter((l) => l.cliques > 0)
    .sort((a, b) => b.cliques - a.cliques)
    .slice(0, TOP)
    .map((l) => `${nome(l).curto} (${l.cliques})`)
  const maisCliques = cliques.length ? cliques.join('; ') : 'nenhum clique ontem'

  // 9. Por veículo (Meta + Google), os 3 que mais gastaram.
  const porVeiculo = new Map<string, { rotulo: string; gasto: number; conversas: number }>()
  for (const l of [...meta, ...google]) {
    const v = nome(l).veiculo
    if (!v) continue
    const atual = porVeiculo.get(v.chave) ?? { rotulo: v.rotulo, gasto: 0, conversas: 0 }
    atual.gasto += l.gasto
    atual.conversas += l.conversas
    porVeiculo.set(v.chave, atual)
  }
  const veiculos = [...porVeiculo.values()]
    .sort((a, b) => b.gasto - a.gasto)
    .slice(0, TOP)
    .map(
      (v) =>
        `${v.rotulo} ${reais(v.gasto)} e ${v.conversas > 0 ? plural(v.conversas, 'conversa', 'conversas') : 'nenhuma conversa'}`,
    )
  const veiculosTexto = veiculos.length ? veiculos.join('; ') : 'nenhum anúncio de carro ontem'

  return [
    dataCurta(e.ontem),
    saldo,
    metaTotais,
    maisConversas,
    gastouSem,
    googleTotais,
    confirmadas,
    maisCliques,
    veiculosTexto,
  ].map(limparParametro)
}

// "O que fazer hoje" (24/12/2026, Dryka: "Aprovado"). Lê os últimos 7 dias, por anúncio, e só
// RECOMENDA: nunca pausa nem muda verba. Sem recomendação de pausa (decisão dela em 23/12).
// Limites propostos por nós, não regras da Meta:
// - mais verba: 3 conversas ou mais e custo por conversa abaixo da média da plataforma;
// - trocar foto ou texto: nenhuma conversa e gasto de duas conversas médias (mínimo R$ 25);
// - aguardar: 1 ou 2 conversas com custo abaixo da média (começou bem, ainda é pouco).
export const CONVERSAS_PARA_VERBA = 3
export const GASTO_MINIMO_TROCAR = 25

export function recomendar(linhas7dias: LinhaAnuncio[], estoque: VeiculoEstoque[] = []) {
  const porAnuncio = new Map<
    string,
    { plataforma: string; nome: string; gasto: number; conversas: number }
  >()
  for (const l of linhas7dias) {
    const nome = lerNome(l, estoque).curto
    const chave = `${l.plataforma}:${nome}`
    const a = porAnuncio.get(chave) ?? { plataforma: l.plataforma, nome, gasto: 0, conversas: 0 }
    a.gasto += l.gasto
    a.conversas += l.conversas
    porAnuncio.set(chave, a)
  }
  const anuncios = [...porAnuncio.values()].filter((a) => a.gasto > 0)

  const media: Record<string, number | null> = {}
  for (const plat of ['meta', 'google']) {
    const doPlat = anuncios.filter((a) => a.plataforma === plat)
    const c = doPlat.reduce((t, a) => t + a.conversas, 0)
    media[plat] = c > 0 ? doPlat.reduce((t, a) => t + a.gasto, 0) / c : null
  }

  const verba: string[] = []
  const trocar: string[] = []
  const aguardar: string[] = []
  const custo = (a: { gasto: number; conversas: number }) => a.gasto / a.conversas
  for (const a of [...anuncios].sort((x, y) => y.conversas - x.conversas || y.gasto - x.gasto)) {
    const m = media[a.plataforma]
    if (a.conversas >= CONVERSAS_PARA_VERBA && m !== null && custo(a) < m) {
      verba.push(`🟢 ${a.nome}: mais verba (${a.conversas} conversas, ${reais(custo(a))} cada)`)
    } else if (
      a.conversas > 0 &&
      a.conversas < CONVERSAS_PARA_VERBA &&
      m !== null &&
      custo(a) < m
    ) {
      aguardar.push(`🔵 ${a.nome}: começou bem, aguardar`)
    }
  }
  for (const a of [...anuncios].sort((x, y) => y.gasto - x.gasto)) {
    const m = media[a.plataforma]
    const limite = Math.max(GASTO_MINIMO_TROCAR, m === null ? 0 : 2 * m)
    if (a.conversas === 0 && a.gasto >= limite)
      trocar.push(`🟡 ${a.nome}: trocar foto ou texto (${reais(a.gasto)} sem conversa)`)
  }
  const escolhidas = [...verba.slice(0, 2), ...trocar.slice(0, 2), ...aguardar.slice(0, 1)]
  // No máximo 3, sem deixar de fora um tipo que apareceu.
  const final: string[] = []
  for (const grupo of [verba, trocar, aguardar]) if (grupo[0]) final.push(grupo[0])
  for (const r of escolhidas) if (final.length < 3 && !final.includes(r)) final.push(r)
  return limparParametro(final.length ? final.join('; ') : 'nada a mudar hoje, seguir como está')
}

/**
 * O WhatsApp aceita até 1024 caracteres no corpo já preenchido. Se passar de `limite`, tira o
 * último item ("; ...") da lista mais longa até caber. Listas: parâmetros 4, 5, 8, 9 e 10.
 */
// 960 deixa folga para o texto fixo do relatorio_conta_anuncios, um pouco diferente do v2.
export const LIMITE_TEXTO = 960
export function caberNoLimite(p: string[], limite = LIMITE_TEXTO) {
  const r = [...p]
  const listas = [3, 4, 7, 8, 9].filter((i) => i < r.length)
  for (let volta = 0; volta < 30 && textoCompleto(r).length > limite; volta++) {
    const i = listas.filter((k) => r[k].includes('; ')).sort((a, b) => r[b].length - r[a].length)[0]
    if (i === undefined) break
    r[i] = r[i].slice(0, r[i].lastIndexOf('; '))
  }
  return r
}

/** O texto como chega no WhatsApp, para o ensaio. Igual aos modelos enviados à Meta. */
export function textoCompleto(p: string[]) {
  const recomendacao = p[9] ? `*O que fazer hoje* (últimos 7 dias): ${p[9]}\n\n` : ''
  const fim = p[9]
    ? 'Detalhes no CRM da Carro e Cia, em Anúncios > Monitoramento de Campanhas. Este resumo só recomenda; nada é mudado nos anúncios sem a equipe.'
    : 'Detalhes no CRM da Carro e Cia, em Anúncios > Monitoramento de Campanhas.'
  return (
    `*Resumo dos anúncios de ontem (${p[0]})*\nSaldo da Meta: ${p[1]}\n\n` +
    `*META*: ${p[2]}\nMais conversas: ${p[3]}\nGastou sem conversa: ${p[4]}\n\n` +
    `*GOOGLE*: ${p[5]}\nConversas já confirmadas: ${p[6]}\nMais cliques: ${p[7]}\n\n` +
    `*Por veículo (Meta + Google)*: ${p[8]}\n\n` +
    recomendacao +
    fim
  )
}
