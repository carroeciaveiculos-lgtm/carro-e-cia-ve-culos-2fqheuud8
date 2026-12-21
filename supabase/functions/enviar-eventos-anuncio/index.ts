import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import {
  resumoDaResposta,
  statusDaResposta,
  type RespostaPlataforma,
} from '../_shared/eventos-anuncio.ts'
import { enviarEventoMensagem } from '../_shared/meta-messaging-capi.ts'
import { enviarConversaoGoogle } from '../_shared/google-data-manager.ts'

// Etapa 4 do funil (21/12/2026): envia à Meta (lead qualificado) e ao Google (lead qualificado e
// venda) os eventos que o banco pôs como "pendente" em eventos_anuncio. Chamada só pelo gatilho do
// banco, com a senha interna. Com as chaves de eventos_anuncio_config desligadas não envia nada.
// Cada chamada também tenta de novo o que falhou por rede nos últimos 6 dias (a Meta recusa
// evento com mais de 7), então não precisa de cron.

const MAX_TENTATIVAS = 4
const SEIS_DIAS_MS = 6 * 24 * 60 * 60 * 1000

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function enviar(evento: any, lead: any, config: any): Promise<RespostaPlataforma | null> {
  const ocorridoEm = new Date(evento.ocorrido_em)
  if (evento.plataforma === 'meta') {
    if (!config.meta_qualificado || evento.evento !== 'qualificado') return null
    return await enviarEventoMensagem({
      eventName: 'QualifiedLead',
      eventId: `qualificado-${evento.lead_id}`,
      telefone: lead.telefone,
      ctwaClid: lead.ctwa_clid,
      ocorridoEm,
      testEventCode: config.meta_codigo_teste || undefined,
    })
  }
  const acaoId =
    evento.evento === 'venda' ? config.google_acao_venda : config.google_acao_qualificado
  if (!config.google_ativo || !acaoId) return null
  return await enviarConversaoGoogle({
    acaoId,
    gclid: lead.gclid,
    idEvento: `${evento.evento}-${evento.lead_id}`,
    ocorridoEm,
    valor: evento.valor == null ? null : Number(evento.valor),
    noLocal: evento.evento === 'venda',
    soValidar: config.google_so_validar,
  })
}

Deno.serve(async (req) => {
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse({})
  try {
    const { evento_id } = await req.json().catch(() => ({}))
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: config, error: erroConfig } = await supabase
      .from('eventos_anuncio_config')
      .select('*')
      .single()
    if (erroConfig) throw new Error(erroConfig.message)

    const campos = 'id, lead_id, plataforma, evento, valor, ocorrido_em, tentativas'
    const [atual, falhos] = await Promise.all([
      evento_id
        ? supabase
            .from('eventos_anuncio')
            .select(campos)
            .eq('id', evento_id)
            .eq('status', 'pendente')
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('eventos_anuncio')
        .select(campos)
        .eq('status', 'falhou')
        // LeadSubmitted e Purchase da Meta têm caminho próprio.
        .or('plataforma.eq.google,evento.eq.qualificado')
        .lt('tentativas', MAX_TENTATIVAS)
        .gte('ocorrido_em', new Date(Date.now() - SEIS_DIAS_MS).toISOString())
        .limit(10),
    ])
    if (atual.error || falhos.error) throw new Error((atual.error || falhos.error)!.message)

    const contagem: Record<string, number> = {}
    for (const evento of [...(atual.data ?? []), ...(falhos.data ?? [])]) {
      const { data: lead } = await supabase
        .from('leads')
        .select('telefone, ctwa_clid, gclid')
        .eq('id', evento.lead_id)
        .maybeSingle()
      if (!lead) continue

      let resposta: RespostaPlataforma | null
      try {
        resposta = await enviar(evento, lead, config)
      } catch (e) {
        resposta = { ok: false, status: 0, body: { error: (e as Error).message } }
      }
      const status = resposta ? statusDaResposta(resposta) : 'desligado'
      contagem[status] = (contagem[status] ?? 0) + 1
      const { error } = await supabase
        .from('eventos_anuncio')
        .update({
          status,
          tentativas: evento.tentativas + (resposta ? 1 : 0),
          resposta_codigo: resposta?.status ?? null,
          resposta: resposta ? resumoDaResposta(resposta.body) : 'Envio desligado.',
          teste:
            evento.plataforma === 'meta' ? !!config.meta_codigo_teste : !!config.google_so_validar,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', evento.id)
      if (error) console.error('enviar-eventos-anuncio: resposta não registrada', error.message)
    }
    return json({ ok: true, ...contagem })
  } catch (e) {
    console.error('enviar-eventos-anuncio:', (e as Error).message)
    return json({ ok: false, erro: (e as Error).message }, 500)
  }
})
