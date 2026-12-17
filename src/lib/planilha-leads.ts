// Planilha de leads (17/12/2026, pedido da Adriana): o MESMO modelo serve para exportar
// (Relatórios → Leads) e para importar (botão "Importar" da tela Leads). Uma linha por lead.
// Regras puras, sem banco: ler/montar CSV, entender os cabeçalhos e conferir cada linha.

import { ETAPAS_LEAD } from '@/lib/lead-etapas'
import { normalizarTelefoneBr } from '@/lib/telefone-br'

/** Colunas do modelo, na ordem em que saem na exportação e no modelo para baixar. */
export const COLUNAS_PLANILHA = [
  'Nome',
  'Telefone',
  'E-mail',
  'Etapa',
  'Origem',
  'Vendedor',
  'Veículo de interesse',
  'Temperatura',
  'Motivo da perda',
  'Data de entrada',
  'Observações',
] as const

export type ColunaPlanilha = (typeof COLUNAS_PLANILHA)[number]

/** Coluna que só a exportação tem (o importador ignora). */
export const COLUNA_SO_EXPORTACAO = 'Região (estimada)'

export const LIMITE_LINHAS_IMPORTACAO = 2000

/** Linha de exemplo do modelo. O importador ignora qualquer linha com este nome. */
export const NOME_LINHA_EXEMPLO = 'Cliente Exemplo (apague esta linha)'

export const SOURCE_IMPORTACAO = 'importacao_planilha'

/** Minúsculas, sem acento, sem espaço sobrando. */
export function simplificar(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// Outros nomes aceitos para cada coluna (planilhas feitas à mão ou de outro sistema).
const APELIDOS: Record<ColunaPlanilha, string[]> = {
  Nome: ['nome', 'nome do cliente', 'cliente', 'nome completo'],
  Telefone: ['telefone', 'whatsapp', 'celular', 'fone', 'telefone/whatsapp'],
  'E-mail': ['e-mail', 'email'],
  Etapa: ['etapa', 'status', 'fase', 'etapa do funil'],
  Origem: ['origem', 'canal', 'canal de origem', 'fonte'],
  Vendedor: ['vendedor', 'responsavel', 'atendente', 'vendedor responsavel'],
  'Veículo de interesse': ['veiculo de interesse', 'veiculo', 'interesse', 'carro de interesse'],
  Temperatura: ['temperatura'],
  'Motivo da perda': ['motivo da perda', 'motivo de perda', 'motivo'],
  'Data de entrada': ['data de entrada', 'data', 'data de criacao', 'criado em', 'entrada'],
  Observações: ['observacoes', 'observacao', 'obs', 'anotacoes'],
}

/** Para cada coluna do modelo, a posição dela na planilha (ou -1 se não veio). */
export function mapearCabecalho(cabecalho: string[]): Record<ColunaPlanilha, number> {
  const simples = cabecalho.map((c) => simplificar(c.replace(/^\uFEFF/, '')))
  const mapa = {} as Record<ColunaPlanilha, number>
  for (const coluna of COLUNAS_PLANILHA) {
    mapa[coluna] = simples.findIndex((c) => APELIDOS[coluna].includes(c))
  }
  return mapa
}

/** Lê CSV com vírgula ou ponto e vírgula (o Excel em português salva com ponto e vírgula). */
export function lerCsv(texto: string): string[][] {
  const limpo = (texto || '').replace(/^\uFEFF/, '')
  const primeira = limpo.split(/\r?\n/, 1)[0] || ''
  const sep = (primeira.match(/;/g) || []).length > (primeira.match(/,/g) || []).length ? ';' : ','
  const linhas: string[][] = []
  let linha: string[] = []
  let campo = ''
  let aspas = false
  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i]
    if (aspas) {
      if (c === '"') {
        if (limpo[i + 1] === '"') {
          campo += '"'
          i++
        } else aspas = false
      } else campo += c
    } else if (c === '"') aspas = true
    else if (c === sep) {
      linha.push(campo)
      campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpo[i + 1] === '\n') i++
      linha.push(campo)
      linhas.push(linha)
      linha = []
      campo = ''
    } else campo += c
  }
  if (campo !== '' || linha.length) {
    linha.push(campo)
    linhas.push(linha)
  }
  return linhas.filter((l) => l.some((v) => v.trim() !== ''))
}

