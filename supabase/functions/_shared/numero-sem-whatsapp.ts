// Números que a Meta recusou com o erro 131026 ("Message Undeliverable") e que nunca confirmaram
// receber nada: quase sempre o número não tem WhatsApp. Auditoria de 10/12/2026: o reengajamento
// automático mandou 3 vezes para o mesmo número falso (5511900004000) e um atendente tentou 4
// vezes no mesmo dia para outro. Insistir não resolve e ainda piora a qualidade do número.
//
// Sem coluna nova e sem migration: a decisão sai do próprio histórico de envio
// (conversation_history.status_envio / erro_codigo). Sem imports externos de propósito, para testar
// com `bun`. A parte pura é `calcularSemWhatsapp`; `buscarLeadsSemWhatsapp` só junta os dados.

export interface LinhaEnvio {
  lead_id: string
  sender: string | null
  status_envio: string | null
  erro_codigo: string | null
}

const ERRO_NUMERO_SEM_WHATSAPP = '131026'

// `linhas` precisa vir em ordem cronológica (mais antiga primeiro).
// Regra: vale o ÚLTIMO sinal. Uma resposta do cliente ou uma entrega/leitura prova que o número
// tem WhatsApp (limpa a marca); um 131026 marca. Outros erros (pagamento, janela de 24 h...) não
// dizem nada sobre o número e são ignorados.
export function calcularSemWhatsapp(linhas: LinhaEnvio[]): Set<string> {
  const marcados = new Set<string>()
  for (const l of linhas) {
    if (l.sender === 'client' || l.status_envio === 'entregue' || l.status_envio === 'lido') {
      marcados.delete(l.lead_id)
    } else if (l.status_envio === 'falhou' && l.erro_codigo === ERRO_NUMERO_SEM_WHATSAPP) {
      marcados.add(l.lead_id)
    }
  }
  return marcados
}

// deno-lint-ignore no-explicit-any
export async function buscarLeadsSemWhatsapp(
  supabase: any,
  leadIds: string[],
): Promise<Set<string>> {
  if (leadIds.length === 0) return new Set()
  const { data, error } = await supabase
    .from('conversation_history')
    .select('lead_id, sender, status_envio, erro_codigo, created_at')
    .in('lead_id', leadIds)
    .or('sender.eq.client,status_envio.in.(falhou,entregue,lido)')
    .order('created_at', { ascending: true })
  // Se a consulta falhar, NÃO bloqueia o envio (comportamento de antes), só registra.
  if (error) {
    console.error('Falha ao checar números sem WhatsApp:', error.message)
    return new Set()
  }
  return calcularSemWhatsapp((data || []) as LinhaEnvio[])
}
