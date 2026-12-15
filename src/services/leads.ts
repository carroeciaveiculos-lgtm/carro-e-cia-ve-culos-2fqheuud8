import { supabase } from '@/lib/supabase/client'
import { Database } from '@/lib/supabase/types'

export type Lead = Database['public']['Tables']['leads']['Row']

// A API do Supabase devolve no máximo 1.000 linhas por consulta (07/12/2026: com a importação
// do Skalo, `leads` passou de 1.000 e as telas que buscavam tudo de uma vez perdiam as últimas
// linhas). Busca página por página até vir uma página incompleta.
// `montar` precisa criar a consulta do zero a cada chamada (o builder do supabase-js é mutável)
// e ter uma ordenação única, terminando em `.order('id')`: com empate na ordenação (muitos leads
// importados têm o mesmo created_at), as páginas podem repetir ou pular linhas.
const TAMANHO_PAGINA = 1000
export async function buscarTodasAsPaginas<T>(
  montar: () => any,
): Promise<{ data: T[] | null; error: any }> {
  const todos: T[] = []
  for (let de = 0; ; de += TAMANHO_PAGINA) {
    const { data, error } = await montar().range(de, de + TAMANHO_PAGINA - 1)
    if (error) return { data: null, error }
    todos.push(...((data as T[]) || []))
    if (!data || data.length < TAMANHO_PAGINA) break
  }
  return { data: todos, error: null }
}

export const getLeads = async () => {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
  return { data, error }
}

const STATUS_TERMINAIS = ['fechado', 'perdido']

// Trava de duplicidade (12/08/2026, achado da auditoria de leads): antes,
// cada preenchimento de formulário virava um lead novo, mesmo com o mesmo
// telefone de um lead ainda ativo — e cada um disparava uma conversa nova com
// a Clara (SDR IA) do zero, mandando WhatsApp de boas-vindas duplicado pro
// mesmo cliente. Agora, se já existe um lead ativo (não fechado/perdido) com
// o mesmo telefone ou e-mail, reaproveita esse lead em vez de criar outro —
// e não dispara e-mail/Brevo/Clara de novo, só anota o novo contato.
async function encontrarLeadAtivo(telefone?: string | null, email?: string | null) {
  const telefoneNormalizado = (telefone || '').replace(/\D/g, '')

  if (telefoneNormalizado) {
    const { data } = await supabase
      .from('leads')
      .select('id, status, observacoes')
      .eq('telefone', telefoneNormalizado)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data && !STATUS_TERMINAIS.includes(data.status || '')) return data
  }

  if (email) {
    const { data } = await supabase
      .from('leads')
      .select('id, status, observacoes')
      .eq('email', email)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data && !STATUS_TERMINAIS.includes(data.status || '')) return data
  }

  return null
}

