// "Minha lista de hoje" na tela inicial do painel (Fase A, 15/12/2026).
// Regras puras, sem banco: o service busca os dados e estas funções decidem o
// que vira tarefa. Nenhum nome, telefone ou texto de mensagem sai daqui: cada
// tarefa leva só o código do lead (8 primeiros caracteres), a origem e o tempo.

import { classificarOrigem, lerDataBanco } from '@/lib/dashboard-metricas'

/** Mesmos 30 minutos e 7 dias da função leads_sem_clara_verificar do banco. */
export const CLARA_ESPERA_MIN = 30
export const CLARA_JANELA_DIAS = 7
/** Prazo para a equipe responder um lead novo: 2 h (confirmado pela Dryka em 15/12/2026). */
export const PRAZO_RESPOSTA_HUMANA_H = 2

export const PREFIXO_NOTA_CLARA_SEM_TELEFONE = '💡 Sugestão da Clara (lead sem telefone)'
const STATUS_ENVIO_OK = ['enviado', 'entregue', 'lido']
const STATUS_NOVO = ['novo', 'pendente']
const STATUS_ENCERRADO = ['fechado', 'perdido']
const STATUS_VISITA_INATIVA = [
  'cancelado',
  'nao_compareceu',
  'realizado',
  'concluido',
  'compareceu',
]

export interface LeadLista {
  id: string
  status: string | null
  origem: string | null
  source: string | null
  created_at: string | null
  tem_telefone: boolean
}

export interface MensagemLista {
  lead_id: string
  sender: string | null
  status_envio: string | null
  created_at: string | null
}

export interface VisitaLista {
  id: string
  lead_id: string | null
  data_hora: string | null
  status: string | null
  tipo: string | null
}

export type CategoriaSemClara =
  | 'sem_contato'
  | 'contato_nao_chegou'
  | 'sem_telefone_sem_nota'
  | 'cliente_sem_resposta'

export const ROTULO_CATEGORIA: Record<CategoriaSemClara, string> = {
  sem_contato: 'ninguém falou com o cliente',
  contato_nao_chegou: 'a mensagem não chegou',
  sem_telefone_sem_nota: 'sem telefone e sem sugestão da Clara',
  cliente_sem_resposta: 'o cliente escreveu e ficou sem resposta',
}

export interface TarefaLead {
  leadId: string
  codigo: string
  origem: string
  /** Desde quando está esperando. */
  desde: Date
  detalhe?: string
}

export interface TarefaVisita {
  id: string
  leadId: string | null
  codigo: string | null
  quando: Date
  tipo: string
  amanha: boolean
}

const origemDe = (l: LeadLista) => {
  const nome = classificarOrigem(l.origem, l.source)
  return nome === 'Outros' ? l.origem || l.source || 'sem origem' : nome
}
const codigoDe = (id: string) => id.slice(0, 8)
const ehSkalo = (l: LeadLista) => (l.source || '') === 'skalo_import'
// 17/12/2026: lead que entrou pelo "Importar" da tela Leads. Não é lead que chegou agora: fica fora
// das listas de lead novo, mas entra em "cliente sem resposta" se o cliente escrever.
const ehImportado = (l: LeadLista) => (l.source || '') === 'importacao_planilha'

interface ResumoMensagens {
  saidas: number
  saidasOk: number
  saidasHumanas: number
  notasClara: number
  ultimaDoCliente: Date | null
  ultimaNossa: Date | null
}

function resumirMensagens(
  mensagens: MensagemLista[],
  leadsComNota: Set<string>,
): Map<string, ResumoMensagens> {
  const mapa = new Map<string, ResumoMensagens>()
  for (const m of mensagens) {
    let r = mapa.get(m.lead_id)
    if (!r) {
      r = {
        saidas: 0,
        saidasOk: 0,
        saidasHumanas: 0,
        notasClara: 0,
        ultimaDoCliente: null,
        ultimaNossa: null,
      }
      mapa.set(m.lead_id, r)
    }
    const quando = lerDataBanco(m.created_at)
    if (m.sender === 'bot' || m.sender === 'human') {
      r.saidas++
      if (m.sender === 'human') r.saidasHumanas++
      if (STATUS_ENVIO_OK.includes(m.status_envio || '')) r.saidasOk++
      if (quando && (!r.ultimaNossa || quando > r.ultimaNossa)) r.ultimaNossa = quando
    } else if (m.sender === 'client') {
      if (quando && (!r.ultimaDoCliente || quando > r.ultimaDoCliente)) r.ultimaDoCliente = quando
    }
  }
  for (const id of leadsComNota) {
    const r = mapa.get(id)
    if (r) r.notasClara++
    else
      mapa.set(id, {
        saidas: 0,
        saidasOk: 0,
        saidasHumanas: 0,
        notasClara: 1,
        ultimaDoCliente: null,
        ultimaNossa: null,
      })
  }
  return mapa
}

/**
 * Leads sem atendimento da Clara: mesma regra da função leads_sem_clara_verificar
 * (que só o servidor pode chamar). Aqui vale só para os leads que quem abre a
 * tela pode ver (o operador vê os dele).
 */
