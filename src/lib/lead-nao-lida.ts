// Regra única de "o lead mandou mensagem nova" (09/12/2026), usada no card do Kanban, na Lista
// e no Conversador. Antes vivia só dentro de Conversas.tsx.
//
// "Nova" = a última mensagem da conversa é do CLIENTE (não de humano nem do robô) e é mais
// recente que a última vez que um humano abriu a conversa (leads.ultima_leitura_humana).

export interface UltimaMsg {
  texto: string
  em: string
  sender: string
}

// `linhas` precisa vir da mais recente para a mais antiga: a primeira de cada lead vence.
export function ultimasMensagensPorLead(
  linhas: { lead_id: string; message_text: string; sender: string; created_at: string }[],
): Record<string, UltimaMsg> {
  const mapa: Record<string, UltimaMsg> = {}
  for (const m of linhas) {
    if (!mapa[m.lead_id]) {
      mapa[m.lead_id] = { texto: m.message_text, em: m.created_at, sender: m.sender }
    }
  }
  return mapa
}

export function temMensagemNova(
  lead: { ultima_leitura_humana?: string | null },
  ultima?: UltimaMsg,
): boolean {
  if (!ultima || ultima.sender === 'human' || ultima.sender === 'bot') return false
  if (!lead.ultima_leitura_humana) return true
  return new Date(ultima.em) > new Date(lead.ultima_leitura_humana)
}

// Conversa arquivada (09/12/2026): fica escondida da lista até chegar mensagem mais nova que a data
// em que foi arquivada. Nada é apagado; "Restaurar" limpa a marca.
export function conversaArquivada(
  lead: { conversa_arquivada_em?: string | null },
  ultima?: UltimaMsg,
): boolean {
  if (!lead.conversa_arquivada_em) return false
  if (ultima && new Date(ultima.em) > new Date(lead.conversa_arquivada_em)) return false
  return true
}