export const createLead = async (
  lead: Database['public']['Tables']['leads']['Insert'] & { cta_type?: string },
) => {
  const telefoneNormalizado = (lead.telefone || '').replace(/\D/g, '')
  const leadExistente = await encontrarLeadAtivo(telefoneNormalizado, lead.email)

  if (leadExistente) {
    const nota = `[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] Novo contato recebido via ${lead.origem || 'site'} — lead reaproveitado (mesmo telefone/e-mail).`
    const { data, error } = await supabase
      .from('leads')
      .update({
        veiculo_interesse: lead.veiculo_interesse || undefined,
        observacoes: leadExistente.observacoes ? `${leadExistente.observacoes}\n${nota}` : nota,
        updated_at: new Date().toISOString(),
      } as any)
      .eq('id', leadExistente.id)
      .select()
      .single()

    if (data && !error) {
      // Só o alerta interno — sem repetir boas-vindas/Brevo/Clara pra quem já
      // está em conversa ativa.
      supabase.functions
        .invoke('send-lead-email', {
          body: {
            nome: data.nome,
            telefone: data.telefone,
            email: data.email,
            mensagem: `Cliente já tinha lead ativo — novo contato: ${data.observacoes}`,
            origem: data.origem,
            veiculo: data.veiculo_interesse,
          },
        })
        .catch(console.error)
    }

    return { data, error }
  }

  // 15/12/2026: visitante do site (sem login) pode GRAVAR lead, mas não pode LER a tabela de
  // leads (regra de acesso por cargo). Gravar pedindo a linha de volta (.select()) dava
  // "new row violates row-level security policy" e o formulário da home e o /contato perdiam o
  // lead. Teste no banco em 15/12, desfeito no fim: com retorno = erro 42501; sem retorno = ok.
  // Agora o id nasce aqui no navegador e a gravação não pede nada de volta.
  const { data: sessao } = await supabase.auth.getSession()
  let data: (typeof lead & { id: string }) | null = null
  let error: { message: string } | null = null
  if (sessao.session) {
    const r = await supabase
      .from('leads')
      .insert([lead as any])
      .select()
      .single()
    data = r.data as typeof data
    error = r.error
  } else {
    const novo = { ...lead, id: lead.id || crypto.randomUUID() }
    const r = await supabase.from('leads').insert([novo as any])
    data = r.error ? null : novo
    error = r.error
  }

  if (data && !error) {
    // Alerta interno
    supabase.functions
      .invoke('send-lead-email', {
        body: {
          nome: data.nome,
          telefone: data.telefone,
          email: data.email,
          mensagem: data.observacoes,
          origem: data.origem,
          veiculo: data.veiculo_interesse,
        },
      })
      .catch(console.error)

    // Dispara gatilho do CRM (Boas-vindas e Brevo)
    supabase.functions.invoke('on-lead-created', { body: data }).catch(console.error)

    // Trigger AI SDR Orchestrator
    supabase.functions
      .invoke('ai-sdr', {
        body: {
          action: 'init_conversation',
          lead_id: data.id,
          source: data.origem || 'site',
          veiculo: data.veiculo_interesse,
        },
      })
      .catch(console.error)
  }

  return { data, error }
}

export const updateLeadStatus = async (id: string, status: string) => {
  const { data, error } = await supabase
    .from('leads')
    .update({ status })
    .eq('id', id)
    .select()
    .single()
  return { data, error }
}

export const deleteLead = async (id: string) => {
  const { error } = await supabase.from('leads').delete().eq('id', id)
  return { error }
}

// Histórico de um lead (08/12/2026): criação, mudanças de etapa/temperatura e pausa da IA.
// Tabela `lead_eventos` (leitura liberada a usuários logados). Não está em types.ts, por isso
// o retorno é tipado à mão. Os mais recentes primeiro.
export type LeadEvento = {
  id: string
  tipo: string
  descricao: string | null
  feito_por: string | null
  created_at: string
}

export const getEventosDoLead = async (leadId: string) => {
  const { data, error } = await (supabase as any)
    .from('lead_eventos')
    .select('id, tipo, descricao, feito_por, created_at')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
    .limit(50)
  return { data: (data as LeadEvento[] | null) ?? null, error }
}

// Quem pausou a IA do lead e quando (último evento "IA pausada" do histórico).
// `feito_por` guarda o e-mail de quem estava logado, ou "Sistema"; aqui vira o nome do usuário.
export const getUltimaPausaIa = async (
  leadId: string,
): Promise<{ por: string; em: string } | null> => {
  const { data } = await (supabase as any)
    .from('lead_eventos')
    .select('feito_por, created_at')
    .eq('lead_id', leadId)
    .eq('tipo', 'ia')
    .eq('valor_novo', 'false')
    .order('created_at', { ascending: false })
    .limit(1)
  const evento = data?.[0] as { feito_por: string | null; created_at: string } | undefined
  if (!evento) return null
  let por = evento.feito_por || 'Sistema'
  if (por.includes('@')) {
    const { data: usuario } = await supabase
      .from('usuarios')
      .select('nome')
      .eq('email', por)
      .maybeSingle()
    if (usuario?.nome) por = usuario.nome
  }
  return { por, em: evento.created_at }
}