export function leadsSemClara(
  leads: LeadLista[],
  mensagens: MensagemLista[],
  leadsComNota: Set<string>,
  agora: Date = new Date(),
): (TarefaLead & { categoria: CategoriaSemClara })[] {
  const limiteEspera = agora.getTime() - CLARA_ESPERA_MIN * 60_000
  const limiteJanela = agora.getTime() - CLARA_JANELA_DIAS * 86_400_000
  const resumo = resumirMensagens(mensagens, leadsComNota)
  const saida: (TarefaLead & { categoria: CategoriaSemClara })[] = []

  for (const l of leads) {
    if (ehSkalo(l)) continue
    const chegou = lerDataBanco(l.created_at)
    const r = resumo.get(l.id)
    let categoria: CategoriaSemClara | null = null
    let desde: Date | null = null

    if (
      chegou &&
      !ehImportado(l) &&
      chegou.getTime() < limiteEspera &&
      chegou.getTime() > limiteJanela &&
      !STATUS_ENCERRADO.includes(l.status || '')
    ) {
      const saidas = r?.saidas ?? 0
      const ok = r?.saidasOk ?? 0
      const notas = r?.notasClara ?? 0
      if (l.tem_telefone && saidas === 0) categoria = 'sem_contato'
      else if (l.tem_telefone && ok === 0) categoria = 'contato_nao_chegou'
      else if (!l.tem_telefone && ok === 0 && notas === 0) categoria = 'sem_telefone_sem_nota'
      if (categoria) desde = chegou
    }

    if (!categoria && r?.ultimaDoCliente) {
      const t = r.ultimaDoCliente.getTime()
      if (
        t < limiteEspera &&
        t > limiteJanela &&
        (!r.ultimaNossa || r.ultimaNossa < r.ultimaDoCliente)
      ) {
        categoria = 'cliente_sem_resposta'
        desde = r.ultimaDoCliente
      }
    }

    if (categoria && desde) {
      saida.push({
        leadId: l.id,
        codigo: codigoDe(l.id),
        origem: origemDe(l),
        desde,
        categoria,
        detalhe: ROTULO_CATEGORIA[categoria],
      })
    }
  }
  return saida.sort((a, b) => a.desde.getTime() - b.desde.getTime())
}

/** Leads em "Novo" há mais de 2 h sem nenhuma mensagem de uma pessoa da equipe. */
export function novosSemRespostaHumana(
  leads: LeadLista[],
  mensagens: MensagemLista[],
  agora: Date = new Date(),
  prazoHoras: number = PRAZO_RESPOSTA_HUMANA_H,
): TarefaLead[] {
  const limite = agora.getTime() - prazoHoras * 3_600_000
  const comHumano = new Set(mensagens.filter((m) => m.sender === 'human').map((m) => m.lead_id))
  const saida: TarefaLead[] = []
  for (const l of leads) {
    if (ehSkalo(l) || ehImportado(l) || !STATUS_NOVO.includes((l.status || '').toLowerCase()))
      continue
    const chegou = lerDataBanco(l.created_at)
    if (!chegou || chegou.getTime() >= limite || comHumano.has(l.id)) continue
    saida.push({ leadId: l.id, codigo: codigoDe(l.id), origem: origemDe(l), desde: chegou })
  }
  return saida.sort((a, b) => a.desde.getTime() - b.desde.getTime())
}

/** Dia (AAAA-MM-DD) em Brasília, que fica 3 h atrás do UTC o ano todo. */
function diaBrasilia(d: Date): string {
  return new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10)
}

/** Visitas e avaliações de hoje e de amanhã (horário de Brasília), sem as canceladas. */
export function visitasHojeEAmanha(
  visitas: VisitaLista[],
  agora: Date = new Date(),
): TarefaVisita[] {
  const hoje = diaBrasilia(agora)
  const amanha = diaBrasilia(new Date(agora.getTime() + 86_400_000))
  const saida: TarefaVisita[] = []
  for (const v of visitas) {
    if (STATUS_VISITA_INATIVA.includes((v.status || '').toLowerCase())) continue
    const quando = lerDataBanco(v.data_hora)
    if (!quando) continue
    const dia = diaBrasilia(quando)
    if (dia !== hoje && dia !== amanha) continue
    saida.push({
      id: v.id,
      leadId: v.lead_id,
      codigo: v.lead_id ? codigoDe(v.lead_id) : null,
      quando,
      tipo:
        v.tipo === 'avaliacao'
          ? 'Avaliação'
          : v.tipo === 'videochamada'
            ? 'Videochamada'
            : 'Visita',
      amanha: dia === amanha,
    })
  }
  return saida.sort((a, b) => a.quando.getTime() - b.quando.getTime())
}

/** "há 3 h", "há 2 dias" — tempo de espera em palavras simples. */
export function tempoDesde(desde: Date, agora: Date = new Date()): string {
  const min = Math.max(0, Math.floor((agora.getTime() - desde.getTime()) / 60_000))
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return `há ${h} h`
  return `há ${Math.floor(h / 24)} dias`
}

/** Hora de Brasília no formato 14:30. */
export function horaBrasilia(d: Date): string {
  return new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(11, 16)
}
