// Lead sem telefone (12/12/2026, decisão da Adriana): a Clara não tem como mandar mensagem, porque
// o WhatsApp precisa de número (ex.: aviso de chat da OLX, pergunta pública do Mercado Livre, lead do
// Google só com e-mail). Em vez de ficar sem atendimento, ela deixa na ficha uma NOTA INTERNA com a
// resposta sugerida, para a equipe responder pelo app/site do portal ou por e-mail.
//
// - Reaproveita `clara-sugerir-abertura`, que só GERA o texto (não envia nem grava nada).
// - A classificação frio/morno/quente NÃO é refeita aqui: já vem da nota do lead (`lead-score.ts`,
//   recalculada todo dia pelo `score-leads-cron`).
// - Nota interna nunca vai ao cliente e não conta como conversa (a abertura e a nota ignoram `internal_note`).
// - Falha aqui nunca derruba o registro do lead: ele já está salvo quando isto roda.

export const PREFIXO_SUGESTAO = '💡 Sugestão da Clara (lead sem telefone)'

export function montarNotaSugestao(texto: string): string {
  const limpo = (texto || '').trim()
  return `${PREFIXO_SUGESTAO}\nNão há número para o WhatsApp: responda pelo app/site do portal ou por e-mail. Confira o texto antes de usar.\n\n${limpo}`
}

/** Devolve true se a nota foi gravada, false se foi pulada ou falhou (sempre sem lançar erro). */
export async function sugerirRespostaSemTelefone(supabase: any, leadId: string): Promise<boolean> {
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const segredo = Deno.env.get('INTERNAL_SERVICE_SECRET')
    if (!url || !segredo) return false

    // Uma sugestão por lead: se já existe, não gasta IA de novo.
    const { count } = await supabase
      .from('conversation_history')
      .select('id', { count: 'exact', head: true })
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .like('message_text', `${PREFIXO_SUGESTAO}%`)
    if ((count ?? 0) > 0) return false

    const res = await fetch(`${url}/functions/v1/clara-sugerir-abertura`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': segredo },
      body: JSON.stringify({ lead_id: leadId }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) {
      console.error('sugerir resposta sem telefone falhou:', res.status)
      return false
    }
    const corpo = await res.json().catch(() => null)
    const texto = typeof corpo?.texto === 'string' ? corpo.texto.trim() : ''
    if (!texto) return false

    const { error } = await supabase
      .from('conversation_history')
      .insert({ lead_id: leadId, sender: 'internal_note', message_text: montarNotaSugestao(texto) })
    if (error) {
      console.error('não gravou a sugestão sem telefone:', error.message)
      return false
    }
    return true
  } catch (e) {
    console.error('sugerir resposta sem telefone erro:', e instanceof Error ? e.message : e)
    return false
  }
}