/** CSV com ponto e vírgula e marca de UTF-8: abre certo no Excel em português. */
export function montarCsv(linhas: (string | number | null | undefined)[][]): string {
  const corpo = linhas
    .map((l) => l.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\r\n')
  return `\uFEFF${corpo}`
}

export function baixarCsv(nomeArquivo: string, conteudo: string) {
  const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nomeArquivo
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** Modelo vazio para baixar: cabeçalho + 1 linha de exemplo com dados fictícios. */
export function montarModeloCsv(): string {
  return montarCsv([
    [...COLUNAS_PLANILHA],
    [
      NOME_LINHA_EXEMPLO,
      '(34) 90000-0000',
      'exemplo@exemplo.com',
      'Em Contato',
      'OLX',
      '',
      'Onix 2020',
      'Morno',
      '',
      '17/12/2026',
      'Linha de exemplo: o sistema ignora esta linha.',
    ],
  ])
}

/** Etapa pelo código ("em_contato") ou pelo nome da coluna do Kanban ("Em Contato"). */
export function lerEtapa(texto: string): string | null {
  const t = simplificar(texto)
  if (!t) return 'novo'
  const extra: Record<string, string> = {
    venda: 'fechado',
    vendido: 'fechado',
    vendas: 'fechado',
    agendado: 'agendamento',
    visita: 'visita',
    lead: 'novo',
    novo: 'novo',
  }
  if (extra[t]) return extra[t]
  const etapa = ETAPAS_LEAD.find(
    (e) =>
      simplificar(e.id) === t ||
      simplificar(e.title) === t ||
      simplificar(e.id.replace('_', ' ')) === t,
  )
  return etapa ? etapa.id : null
}

export function nomeDaEtapa(status: string | null | undefined): string {
  return ETAPAS_LEAD.find((e) => e.id === status)?.title || status || ''
}

export function lerTemperatura(texto: string): string | null {
  const t = simplificar(texto)
  if (!t) return 'frio'
  return ['frio', 'morno', 'quente'].includes(t) ? t : null
}

/** "OLX" -> "olx", "Mercado Livre" -> "mercado_livre". Vazio -> origem da importação. */
export function lerOrigem(texto: string): string {
  const t = simplificar(texto)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
  return t || SOURCE_IMPORTACAO
}

/** dd/mm/aaaa, dd/mm/aaaa hh:mm ou aaaa-mm-dd. Vazio -> null (o banco usa a hora da importação). */
export function lerDataEntrada(texto: string, agora: Date = new Date()): Date | null | 'invalida' {
  const t = (texto || '').trim()
  if (!t) return null
  let d: Date | null = null
  const br = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/)
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/)
  if (br) {
    const ano = Number(br[3].length === 2 ? `20${br[3]}` : br[3])
    const temHora = br[4] !== undefined
    d = new Date(
      ano,
      Number(br[2]) - 1,
      Number(br[1]),
      temHora ? Number(br[4]) : 12,
      temHora ? Number(br[5]) : 0,
    )
    if (d.getDate() !== Number(br[1]) || d.getMonth() !== Number(br[2]) - 1) return 'invalida'
  } else if (iso) {
    const temHora = iso[4] !== undefined
    d = new Date(
      Number(iso[1]),
      Number(iso[2]) - 1,
      Number(iso[3]),
      temHora ? Number(iso[4]) : 12,
      temHora ? Number(iso[5]) : 0,
    )
    if (d.getDate() !== Number(iso[3]) || d.getMonth() !== Number(iso[2]) - 1) return 'invalida'
  }
  if (!d || Number.isNaN(d.getTime())) return 'invalida'
  if (d.getTime() > agora.getTime() + 60_000) return 'invalida'
  if (d.getFullYear() < 2000) return 'invalida'
  return d
}

