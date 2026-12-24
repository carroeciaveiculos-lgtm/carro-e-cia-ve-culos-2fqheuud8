import { supabase } from '@/lib/supabase/client'
import { buscarTodasAsPaginas } from '@/services/leads'
import {
  CLARA_JANELA_DIAS,
  PREFIXO_NOTA_CLARA_SEM_TELEFONE,
  type LeadLista,
  type MensagemLista,
  type VisitaLista,
} from '@/lib/lista-do-dia'

// Dados da "Minha lista de hoje" (tela inicial do painel). Só leitura e só o
// necessário: nenhum nome, telefone ou texto de mensagem é baixado. As regras de
// acesso do banco valem: o operador recebe só os leads dele.

const COLUNAS_LEAD = 'id, status, origem, source, created_at'
const LOTE_IDS = 100

type LinhaLead = Omit<LeadLista, 'tem_telefone'>

function emLotes<T>(itens: T[], tamanho = LOTE_IDS): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho))
  return lotes
}

export interface DadosListaDoDia {
  leads: LeadLista[]
  mensagens: MensagemLista[]
  leadsComNotaClara: Set<string>
  visitas: VisitaLista[]
}

export const getDadosListaDoDia = async (
  agora: Date = new Date(),
): Promise<{ data: DadosListaDoDia | null; error: any }> => {
  const desdeJanela = new Date(agora.getTime() - CLARA_JANELA_DIAS * 86_400_000).toISOString()

  // 1. Leads recentes (janela da Clara) e todos os que ainda estão em "Novo".
  const [recentes, novos, msgsRecentes] = await Promise.all([
    buscarTodasAsPaginas<LinhaLead>(() =>
      supabase.from('leads').select(COLUNAS_LEAD).gte('created_at', desdeJanela).order('id'),
    ),
    buscarTodasAsPaginas<LinhaLead>(() =>
      supabase
        .from('leads')
        .select(COLUNAS_LEAD)
        .in('status', ['novo', 'pendente', 'Pendente'])
        .order('id'),
    ),
    // Mensagens da janela: pegam o "cliente escreveu e ficou sem resposta" de leads antigos.
    buscarTodasAsPaginas<MensagemLista & { id: string }>(() =>
      supabase
        .from('conversation_history')
        .select('id, lead_id, sender, status_envio, created_at')
        .gte('created_at', desdeJanela)
        .order('id'),
    ),
  ])
  const erro1 = recentes.error || novos.error || msgsRecentes.error
  if (erro1) return { data: null, error: erro1 }

  const porId = new Map<string, LinhaLead>()
  for (const l of [...(recentes.data || []), ...(novos.data || [])]) porId.set(l.id, l)

  // 2. Leads antigos que aparecem nas mensagens da janela (status e origem).
  const faltando = [
    ...new Set(
      (msgsRecentes.data || []).map((m) => m.lead_id).filter((id) => id && !porId.has(id)),
    ),
  ]
  for (const lote of emLotes(faltando)) {
    const { data, error } = await supabase.from('leads').select(COLUNAS_LEAD).in('id', lote)
    if (error) return { data: null, error }
    for (const l of (data as LinhaLead[]) || []) porId.set(l.id, l)
  }

  // 3. Todas as mensagens dos leads recentes e novos (contam envios de qualquer data),
  //    quais leads não têm telefone e quais já têm a sugestão da Clara.
  const idsBase = [...new Set([...(recentes.data || []), ...(novos.data || [])].map((l) => l.id))]
  const todosIds = [...porId.keys()]
  const mensagens = new Map<string, MensagemLista>()
  for (const m of msgsRecentes.data || []) mensagens.set(m.id, m)
  const semTelefone = new Set<string>()
  const comNota = new Set<string>()

  for (const lote of emLotes(idsBase)) {
    const { data, error } = await supabase
      .from('conversation_history')
      .select('id, lead_id, sender, status_envio, created_at')
      .in('lead_id', lote)
      .in('sender', ['bot', 'human', 'client'])
      .limit(5000)
    if (error) return { data: null, error }
    // status_envio existe no banco (conferido 15/12), mas falta nos tipos gerados.
    for (const m of (data as unknown as (MensagemLista & { id: string })[]) || [])
      mensagens.set(m.id, m)
  }
  for (const lote of emLotes(todosIds)) {
    const [semTel, notas] = await Promise.all([
      supabase.from('leads').select('id').in('id', lote).or('telefone.is.null,telefone.eq.'),
      supabase
        .from('conversation_history')
        .select('lead_id')
        .in('lead_id', lote)
        .eq('sender', 'internal_note')
        .like('message_text', `${PREFIXO_NOTA_CLARA_SEM_TELEFONE}%`),
    ])
    if (semTel.error || notas.error) return { data: null, error: semTel.error || notas.error }
    for (const r of (semTel.data as { id: string }[]) || []) semTelefone.add(r.id)
    for (const r of (notas.data as { lead_id: string }[]) || []) comNota.add(r.lead_id)
  }

  // 4. Visitas de ontem a daqui 3 dias (a regra escolhe hoje e amanhã).
  const { data: visitas, error: erroVisitas } = await supabase
    .from('agendamentos_visita')
    .select('id, lead_id, data_hora, status, tipo')
    .gte('data_hora', new Date(agora.getTime() - 86_400_000).toISOString())
    .lte('data_hora', new Date(agora.getTime() + 3 * 86_400_000).toISOString())
  if (erroVisitas) return { data: null, error: erroVisitas }

  return {
    data: {
      leads: [...porId.values()].map((l) => ({ ...l, tem_telefone: !semTelefone.has(l.id) })),
      mensagens: [...mensagens.values()],
      leadsComNotaClara: comNota,
      visitas: (visitas as VisitaLista[]) || [],
    },
    error: null,
  }
}

/** Leads em "Venda fechada" sem o carro vendido ligado (para admin e gerente). */
export const getFechadosSemCarro = async () => {
  const { count, error } = await supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'fechado')
    .is('veiculo_id', null)
  return { data: count ?? 0, error }
}

/**
 * Carros que saíram do estoque (vendido, devolvido...) e continuam anunciados na OLX
 * (15/12/2026). Desde 24/12/2026 um robô retira vendidos, devolvidos e excluídos; o que sobra aqui precisa de alguém.
 * Só conta: não baixa placa, nome nem nada do cliente.
 */
export const getForaDoEstoqueNaOlx = async () => {
  // olx_anuncios ainda não está nos tipos gerados do Supabase.
  const { data: anuncios, error } = (await supabase
    .from('olx_anuncios' as never)
    .select('veiculo_id')
    // Mesmo filtro da olx-sync: recusado/erro com código ainda pode estar no ar.
    .or(
      'status.in.(aceito,enviado),and(status.in.(recusado,erro),list_id.not.is.null)',
    )) as unknown as {
    data: { veiculo_id: string }[] | null
    error: { message: string } | null
  }
  if (error) return { data: null, error }
  const ids = (anuncios ?? []).map((a) => a.veiculo_id)
  if (!ids.length) return { data: 0, error: null }
  const { count, error: erroVeic } = await supabase
    .from('veiculos')
    .select('id', { count: 'exact', head: true })
    .in('id', ids)
    .neq('status', 'disponivel')
  return { data: count ?? 0, error: erroVeic }
}
