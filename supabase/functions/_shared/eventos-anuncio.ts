// Registro do que foi avisado à Meta e ao Google (21/12/2026, Etapa 4 do funil). Guarda só o
// código e a mensagem da resposta: nenhum nome, telefone ou id de clique.

export interface RespostaPlataforma {
  ok: boolean
  status: number
  body: any
}

/** Rede fora do ar ou erro do lado deles: vale tentar de novo. Recusa do conteúdo, não. */
export function statusDaResposta(r: RespostaPlataforma): 'aceito' | 'recusado' | 'falhou' {
  if (r.ok) return 'aceito'
  return r.status === 0 || r.status === 429 || r.status >= 500 ? 'falhou' : 'recusado'
}

export function resumoDaResposta(body: any): string {
  const erro = body?.error
  const texto =
    (typeof erro === 'string' && erro) ||
    erro?.error_user_msg ||
    erro?.message ||
    (body?.events_received !== undefined && `Eventos recebidos: ${body.events_received}`) ||
    (body?.requestId && `Pedido ${body.requestId}`) ||
    'Sem detalhe na resposta.'
  return String(texto).slice(0, 600)
}

/** Melhor esforço: falhar ao registrar não pode atrapalhar o atendimento. */
export async function registrarRespostaEvento(
  supabase: any,
  p: {
    leadId: string
    plataforma: 'meta' | 'google'
    evento: 'lead' | 'qualificado' | 'venda'
    resposta: RespostaPlataforma
    valor?: number | null
  },
): Promise<void> {
  try {
    const { error } = await supabase.from('eventos_anuncio').upsert(
      {
        lead_id: p.leadId,
        plataforma: p.plataforma,
        evento: p.evento,
        status: statusDaResposta(p.resposta),
        valor: p.valor ?? null,
        tentativas: 1,
        resposta_codigo: p.resposta.status,
        resposta: resumoDaResposta(p.resposta.body),
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'plataforma,evento,lead_id' },
    )
    if (error) throw new Error(error.message)
  } catch (e) {
    console.error('Falha ao registrar evento de anúncio:', e)
  }
}