export function formatarDataEntrada(valor: string | null | undefined): string {
  if (!valor) return ''
  const v = valor.replace(' ', 'T')
  const d = new Date(/([zZ]|[+-]\d{2}:?\d{2})$/.test(v) ? v : `${v}Z`)
  if (Number.isNaN(d.getTime())) return ''
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`
}

export interface VendedorPlanilha {
  id: string
  nome: string
}

export interface LeadParaImportar {
  linha: number
  nome: string
  telefone: string
  email: string | null
  status: string
  origem: string
  responsavel_id: string | null
  veiculo_interesse: string | null
  temperatura: string
  motivo_perda: string | null
  created_at: string | null
  observacoes: string | null
  /** Avisos que não impedem a importação (ex.: vendedor não encontrado). */
  avisos: string[]
}

export interface LinhaRecusada {
  linha: number
  motivo: string
}

export interface ResultadoConferencia {
  prontos: LeadParaImportar[]
  recusadas: LinhaRecusada[]
  /** Colunas obrigatórias que faltam no cabeçalho. */
  faltando: ColunaPlanilha[]
  ignoradasExemplo: number
}

/** Confere a planilha linha a linha. Não consulta o banco (duplicado no CRM é conferido depois). */
export function conferirPlanilha(
  linhas: string[][],
  vendedores: VendedorPlanilha[],
  agora: Date = new Date(),
): ResultadoConferencia {
  const resultado: ResultadoConferencia = {
    prontos: [],
    recusadas: [],
    faltando: [],
    ignoradasExemplo: 0,
  }
  if (!linhas.length) {
    resultado.faltando = ['Nome', 'Telefone']
    return resultado
  }
  const mapa = mapearCabecalho(linhas[0])
  resultado.faltando = (['Nome', 'Telefone'] as ColunaPlanilha[]).filter((c) => mapa[c] < 0)
  if (resultado.faltando.length) return resultado

  const valor = (l: string[], c: ColunaPlanilha) => (mapa[c] >= 0 ? (l[mapa[c]] || '').trim() : '')
  const porNome = new Map(vendedores.map((v) => [simplificar(v.nome), v.id]))
  const vistos = new Map<string, number>()

  linhas.slice(1).forEach((l, i) => {
    const numero = i + 2 // linha 1 é o cabeçalho, como no Excel
    const nome = valor(l, 'Nome')
    if (nome === NOME_LINHA_EXEMPLO) {
      resultado.ignoradasExemplo++
      return
    }
    const recusar = (motivo: string) => resultado.recusadas.push({ linha: numero, motivo })
    if (!nome) return recusar('sem nome')
    const telefone = normalizarTelefoneBr(valor(l, 'Telefone'))
    if (!telefone) return recusar('telefone inválido (use DDD + número)')
    const chave = telefone.length === 13 ? telefone.slice(0, 4) + telefone.slice(5) : telefone
    if (vistos.has(chave)) return recusar(`telefone repetido (igual à linha ${vistos.get(chave)})`)
    const status = lerEtapa(valor(l, 'Etapa'))
    if (!status) return recusar(`etapa desconhecida "${valor(l, 'Etapa')}"`)
    const temperatura = lerTemperatura(valor(l, 'Temperatura'))
    if (!temperatura)
      return recusar(
        `temperatura desconhecida "${valor(l, 'Temperatura')}" (use Frio, Morno ou Quente)`,
      )
    const data = lerDataEntrada(valor(l, 'Data de entrada'), agora)
    if (data === 'invalida')
      return recusar(`data de entrada inválida "${valor(l, 'Data de entrada')}" (use dd/mm/aaaa)`)

    const avisos: string[] = []
    let responsavel: string | null = null
    const vendedor = valor(l, 'Vendedor')
    if (vendedor) {
      responsavel = porNome.get(simplificar(vendedor)) || null
      if (!responsavel) avisos.push(`vendedor "${vendedor}" não encontrado: entra sem responsável`)
    }
    const motivo = valor(l, 'Motivo da perda')
    const email = valor(l, 'E-mail')

    vistos.set(chave, numero)
    resultado.prontos.push({
      linha: numero,
      nome: nome.slice(0, 200),
      telefone,
      email: email ? email.slice(0, 200) : null,
      status,
      origem: lerOrigem(valor(l, 'Origem')),
      responsavel_id: responsavel,
      veiculo_interesse: valor(l, 'Veículo de interesse').slice(0, 300) || null,
      temperatura,
      motivo_perda: status === 'perdido' ? motivo.slice(0, 300) || 'Importado de planilha' : null,
      created_at: data ? data.toISOString() : null,
      observacoes: valor(l, 'Observações').slice(0, 2000) || null,
      avisos,
    })
  })
  return resultado
}

/**
 * Formas do mesmo número que podem estar no banco: com e sem o 9 depois do DDD, e com e sem o 55
 * (formulários antigos do site gravavam o número cru).
 */
export function variantesDoTelefone(telefone: string): string[] {
  const v = new Set([telefone])
  if (telefone.length === 13) v.add(telefone.slice(0, 4) + telefone.slice(5))
  if (telefone.length === 12 && /[6-9]/.test(telefone[4]))
    v.add(`${telefone.slice(0, 4)}9${telefone.slice(4)}`)
  for (const t of [...v]) v.add(t.slice(2))
  return [...v]
}
