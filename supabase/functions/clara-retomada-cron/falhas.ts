// 26/12/2026 (Dryka, 25/12: "o sistema verifica o log, corrige o erro e tenta novamente"): quando a
// IA falha, o ai-sdr registra em logs_integracao (portal clara_resposta) e o cliente fica sem
// resposta. A cada 10 min este cron lê o registro e pede a resposta de novo, até 3 vezes por mensagem.
// Se nem assim sair, o vigia-leads-clara avisa a equipe, como já fazia.

import { isEquipePhone } from '../_shared/whatsapp-commands.ts'

export const PORTAL_RESPOSTA = 'clara_resposta'
export const MAX_TENTATIVAS = 3
const ESPERA_MIN_MS = 3 * 60 * 1000 // dá tempo de a resposta em andamento terminar
const JANELA_MS = 22 * 60 * 60 * 1000 // depois disso a janela de 24 h do WhatsApp está fechando
const MAX_POR_RODADA = 5

export function podeTentarDeNovo(caso: {
  aiLigada: boolean
  telefone: string | null
  ultima: { sender: string; created_at: string } | null
  tentativas: number
  agora: number
}): boolean {
  const { ultima } = caso
  if (!caso.aiLigada || !caso.telefone || isEquipePhone(caso.telefone)) return false
  if (!ultima || ultima.sender !== 'client' || caso.tentativas >= MAX_TENTATIVAS) return false
  const espera = caso.agora - new Date(ultima.created_at).getTime()
  return espera >= ESPERA_MIN_MS && espera < JANELA_MS
}

// deno-lint-ignore no-explicit-any
export async function responderFalhas(supabase: any, ensaio: boolean, soLead?: string) {
  const agora = Date.now()
  const { data: falhas, error } = await supabase
    .from('logs_integracao')
    .select('payload_erro')
    .eq('portal', PORTAL_RESPOSTA)
    .eq('status', 'falha')
    .gte('created_at', new Date(agora - JANELA_MS).toISOString())
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return [{ erro: error.message }]
  // Função derrubada no meio não chega a registrar: a marca de "processando" fica para trás.
  const { data: presos } = await supabase
    .from('leads')
    .select('id')
    .lt('ai_processing_started_at', new Date(agora - 10 * 60 * 1000).toISOString())
    .gte('ai_processing_started_at', new Date(agora - JANELA_MS).toISOString())
    .limit(50)

  const ids = new Set<string>()
  for (const f of falhas || []) if (f.payload_erro?.lead_id) ids.add(f.payload_erro.lead_id)
  for (const p of presos || []) ids.add(p.id)

  const itens: Array<Record<string, unknown>> = []
  for (const id of ids) {
    if (soLead && id !== soLead) continue
    if (itens.length >= MAX_POR_RODADA) break
    try {
      const { data: lead } = await supabase
        .from('leads')
        .select('telefone, ai_enabled')
        .eq('id', id)
        .maybeSingle()
      const { data: ultima } = await supabase
        .from('conversation_history')
        .select('sender, message_text, created_at')
        .eq('lead_id', id)
        .neq('sender', 'internal_note')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!lead || !ultima) continue
      const { count, error: erroContagem } = await supabase
        .from('logs_integracao')
        .select('id', { count: 'exact', head: true })
        .eq('portal', PORTAL_RESPOSTA)
        .eq('status', 'nova_tentativa')
        .eq('payload_erro->>lead_id', id)
        .gte('created_at', ultima.created_at)
      // Sem saber quantas vezes já tentou, não tenta: evita repetir sem fim.
      if (erroContagem) throw new Error(erroContagem.message)
      const tentativas = count ?? 0
      const pode = podeTentarDeNovo({
        aiLigada: lead.ai_enabled !== false,
        telefone: lead.telefone,
        ultima,
        tentativas,
        agora,
      })
      if (!pode) continue

      const item: Record<string, unknown> = { lead_id: id, tentativa: tentativas + 1 }
      itens.push(item)
      if (ensaio) continue
      const { error: erroRegistro } = await supabase.from('logs_integracao').insert({
        portal: PORTAL_RESPOSTA,
        status: 'nova_tentativa',
        payload_erro: { lead_id: id, tentativa: tentativas + 1 },
      })
      if (erroRegistro) throw new Error(erroRegistro.message)
      const { data: r, error: erroIa } = await supabase.functions.invoke('ai-sdr', {
        body: {
          action: 'continue_conversation',
          lead_id: id,
          mensagem: ultima.message_text || '[O cliente enviou um arquivo]',
          nova_tentativa: true,
        },
      })
      item.resultado = erroIa ? 'falhou de novo' : r?.skipped || 'respondeu'
    } catch (e) {
      itens.push({ lead_id: id, erro: (e as Error)?.message })
    }
  }
  return itens
}
