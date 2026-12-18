// Check-list dos termos de entrada e de entrega do veículo (18/12/2026).
// Regras puras: a tela (ChecklistTermoForm) guarda o estado e a function
// gerar-pdf-contrato recebe só o texto pronto em `campos`.

export type StatusItem = '' | 'ok' | 'obs' | 'na'

export interface ItemChecklist {
  id: string
  grupo: string
  label: string
}

export const ITENS_CHECKLIST: ItemChecklist[] = [
  { id: 'lataria', grupo: 'Parte externa', label: 'Lataria (amassados e riscos)' },
  { id: 'pintura', grupo: 'Parte externa', label: 'Pintura' },
  { id: 'parachoques', grupo: 'Parte externa', label: 'Para-choques' },
  { id: 'vidros', grupo: 'Parte externa', label: 'Vidros e para-brisa' },
  { id: 'retrovisores', grupo: 'Parte externa', label: 'Retrovisores' },
  { id: 'farois', grupo: 'Parte externa', label: 'Faróis e lanternas' },
  { id: 'rodas', grupo: 'Parte externa', label: 'Rodas' },
  { id: 'pneus', grupo: 'Parte externa', label: 'Pneus e estepe' },
  { id: 'bancos', grupo: 'Parte interna', label: 'Bancos e forração' },
  { id: 'painel', grupo: 'Parte interna', label: 'Painel' },
  { id: 'luzes', grupo: 'Parte interna', label: 'Luzes de alerta com o motor ligado' },
  { id: 'ar', grupo: 'Parte interna', label: 'Ar-condicionado' },
  { id: 'som', grupo: 'Parte interna', label: 'Som e multimídia' },
  { id: 'eletricos', grupo: 'Parte interna', label: 'Vidros e travas elétricas' },
  { id: 'cintos', grupo: 'Parte interna', label: 'Cintos de segurança' },
  { id: 'partida', grupo: 'Funcionamento (sem desmontar)', label: 'Partida' },
  { id: 'ruidos', grupo: 'Funcionamento (sem desmontar)', label: 'Ruídos' },
  { id: 'vazamentos', grupo: 'Funcionamento (sem desmontar)', label: 'Vazamentos aparentes' },
  { id: 'marchas', grupo: 'Funcionamento (sem desmontar)', label: 'Engate das marchas' },
]

export const ITENS_ENTREGUES = [
  'Chave principal',
  'Chave reserva',
  'Manual do proprietário',
  'Livro de revisões',
  'Macaco',
  'Chave de roda',
  'Triângulo',
  'Tapetes',
]

export const NIVEIS_COMBUSTIVEL = ['Reserva', '1/4', '1/2', '3/4', 'Cheio']

export const MOTIVOS_ENTREGA = [
  'Venda ao comprador',
  'Devolução ao proprietário (fim ou cancelamento da consignação)',
  'Outro',
]

export interface ChecklistTermoState {
  km: string
  combustivel: string
  itens: Record<string, { status: StatusItem; obs: string }>
  avarias: string
  entregues: string[]
  outrosItens: string
  observacoes: string
  motivo: string
}

export function checklistVazio(): ChecklistTermoState {
  const itens: ChecklistTermoState['itens'] = {}
  for (const i of ITENS_CHECKLIST) itens[i.id] = { status: '', obs: '' }
  return {
    km: '',
    combustivel: '',
    itens,
    avarias: '',
    entregues: [],
    outrosItens: '',
    observacoes: '',
    motivo: '',
  }
}

const STATUS_TEXTO: Record<Exclude<StatusItem, ''>, string> = {
  ok: 'OK',
  obs: 'Com observação',
  na: 'Não se aplica',
}

/** Devolve a lista de problemas que impedem gerar o termo (vazia = pode gerar). */
export function validarChecklist(s: ChecklistTermoState, exigeMotivo: boolean): string[] {
  const erros: string[] = []
  if (!/^\d[\d.]*$/.test(s.km.trim())) erros.push('Informe a quilometragem (só números).')
  if (!s.combustivel) erros.push('Escolha o nível de combustível.')
  const semStatus = ITENS_CHECKLIST.filter((i) => !s.itens[i.id]?.status)
  if (semStatus.length)
    erros.push(`Marque todos os itens do check-list (faltam ${semStatus.length}).`)
  const semObs = ITENS_CHECKLIST.filter(
    (i) => s.itens[i.id]?.status === 'obs' && !s.itens[i.id].obs.trim(),
  )
  if (semObs.length)
    erros.push(`Descreva a observação de: ${semObs.map((i) => i.label).join(', ')}.`)
  if (exigeMotivo && !s.motivo) erros.push('Escolha o motivo da entrega.')
  return erros
}

/** Texto que vai para os marcadores do modelo. */
export function montarCamposChecklist(s: ChecklistTermoState): Record<string, string> {
  const linhas: string[] = []
  let grupoAtual = ''
  for (const i of ITENS_CHECKLIST) {
    if (i.grupo !== grupoAtual) {
      grupoAtual = i.grupo
      linhas.push(`${i.grupo}:`)
    }
    const it = s.itens[i.id]
    const status = it?.status ? STATUS_TEXTO[it.status] : 'não marcado'
    const obs = it?.status === 'obs' && it.obs.trim() ? ` (${it.obs.trim()})` : ''
    linhas.push(`- ${i.label}: ${status}${obs}`)
  }
  const entregues = [...s.entregues]
  if (s.outrosItens.trim()) entregues.push(s.outrosItens.trim())
  return {
    km_atual: s.km.trim(),
    nivel_combustivel: s.combustivel,
    checklist: linhas.join('\n'),
    avarias: s.avarias.trim() || 'Nenhuma anotada.',
    itens_entregues: entregues.length ? entregues.join(', ') : 'Nenhum item entregue.',
    observacoes: s.observacoes.trim() || '-',
    ...(s.motivo ? { motivo_entrega: s.motivo } : {}),
  }
}
