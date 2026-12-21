import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { encontrarLeadAtivo, anexarNotaContato, normalizarTelefone } from '../_shared/lead-dedup.ts'
import {
  processWhatsAppCommand,
  isAuthorizedPhone,
  isEquipePhone,
} from '../_shared/whatsapp-commands.ts'
import { recalcularAiScore } from '../_shared/lead-score.ts'
import { enviarEventoMensagem } from '../_shared/meta-messaging-capi.ts'
import { registrarRespostaEvento } from '../_shared/eventos-anuncio.ts'
import { anuncioPelaMensagem, lerReferenciaDoSite } from '../_shared/origem-anuncio.ts'
import {
  avisarComentarioInteressado,
  avisarMensagemDireta,
  comentarioDemonstraInteresse,
  extrairComentario,
  buscarPostComentado,
} from '../_shared/comentario-social.ts'
import { extrairMensagensDiretas } from '../_shared/mensagem-direta.ts'
import { registrarMensagemSocial } from '../_shared/social-inbox.ts'
import { assinaturaMetaValidaComVarios } from '../_shared/meta-assinatura.ts'
import { baixarETranscreverAudioWhatsApp } from '../_shared/audio-transcricao.ts'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { salvarMidiaPrivada, tipoAceito } from './lead-midia.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const supabase = createClient(supabaseUrl, supabaseKey)

// Meta Webhook Verification Token
// Sem valor padrão no código (o antigo era público no repositório). Se o secret faltar, a verificação
// de inscrição do webhook é recusada em vez de aceitar um token conhecido.
const VERIFY_TOKEN = Deno.env.get('META_VERIFY_TOKEN')
// Conferência da assinatura da Meta nos POSTs. META_WEBHOOK_SIGNATURE_MODE:
//   (vazio) ou 'log'     → só registra o resultado em meta_webhook_logs, não bloqueia;
//   'enforce'            → recusa com 403 TODO evento sem assinatura válida;
//   'page,instagram'     → recusa só os tipos (campo `object`) listados — o resto segue em 'log'.
// Só passa para bloqueio de um tipo depois de provar, em tráfego real, que os eventos verdadeiros
// dele passam (ver docs/postagem-automatica-redes.md). Segredos aceitos: META_APP_SECRET e, se
// existirem, META_APP_SECRET_WHATSAPP / META_APP_SECRET_2 (apps diferentes postam neste webhook).
const MODO_ASSINATURA = (Deno.env.get('META_WEBHOOK_SIGNATURE_MODE') || 'log').toLowerCase()
const bloqueiaTipo = (objeto: string): boolean =>
  MODO_ASSINATURA === 'enforce' ||
  MODO_ASSINATURA.split(',')
    .map((t) => t.trim())
    .includes(objeto)
const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || '1231947963330780'
const WHATSAPP_WABA_ID = Deno.env.get('WHATSAPP_WABA_ID') || '1530053735172401'

const R2_PUBLIC_BASE = 'https://imagens.carroeciamotors.com.br'

// Achado 19/08/2026: o `referral` que a Meta manda na primeira mensagem de
// clique-para-WhatsApp já vem com `thumbnail_url` (imagem do criativo do
// anúncio) — sempre chegou, sempre foi descartado (mesmo padrão do achado
// de referral.body em 17/08/2026). O link da Meta é assinado e expira
// (CDN do Facebook) — por isso baixa e re-hospeda no R2 (mesmo padrão de
// gerar-imagem) antes de gravar, senão a imagem para de carregar depois
// de um tempo. Nunca derruba a criação do lead se falhar — só fica sem
// thumbnail.
async function rehospedarThumbnail(thumbnailUrl: string): Promise<string | null> {
  try {
    const R2_ACCESS_KEY_ID = Deno.env.get('R2_ACCESS_KEY_ID')
    const R2_SECRET_ACCESS_KEY = Deno.env.get('R2_SECRET_ACCESS_KEY')
    const R2_ENDPOINT = Deno.env.get('R2_ENDPOINT')
    const R2_BUCKET = Deno.env.get('R2_BUCKET') || 'carroeciamotors-imagens'
    if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_ENDPOINT) return null

    const imgRes = await fetch(thumbnailUrl)
    if (!imgRes.ok) return null
    const bytes = new Uint8Array(await imgRes.arrayBuffer())
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg'
    const ext = contentType.includes('png') ? 'png' : 'jpg'

    const s3Client = new S3Client({
      region: 'auto',
      endpoint: R2_ENDPOINT,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
      forcePathStyle: true,
    })
    const key = `leads-anuncios/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`
    await s3Client.send(
      new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: bytes, ContentType: contentType }),
    )
    return `${R2_PUBLIC_BASE}/${key}`
  } catch (e) {
    console.error('Falha ao re-hospedar thumbnail do anúncio:', e)
    return null
  }
}

// Imagem do criativo que o cliente clicou (18/12/2026). A Meta manda `image_url` em anúncio de
// imagem e `thumbnail_url` (miniatura) em anúncio de vídeo; nunca os dois.
function imagemDoReferral(referral: any): string | null {
  return referral?.image_url || referral?.thumbnail_url || null
}

// Cliente que JÁ é lead e volta por outro anúncio de clique-para-WhatsApp (18/12/2026, pedido da
// Dryka). Antes o `referral` só era lido para lead novo, então esse clique se perdia. Agora:
// - o cartão do anúncio (anuncio_*) passa a mostrar o anúncio mais recente;
// - o anúncio anterior fica guardado no histórico do lead (lead_eventos, tipo 'anuncio');
// - a origem do lead (canal) NÃO muda: ela diz por onde o cliente chegou a primeira vez;
// - ctwa_clid só é preenchido se estava vazio (a venda continua ligada ao clique original).
// Melhor esforço: um erro aqui nunca pode atrapalhar o atendimento.
async function registrarAnuncioDeLeadExistente(leadId: string, referral: any): Promise<void> {
  try {
    const { data: atual } = await supabase
      .from('leads')
      .select('anuncio_titulo, anuncio_thumbnail_url, anuncio_video_url, ctwa_clid, anuncio_id')
      .eq('id', leadId)
      .maybeSingle()

    const imagemOriginal = imagemDoReferral(referral)
    const imagem = imagemOriginal ? await rehospedarThumbnail(imagemOriginal) : null
    const titulo = referral.headline ? String(referral.headline).slice(0, 300) : null
    const texto = referral.body ? String(referral.body).slice(0, 1500) : null
    const video = referral.video_url || null

    const atualizar: Record<string, unknown> = {
      anuncio_titulo: titulo,
      anuncio_texto: texto,
      anuncio_thumbnail_url: imagem,
      anuncio_video_url: video,
    }
    // anuncio_id e ctwa_clid andam juntos: valem o primeiro anúncio que trouxe o cliente.
    if (!atual?.ctwa_clid && referral.ctwa_clid) atualizar.ctwa_clid = referral.ctwa_clid
    if (!atual?.anuncio_id && !atual?.ctwa_clid && referral.source_id) {
      atualizar.anuncio_id = referral.source_id
    }
    const { error: erroUpdate } = await supabase.from('leads').update(atualizar).eq('id', leadId)
    if (erroUpdate) console.error('Falha ao atualizar anúncio do lead existente:', erroUpdate)

    const rede = String(referral.source_url || '')
      .toLowerCase()
      .includes('instagram')
      ? 'Instagram'
      : 'Facebook'
    const anterior = atual?.anuncio_titulo || atual?.anuncio_thumbnail_url
    await supabase.from('lead_eventos').insert({
      lead_id: leadId,
      tipo: 'anuncio',
      descricao: `Cliente voltou a falar pelo anúncio do ${rede}${titulo ? ` "${titulo}"` : ''}.${
        anterior ? ` Anúncio anterior: ${atual?.anuncio_titulo || 'sem título'}.` : ''
      }`,
      valor_anterior: anterior
        ? JSON.stringify({
            titulo: atual?.anuncio_titulo ?? null,
            imagem: atual?.anuncio_thumbnail_url ?? null,
            video: atual?.anuncio_video_url ?? null,
          })
        : null,
      valor_novo: JSON.stringify({
        anuncio_id: referral.source_id ?? null,
        tipo_midia: referral.media_type ?? null,
        titulo,
        imagem,
        video,
      }),
      feito_por: 'Sistema',
    })
  } catch (e) {
    console.error('Falha ao registrar anúncio de lead existente:', e)
  }
}

// 10/11/2026 — Status de entrega e reações no Conversador.
// A Meta avisa por webhook quando uma mensagem NOSSA foi entregue, lida ou falhou (statuses) e quando
// o cliente reage a ela (reaction). Antes esses avisos ficavam só em meta_webhook_logs. Agora ligam à
// linha de conversation_history pelo wamid (gravado no envio). Tudo aqui é "melhor esforço": um erro
// nunca pode atrapalhar o atendimento da Clara, por isso cada chamada vai dentro de try/catch.
const STATUS_DA_META: Record<string, string> = {
  sent: 'enviado',
  delivered: 'entregue',
  read: 'lido',
  failed: 'falhou',
}
const ORDEM_STATUS: Record<string, number> = { enviado: 1, entregue: 2, lido: 3 }

async function buscarLinhaPorWamid(wamid: string) {
  const { data, error } = await supabase
    .from('conversation_history')
    .select('id, status_envio, lead_id, sender')
    .eq('wamid', wamid)
    .limit(1)
    .maybeSingle()
  if (error) {
    console.error('Não achei mensagem pelo wamid (colunas de status existem?):', error.message)
    return null
  }
  return data
}

async function registrarStatusMensagem(st: any) {
  const novo = STATUS_DA_META[st?.status]
  const wamid = st?.id
  // "sent" não acrescenta nada: a linha já nasce como 'enviado' quando a Meta aceita o pedido.
  if (!wamid || !novo || novo === 'enviado') return

  let linha = await buscarLinhaPorWamid(wamid)
  if (!linha) {
    // O aviso pode chegar antes de o envio terminar de gravar o wamid: uma segunda tentativa.
    await new Promise((r) => setTimeout(r, 2000))
    linha = await buscarLinhaPorWamid(wamid)
  }
  // Sem linha = mensagem que não está no Conversador (ex.: alerta interno). Nada a atualizar.
  if (!linha) return

  const atual: string | null = linha.status_envio
  if (atual === 'falhou') return
  // Nunca "rebaixa": lido não volta a entregue. Falha sempre vale.
  if (novo !== 'falhou' && (ORDEM_STATUS[atual || ''] ?? 0) >= ORDEM_STATUS[novo]) return

  const campos: Record<string, unknown> = {
    status_envio: novo,
    status_em: st.timestamp
      ? new Date(Number(st.timestamp) * 1000).toISOString()
      : new Date().toISOString(),
  }
  if (novo === 'falhou') {
    const erro = st.errors?.[0]
    campos.erro_codigo = erro?.code != null ? String(erro.code) : null
    campos.erro_texto =
      String(erro?.error_data?.details || erro?.message || erro?.title || '').slice(0, 500) || null
  }
  const { error } = await supabase.from('conversation_history').update(campos).eq('id', linha.id)
  if (error) console.error('Falha ao gravar status da mensagem:', error.message)

  // 17/12/2026: a Meta aceita o envio e só depois avisa que barrou a mensagem de divulgação
  // (131049/130472). Se for a abertura da Clara a um lead, o ai-sdr decide o plano B (modelo de
  // serviço, nova tentativa em 25 h ou chat da OLX). Ele mesmo confere se a recusa se aplica.
  if (
    !error &&
    novo === 'falhou' &&
    linha.sender === 'bot' &&
    linha.lead_id &&
    ['131049', '130472'].includes(String(campos.erro_codigo ?? ''))
  ) {
    try {
      const pedirPlanoB = async () => {
        const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/ai-sdr`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
          },
          body: JSON.stringify({
            action: 'abertura_portal_recusada',
            lead_id: linha.lead_id,
            wamid,
            codigo: campos.erro_codigo,
          }),
          signal: AbortSignal.timeout(25_000),
        })
        return res.json().catch(() => ({}))
      }
      // O aviso de recusa pode chegar enquanto o envio original ainda segura a trava do lead.
      const r = await pedirPlanoB()
      if (r?.motivo === 'ja_processando') {
        await new Promise((ok) => setTimeout(ok, 3000))
        await pedirPlanoB()
      }
    } catch (e) {
      console.error('Plano B da abertura falhou:', e instanceof Error ? e.message : e)
    }
  }
}

async function registrarReacao(reacao: any) {
  const wamid = reacao?.message_id
  if (!wamid) return
  // Reação removida pelo cliente chega sem emoji: limpa o campo.
  const { error } = await supabase
    .from('conversation_history')
    .update({ reacao: reacao.emoji || null })
    .eq('wamid', wamid)
  if (error) console.error('Falha ao gravar reação:', error.message)
}

// Telefone digitado num formulário → formas em que a Meta pode gravar o mesmo número.
// Primeiro item = forma principal (55 + DDD + 8 dígitos, sem o 9, como a maioria dos leads do
// WhatsApp); segundo = com o 9. Número que não parece celular/fixo do Brasil → só os dígitos.
function variantesTelefoneBR(bruto: string): string[] {
  let d = normalizarTelefone(bruto)
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (!d.startsWith('55') || (d.length !== 12 && d.length !== 13)) return d ? [d] : []
  if (d.length === 13 && d[4] === '9') return [`${d.slice(0, 4)}${d.slice(5)}`, d]
  if (d.length === 12 && /[6-9]/.test(d[4])) return [d, `${d.slice(0, 4)}9${d.slice(4)}`]
  return [d]
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method === 'GET') {
    const url = new URL(req.url)
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')

    if (mode === 'subscribe' && VERIFY_TOKEN && token === VERIFY_TOKEN) {
      console.log('Webhook verified successfully!')
      return new Response(challenge, { status: 200 })
    } else {
      return new Response('Forbidden', { status: 403 })
    }
  }

  try {
    // Corpo bruto: a assinatura da Meta é calculada sobre os bytes exatos, antes de qualquer JSON.parse.
    const corpoBruto = await req.text()
    const payload = JSON.parse(corpoBruto)

    // Só eventos no formato da Meta (têm `object`) são assinados. O formulário do site (sem `object`)
    // segue o caminho de sempre, abaixo.
    let assinatura: { ok: boolean; motivo: string } = { ok: true, motivo: 'nao_aplicavel' }
    if (payload?.object) {
      const r = await assinaturaMetaValidaComVarios(
        corpoBruto,
        req.headers.get('x-hub-signature-256'),
        [
          Deno.env.get('META_APP_SECRET'),
          Deno.env.get('META_APP_SECRET_WHATSAPP'),
          Deno.env.get('META_APP_SECRET_2'),
        ],
      )
      // 'ok_segredo_2' = bateu com o 2º segredo da lista (sem expor o valor)
      assinatura = {
        ok: r.ok,
        motivo:
          r.ok && (r.segredoIndice ?? 0) > 0
            ? `ok_segredo_${(r.segredoIndice ?? 0) + 1}`
            : r.motivo,
      }
      if (!assinatura.ok && bloqueiaTipo(String(payload.object))) {
        console.warn('Webhook recusado: assinatura inválida (' + assinatura.motivo + ')')
        // Não guarda o conteúdo (pode ser lixo ou ataque); só o registro de que foi recusado.
        await supabase.from('meta_webhook_logs').insert({
          platform: 'desconhecida',
          event_type: String(payload.object).slice(0, 60),
          payload: { recusado: true, bytes: corpoBruto.length },
          processed: false,
          assinatura_ok: false,
          assinatura_motivo: assinatura.motivo,
        })
        return new Response(JSON.stringify({ error: 'Assinatura inválida' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }
    console.log('Received webhook payload:', JSON.stringify(payload))

    const platform =
      payload.object === 'instagram'
        ? 'instagram'
        : payload.object === 'whatsapp_business_account'
          ? 'whatsapp'
          : 'facebook'

    await supabase.from('meta_webhook_logs').insert({
      platform,
      event_type: payload.object,
      payload,
      processed: true,
      assinatura_ok: payload?.object ? assinatura.ok : null,
      assinatura_motivo: payload?.object ? assinatura.motivo : null,
    })

    if (
      payload.object === 'page' ||
      payload.object === 'instagram' ||
      payload.object === 'whatsapp_business_account'
    ) {
      const entries = payload.entry || []

      for (const entry of entries) {
        const changes = entry.changes || []

        // Direct do Instagram / Messenger (vem em entry.messaging): vai para a Central de Redes Sociais
        // (aba Mensagens), SEM criar lead — o CRM de leads da Clara é só de WhatsApp.
        for (const dm of extrairMensagensDiretas(payload.object, entry)) {
          const r = await registrarMensagemSocial(supabase, dm)
          // Só a mensagem NOVA do cliente avisa a dona (reenvio e resposta da equipe não avisam).
          if (r.nova && dm.direcao === 'entrada') {
            await avisarMensagemDireta(supabase, dm.plataforma, r.nome || 'Cliente', dm.texto)
          }
        }

        for (const change of changes) {
          const field = change.field
          const value = change.value

          // 1. Handle Public Comments / Feed -> Moderador Dashboard
          if (field === 'feed' || field === 'comments') {
            // Formatos diferentes por rede e filtro dos nossos próprios comentários: ver
            // _shared/comentario-social.ts (04/10/2026).
            const comentario = extrairComentario(platform, field, value, entry.id)
            if (comentario) {
              // A Meta reenvia o mesmo evento às vezes: não duplicar nem avisar duas vezes.
              const { data: jaExiste } = comentario.commentId
                ? await supabase
                    .from('social_comments')
                    .select('id')
                    .eq('comment_id', comentario.commentId)
                    .limit(1)
                    .maybeSingle()
                : { data: null }
              if (!jaExiste) {
                const interesse = comentarioDemonstraInteresse(comentario.message)
                const post = await buscarPostComentado(comentario.platform, comentario.postId)
                await supabase.from('social_comments').insert({
                  post_link: post.link,
                  post_resumo: post.resumo,
                  demonstra_interesse: interesse,
                  post_id: comentario.postId,
                  comment_id: comentario.commentId,
                  from_id: comentario.fromId,
                  from_name: comentario.fromName,
                  message: comentario.message,
                  platform: comentario.platform,
                  is_replied: false,
                })
                console.log('Public comment logged to social_comments.')

                // Comentário NÃO vira lead (CRM da Clara é só de WhatsApp): fica na aba Comentários da
                // Central Social, com selo de interesse, e a dona recebe o aviso.
                if (interesse) await avisarComentarioInteressado(supabase, comentario)
              }
            }
            continue // Skip lead generation for public comments
          }

          // 2. Handle Meta Lead Ads (leadgen) -> CRM Lead Pipeline
          if (field === 'leadgen') {
            const leadgenId = value?.leadgen_id
            const formId = value?.form_id

            if (leadgenId) {
              const pageToken =
                Deno.env.get('META_PAGE_ACCESS_TOKEN') || Deno.env.get('META_ADS_TOKEN') || ''
              if (pageToken) {
                try {
                  const leadRes = await fetch(
                    `https://graph.facebook.com/v20.0/${leadgenId}?access_token=${pageToken}`,
                  )
                  const leadData = await leadRes.json()
                  const fieldData = leadData.field_data || []
                  const getField = (name: string) => {
                    const field = fieldData.find((f: any) => f.name === name)
                    return field?.values?.[0] || ''
                  }

                  const leadNome = getField('full_name') || getField('name') || 'Lead Meta Ads'
                  const leadTelefoneRaw = getField('phone_number') || getField('phone') || ''
                  const leadEmail = getField('email') || ''
                  const leadInteresse =
                    getField('vehicle') || getField('interesse') || getField('produto') || ''
                  const cleanTelefone = leadTelefoneRaw.replace(/\D/g, '')

                  // 19/09/2026 (achado: se o formulário do anúncio tiver
                  // pergunta customizada além das 4 conhecidas -- ex: "melhor
                  // horário pra contato", "cidade", "forma de pagamento" --
                  // a Meta manda esse dado de verdade em field_data, mas só
                  // lemos os 4 nomes fixos acima, o resto era descartado em
                  // silêncio. Guarda o que sobrar em notas_internas, pra não
                  // perder informação que o cliente já respondeu no anúncio.
                  const CAMPOS_JA_LIDOS = [
                    'full_name',
                    'name',
                    'phone_number',
                    'phone',
                    'email',
                    'vehicle',
                    'interesse',
                    'produto',
                  ]
                  const camposExtras = fieldData.filter(
                    (f: any) => !CAMPOS_JA_LIDOS.includes(f.name),
                  )
                  const notasCamposExtras =
                    camposExtras.length > 0
                      ? `[Lead Ads — outras respostas do formulário]\n${camposExtras
                          .map((f: any) => `${f.name}: ${(f.values || []).join(', ')}`)
                          .join('\n')}`
                      : null

                  // 14/12/2026: mesmo lead com e sem o 9º dígito (ver busca do WhatsApp abaixo).
                  const variantesLeadAds = variantesTelefoneBR(cleanTelefone)
                  const { data: existingLeads } = await supabase
                    .from('leads')
                    .select('id')
                    .in('telefone', [...new Set([cleanTelefone, ...variantesLeadAds])])
                    // Lead marcado como duplicado (já juntado a outro) nunca recebe mensagem nova.
                    .or('motivo_perda.is.null,motivo_perda.neq.duplicado')
                    .order('created_at', { ascending: false })
                    .limit(1)

                  let leadId = existingLeads?.[0]?.id

                  if (!leadId && cleanTelefone) {
                    const { data: newLead } = await supabase
                      .from('leads')
                      .insert({
                        nome: leadNome,
                        telefone: cleanTelefone,
                        email: leadEmail || null,
                        origem: 'meta_lead_ads',
                        source: 'meta_lead_ads',
                        veiculo_interesse: leadInteresse || null,
                        tipo: 'compra',
                        status: 'novo',
                        temperatura: 'quente',
                        campanha: 'facebook_lead_ads',
                        notas_internas: notasCamposExtras,
                      })
                      .select()
                      .single()
                    leadId = newLead?.id

                    if (leadId) {
                      const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
                      const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

                      await fetch(`${supabaseUrl}/functions/v1/on-lead-created`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${serviceKey}`,
                        },
                        body: JSON.stringify({
                          id: leadId,
                          nome: leadNome,
                          email: leadEmail,
                          telefone: cleanTelefone,
                        }),
                      }).catch(console.error)

                      await fetch(`${supabaseUrl}/functions/v1/ai-sdr`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${serviceKey}`,
                        },
                        body: JSON.stringify({
                          action: 'init_conversation',
                          lead_id: leadId,
                          source: 'meta_lead_ads',
                          veiculo: leadInteresse,
                        }),
                      }).catch(console.error)

                      const waToken = Deno.env.get('WHATSAPP_TOKEN') || ''
                      const waPhoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || ''
                      if (waToken && waPhoneId) {
                        await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
                          method: 'POST',
                          headers: {
                            Authorization: `Bearer ${waToken}`,
                            'Content-Type': 'application/json',
                          },
                          body: JSON.stringify({
                            messaging_product: 'whatsapp',
                            to: '5534984080220',
                            type: 'text',
                            text: {
                              body: `\u{1F514} *Novo Lead via Meta Lead Ads!*\n\n\u{1F464} Nome: ${leadNome}\n\ud83d\udcde Telefone: ${cleanTelefone || 'N/A'}\n\ud83d\udce7 Email: ${leadEmail || 'N/A'}\n\ud83d\ude97 Interesse: ${leadInteresse || 'N/A'}\n\nAcesse o CRM para atendimento.`,
                            },
                          }),
                        }).catch(console.error)
                      }

                      console.log(`Lead Ads captured: ${leadNome} (${cleanTelefone})`)
                    }
                  }
                } catch (e) {
                  console.error('Error fetching leadgen data:', e)
                }
              }
            }
            continue
          }

          // 3. Handle Private Messages (DMs / WhatsApp) -> CRM
          if (field === 'messages') {
            if (payload.object === 'whatsapp_business_account') {
              console.log(
                `Processing WhatsApp message for Phone ID: ${WHATSAPP_PHONE_NUMBER_ID}, WABA ID: ${WHATSAPP_WABA_ID}`,
              )

              // Avisos de status das mensagens que enviamos (entregue/lido/falhou). Em paralelo e
              // isolados: erro aqui nunca interrompe o recebimento de mensagens abaixo.
              const statuses = value.statuses || []
              if (statuses.length > 0) {
                await Promise.all(
                  statuses.map((st: any) =>
                    registrarStatusMensagem(st).catch((e) =>
                      console.error('Erro ao processar status do WhatsApp:', e),
                    ),
                  ),
                )
              }

              const messages = value.messages || []
              const contacts = value.contacts || []

              for (const msg of messages) {
                // Trava contra reenvio de webhook (26/08/2026, achado real: a
                // mesma mensagem de áudio foi processada 3 vezes — a Meta
                // reenvia o mesmo wamid quando a resposta demora, e áudio
                // (baixar + transcrever + gerar resposta + gerar áudio +
                // subir + enviar) é bem mais lento que texto, estourando o
                // prazo deles quase sempre). Tenta "reservar" o wamid antes
                // de processar; se já foi processado, pula sem gerar
                // resposta duplicada.
                if (msg.id) {
                  const { error: dedupError } = await supabase
                    .from('whatsapp_mensagens_processadas')
                    .insert({ wamid: msg.id })
                  if (dedupError) {
                    // Conflito de chave primária = mensagem já processada
                    // antes (reenvio da Meta). Qualquer outro erro de banco
                    // aqui não deve travar o atendimento — segue normal.
                    if (dedupError.code === '23505') continue
                  }
                }

                // Reação (emoji) do cliente a uma mensagem nossa: só marca na mensagem. Não é
                // texto do cliente, então não cria "lead", não vira histórico e não aciona a Clara.
                if (msg.type === 'reaction') {
                  await registrarReacao(msg.reaction).catch((e) =>
                    console.error('Erro ao processar reação do WhatsApp:', e),
                  )
                  continue
                }

                const contact = contacts.find((c: any) => c.wa_id === msg.from)
                const senderName = contact?.profile?.name || 'Cliente WhatsApp'
                const senderPhone = msg.from

                // Achado 12/09/2026: este e o webhook que a Meta de fato chama
                // (whatsapp-webhook/index.ts e webhook-portais/index.ts nao
                // recebem trafego real) -- sem esta checagem, mensagem da
                // Adriana/Fernando virava lead novo e a Clara respondia como
                // se fosse cliente. isAuthorizedPhone tolera o wa_id vir sem
                // o 9o digito (ver whatsapp-commands.ts).
                if (isAuthorizedPhone(senderPhone) && msg.type === 'text' && msg.text?.body) {
                  const telefoneLimpo = senderPhone.replace(/\D/g, '')
                  const waTokenAdmin = Deno.env.get('WHATSAPP_TOKEN') || ''
                  const waPhoneIdAdmin =
                    Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || WHATSAPP_PHONE_NUMBER_ID
                  const respostaComando = await processWhatsAppCommand(
                    msg.text.body,
                    telefoneLimpo,
                    supabaseUrl,
                    supabaseKey,
                    waTokenAdmin,
                    waPhoneIdAdmin,
                  )
                  await supabase.from('agente_interacoes').insert({
                    usuario_telefone: telefoneLimpo,
                    mensagem_usuario: msg.text.body,
                    resposta_agente: respostaComando || '',
                    tipo_comando: 'admin',
                  })
                  if (respostaComando && waTokenAdmin && waPhoneIdAdmin) {
                    await fetch(`https://graph.facebook.com/v20.0/${waPhoneIdAdmin}/messages`, {
                      method: 'POST',
                      headers: {
                        Authorization: `Bearer ${waTokenAdmin}`,
                        'Content-Type': 'application/json',
                      },
                      body: JSON.stringify({
                        messaging_product: 'whatsapp',
                        to: telefoneLimpo,
                        type: 'text',
                        text: { body: respostaComando },
                      }),
                    }).catch(console.error)
                  }
                  continue
                }

                // Achado 29/10/2026 (PR #1, trazido em 24/11/2026): mensagem que NÃO
                // é texto vinda de número interno (ex.: tipo "system" em 19/10, foto,
                // áudio, botão) escapava da checagem acima e virava lead "Cliente
                // WhatsApp" — a Clara respondia e o reengajamento mandava template.
                // Número interno nunca é lead. Reação já foi tratada mais acima.
                // 25/11/2026: inclui a equipe sem comandos (Roberto, Pedro) —
                // ver EQUIPE_PHONES em whatsapp-commands.ts.
                if (isEquipePhone(senderPhone)) {
                  console.log(
                    `Mensagem do tipo ${msg.type} de número interno ignorada (não vira lead)`,
                  )
                  continue
                }

                // Mensagem pra guardar no histórico (o que a equipe vê no
                // Conversador) pode ser diferente da mensagem pra Clara
                // entender (ela não tem visão de imagem — só texto).
                let messageTextBruto = ''
                let mensagemParaClara = ''
                const foiAudio = msg.type === 'audio'
                // 12/12/2026 (pedido da Adriana): foto e documento do cliente (CNH, comprovante de
                // renda, documento do veículo...) vão para o bucket PRIVADO `leads-documentos`.
                // O arquivo só é baixado depois que o lead é identificado (precisa do lead_id no
                // caminho); aqui só guardamos o id da mídia.
                let midiaPendente: {
                  id: string
                  nome: string | null
                  legenda: string
                  documento: boolean
                  audio?: boolean
                } | null = null
                if (msg.type === 'image' && msg.image?.id) {
                  const legenda = (msg.image.caption || '').trim()
                  midiaPendente = { id: msg.image.id, nome: null, legenda, documento: false }
                  messageTextBruto = legenda || '[Cliente enviou uma imagem]'
                  mensagemParaClara = legenda
                    ? `[o cliente enviou uma foto com a legenda: "${legenda}"]`
                    : '[o cliente enviou uma foto/imagem nesta mensagem]'
                } else if (msg.type === 'document' && msg.document?.id) {
                  const legenda = (msg.document.caption || '').trim()
                  const nomeArq = String(msg.document.filename || 'sem nome')
                  if (tipoAceito(msg.document.mime_type)) {
                    midiaPendente = {
                      id: msg.document.id,
                      nome: msg.document.filename || null,
                      legenda,
                      documento: true,
                    }
                    messageTextBruto = `[Cliente enviou o documento "${nomeArq}"]`
                    mensagemParaClara = `[o cliente enviou o documento "${nomeArq}"; ele ficou salvo para a equipe analisar. Agradeça e diga que a equipe vai conferir. Não diga que leu o conteúdo.]`
                  } else {
                    messageTextBruto = `[Cliente enviou o arquivo "${nomeArq}" — tipo não aceito (aceitamos PDF, JPG, PNG, DOC e DOCX)]`
                    mensagemParaClara =
                      '[o cliente enviou um arquivo de tipo não aceito; peça para reenviar em PDF, foto JPG/PNG ou Word]'
                  }
                } else if (msg.type === 'audio' && msg.audio?.id) {
                  // Transcrição real de áudio (26/08/2026, pedido da Adriana):
                  // antes só avisava "recebi um áudio, não consigo abrir".
                  // Agora baixa e manda pro Gemini entender de verdade — Clara
                  // segue o atendimento normal a partir do que foi dito, só
                  // que a resposta sai em áudio (decidido em ai-sdr via
                  // foi_audio, não aqui).
                  const transcricao = await baixarETranscreverAudioWhatsApp(msg.audio.id)
                  // 18/12/2026 (pedido da Adriana): o arquivo do áudio também fica guardado no
                  // bucket PRIVADO, para a equipe ouvir no chat. O texto do histórico não muda
                  // (a transcrição), e o caminho vai na coluna audio_caminho.
                  midiaPendente = {
                    id: msg.audio.id,
                    nome: 'audio-do-cliente',
                    legenda: '',
                    documento: false,
                    audio: true,
                  }
                  messageTextBruto = transcricao
                    ? `[ÁUDIO] "${transcricao}"`
                    : '[Cliente enviou um áudio — não consegui entender o conteúdo, confira direto no WhatsApp]'
                  mensagemParaClara = transcricao
                    ? transcricao
                    : '[o cliente enviou um áudio, mas não consegui entender o que foi dito]'
                } else if (msg.type === 'interactive' && msg.interactive?.button_reply) {
                  // 19/09/2026 — resposta a um botão de resposta rápida
                  // (enviar_opcoes_rapidas, ai-sdr). Trata o título do botão
                  // como se o cliente tivesse digitado ele mesmo — não
                  // precisa de lógica nova na Clara pra entender.
                  const tituloBotao = msg.interactive.button_reply.title || ''
                  messageTextBruto = tituloBotao
                  mensagemParaClara = tituloBotao
                } else if (msg.type && msg.type !== 'text') {
                  // Outros tipos (vídeo, documento, figurinha, localização...)
                  // ainda não têm tratamento dedicado, mas não podem mais
                  // sumir em silêncio como sumiam antes.
                  const rotulos: Record<string, string> = {
                    video: 'um vídeo',
                    document: 'um documento',
                    sticker: 'uma figurinha',
                    location: 'uma localização',
                    contacts: 'um contato',
                  }
                  const rotulo = rotulos[msg.type] || `uma mensagem do tipo "${msg.type}"`
                  messageTextBruto = `[Cliente enviou ${rotulo} — tipo ainda não suportado no chat, confira direto no WhatsApp]`
                  mensagemParaClara = `[o cliente enviou ${rotulo} nesta mensagem, ainda não consigo abrir esse tipo de conteúdo]`
                } else {
                  messageTextBruto = msg.text?.body || ''
                }

                // Achado 18/08/2026 (auditoria de origem): clique em botão de
                // WhatsApp do site (cta-router.ts) embute uma referência no fim
                // da mensagem pré-preenchida, já que um link wa.me não carrega
                // nenhum dado — é o único jeito de saber que o contato veio do
                // site, e de qual página/botão/veículo, em vez de cair junto
                // com contato espontâneo de verdade em "whatsapp_organico".
                // Removida antes de guardar no histórico ou mandar pra Clara —
                // não deve aparecer pro time nem afetar a IA.
                const refMatch = lerReferenciaDoSite(messageTextBruto)
                const messageText = refMatch
                  ? messageTextBruto.slice(0, refMatch.index).trim()
                  : messageTextBruto

                // Pra texto puro, a mensagem pra Clara é a mesma já sem a
                // referência do site (pro caso de imagem/outro tipo,
                // mensagemParaClara já foi definida acima).
                if (!mensagemParaClara) mensagemParaClara = messageText

                // 14/12/2026: a Meta costuma mandar o wa_id SEM o 9º dígito (553491234567), mas o
                // lead de portal/formulário foi salvo COM o 9 (5534991234567). A busca exata não
                // achava o lead e criava outro "whatsapp_organico": a resposta do cliente sumia do
                // card original (11 pares duplicados em 30 dias). Busca pelas duas formas e fica com
                // o lead mais recente.
                const variantesRemetente = variantesTelefoneBR(senderPhone)
                const { data: leads } = await supabase
                  .from('leads')
                  .select('id')
                  .in('telefone', [...new Set([senderPhone, ...variantesRemetente])])
                  // Lead marcado como duplicado (já juntado a outro) nunca recebe mensagem nova.
                  .or('motivo_perda.is.null,motivo_perda.neq.duplicado')
                  .order('created_at', { ascending: false })
                  .limit(1)

                let leadId = leads?.[0]?.id

                if (!leadId) {
                  // Origem real da mensagem (12/08/2026, achado da auditoria de
                  // leads): antes toda mensagem de WhatsApp virava origem
                  // "whatsapp" genérico, mesmo vindo de anúncio (clique-para-
                  // WhatsApp do Facebook/Instagram). A Meta manda um objeto
                  // `referral` na primeira mensagem desses casos — sem ele, é
                  // contato orgânico de verdade (não veio de anúncio).
                  const referral = msg.referral
                  let origemDetectada = 'whatsapp_organico'
                  let campanhaDetectada: string | null = null
                  let veiculoDoAnuncio: string | null = null
                  let utmSourceDetectado: string | null = null
                  let utmCampaignDetectado: string | null = null
                  let gclidDetectado: string | null = null
                  let campanhaIdDetectada: string | null = null
                  let thumbnailAnuncio: string | null = null
                  let videoAnuncio: string | null = null
                  let tituloAnuncio: string | null = null
                  let textoAnuncio: string | null = null
                  // Achado 24/08/2026 (pedido da Adriana, Conversions API for
                  // Messaging): ctwa_clid identifica o clique exato no anuncio
                  // que abriu essa conversa de WhatsApp — sempre chegou dentro
                  // de referral, sempre foi descartado, igual os outros campos
                  // desse objeto antes dos achados de 17-19/08.
                  let ctwaClidDetectado: string | null = null
                  if (referral) {
                    const sourceUrl = (referral.source_url || '').toLowerCase()
                    origemDetectada = sourceUrl.includes('instagram')
                      ? 'instagram_ads'
                      : 'facebook_ads'
                    campanhaDetectada = referral.headline || referral.source_id || null
                    ctwaClidDetectado = referral.ctwa_clid || null
                    // Achado em auditoria (17/08/2026): a Meta manda o corpo do
                    // criativo do anúncio em referral.body — nos nossos anúncios
                    // isso sempre começa com "Marca Modelo Versao Ano: descrição"
                    // (gerado pelo mesmo texto comercial que usamos pra postar).
                    // Esse dado sempre chegou e sempre foi descartado — nunca
                    // virava veiculo_interesse, só o nome genérico da campanha.
                    if (referral.body) {
                      const primeiraLinha = referral.body.split('\n')[0]
                      const antesDoisPontos = primeiraLinha.split(':')[0].trim()
                      veiculoDoAnuncio = antesDoisPontos.slice(0, 200) || null
                    }
                    // Achado 19/08/2026: mesmo padrão de dado sempre chegou,
                    // sempre foi descartado — thumbnail_url/video_url do
                    // criativo, pra mostrar no Conversador qual anúncio o
                    // cliente clicou.
                    // 18/12/2026 (pedido da Dryka): thumbnail_url só vem em anúncio de VÍDEO;
                    // anúncio de IMAGEM manda a imagem em image_url (doc oficial da Meta, objeto
                    // referral). Só thumbnail_url era lido: na semana de 14/12, 2 de 19 leads de
                    // anúncio ficaram com imagem (justamente os 2 de vídeo).
                    const imagemDoAnuncio = imagemDoReferral(referral)
                    if (imagemDoAnuncio) {
                      thumbnailAnuncio = await rehospedarThumbnail(imagemDoAnuncio)
                    }
                    videoAnuncio = referral.video_url || null
                    // 08/12/2026 (paridade com o Skalo, cartão do anúncio no Conversador): o título e o
                    // texto do anúncio sempre chegaram em referral.headline/body e eram descartados.
                    // A Clara passa a saber o que o anúncio dizia, não só o modelo do carro.
                    tituloAnuncio = referral.headline
                      ? String(referral.headline).slice(0, 300)
                      : null
                    textoAnuncio = referral.body ? String(referral.body).slice(0, 1500) : null
                  } else if (refMatch) {
                    const { pagina, ctaType, veiculo, utmSource, utmCampaign, gclid } = refMatch
                    // 16/12/2026 (pedido da Dryka): quem chegou ao site por um link de veículo
                    // compartilhado (/s/<slug> leva com utm_source=compartilhamento) vira origem
                    // própria, para ela saber quanto o compartilhamento traz.
                    origemDetectada =
                      utmSource === 'compartilhamento' ? 'site_compartilhamento' : 'site_whatsapp'
                    campanhaDetectada = ctaType || pagina || null
                    veiculoDoAnuncio = veiculo || null
                    utmSourceDetectado = utmSource || null
                    utmCampaignDetectado = utmCampaign || null
                    gclidDetectado = gclid || null
                    campanhaIdDetectada = refMatch.campanhaGoogle || null
                  } else {
                    // Etapa 3 do funil (21/12/2026): conversa aberta pelo botão de WhatsApp do
                    // anúncio do Google. Não vem id nenhum, só a frase pronta do anúncio.
                    const anuncio = await anuncioPelaMensagem(supabase, messageText)
                    if (anuncio) {
                      origemDetectada = `${anuncio.plataforma}_ads`
                      campanhaDetectada = anuncio.campanha_nome
                      campanhaIdDetectada = anuncio.campanha_id
                    }
                  }

                  const { data: newLead } = await supabase
                    .from('leads')
                    .insert({
                      nome: senderName,
                      telefone: senderPhone,
                      origem: origemDetectada,
                      source: 'whatsapp',
                      campanha: campanhaDetectada,
                      utm_campaign: referral?.source_id || utmCampaignDetectado || null,
                      utm_source: utmSourceDetectado || null,
                      gclid: gclidDetectado || null,
                      anuncio_id: referral?.source_id || null,
                      campanha_id: campanhaIdDetectada,
                      veiculo_interesse: veiculoDoAnuncio,
                      anuncio_thumbnail_url: thumbnailAnuncio,
                      anuncio_video_url: videoAnuncio,
                      anuncio_titulo: tituloAnuncio,
                      anuncio_texto: textoAnuncio,
                      ctwa_clid: ctwaClidDetectado,
                      tipo: 'compra',
                      status: 'novo',
                    })
                    .select()
                    .single()
                  leadId = newLead?.id

                  // Conversions API for Messaging (24/08/2026, pedido da
                  // Adriana): so dispara LeadSubmitted pra lead que veio de
                  // clique em anuncio de verdade (tem referral) — contato
                  // organico nao e "lead capturado por anuncio". Testado
                  // contra o validador real da Meta antes de usar aqui:
                  // ctwa_clid e OBRIGATORIO nesse dataset — sem ele a Meta
                  // rejeita o evento inteiro, entao nem tenta mandar se nao
                  // capturou (evita chamada fadada a falhar). Nunca derruba
                  // a criacao do lead se a Meta falhar de qualquer jeito.
                  if (
                    leadId &&
                    ctwaClidDetectado &&
                    (origemDetectada === 'facebook_ads' || origemDetectada === 'instagram_ads')
                  ) {
                    try {
                      const resposta = await enviarEventoMensagem({
                        eventName: 'LeadSubmitted',
                        eventId: `lead-${leadId}`,
                        telefone: senderPhone,
                        ctwaClid: ctwaClidDetectado,
                      })
                      await registrarRespostaEvento(supabase, {
                        leadId,
                        plataforma: 'meta',
                        evento: 'lead',
                        resposta,
                      })
                    } catch (err) {
                      console.error(
                        'Erro ao enviar LeadSubmitted pro Conversions API for Messaging:',
                        err,
                      )
                    }
                  }
                } else if (msg.referral) {
                  await registrarAnuncioDeLeadExistente(leadId, msg.referral)
                }

                if (leadId) {
                  // Foto/documento: baixa agora e grava no bucket privado. Se falhar, a conversa
                  // mostra o aviso e a equipe confere no WhatsApp (nunca perde a mensagem).
                  let textoHistorico = messageText
                  let audioCaminho: string | null = null
                  if (midiaPendente) {
                    const r = await salvarMidiaPrivada(
                      supabase,
                      leadId,
                      midiaPendente.id,
                      midiaPendente.nome,
                      midiaPendente.legenda,
                      midiaPendente.audio === true,
                    )
                    if (r.ok && midiaPendente.audio) {
                      audioCaminho = r.caminho
                    } else if (r.ok) {
                      textoHistorico = r.marcador
                    } else if (midiaPendente.audio) {
                      // Sem a cópia do áudio a conversa segue igual: fica só a transcrição.
                      console.error(`Áudio do cliente não guardado (lead ${leadId}): ${r.motivo}`)
                    } else {
                      console.error(`Mídia do cliente não salva (lead ${leadId}): ${r.motivo}`)
                      textoHistorico = `${messageText} — não consegui salvar o arquivo (${r.motivo}), confira direto no WhatsApp`
                      if (midiaPendente.documento) {
                        mensagemParaClara =
                          '[o cliente enviou um arquivo, mas não consegui salvar; peça para reenviar em PDF ou foto]'
                      }
                    }
                  }
                  // Achado em auditoria (13/08/2026): conversation_history.sender
                  // tem uma trava que só aceita 'bot'/'client'/'human' — mandar o
                  // nome da pessoa aqui (ex: "Adriana Araújo") violava a trava e
                  // falhava em silêncio, então a mensagem do cliente nunca era
                  // salva (só a resposta da Clara). senderName continua guardado
                  // em leads.nome, que é onde o nome de verdade deve ficar.
                  const linhaCliente = {
                    lead_id: leadId,
                    sender: 'client',
                    message_text: textoHistorico,
                  }
                  let { error: chError } = await supabase
                    .from('conversation_history')
                    .insert(
                      audioCaminho
                        ? { ...linhaCliente, audio_caminho: audioCaminho }
                        : linhaCliente,
                    )
                  // Coluna audio_caminho ainda não existe (migration não aplicada): grava sem ela.
                  if (chError && audioCaminho) {
                    console.error('Insert com audio_caminho falhou, gravando sem:', chError.message)
                    ;({ error: chError } = await supabase
                      .from('conversation_history')
                      .insert(linhaCliente))
                  }
                  if (chError) {
                    console.error('Erro ao salvar mensagem do cliente:', chError)
                    await supabase
                      .from('lead_errors')
                      .insert({
                        lead_data: {
                          source: 'receive-leads',
                          lead_id: leadId,
                          timestamp: new Date().toISOString(),
                        },
                        error_message: `Falha ao salvar conversation_history: ${chError.message}`,
                      })
                      .catch(() => {})
                  }

                  // Reativado em 12/08/2026 — chama a Clara pra responder de
                  // verdade a mensagens depois da primeira (ver ai-sdr,
                  // action 'continue_conversation'). Ficava comentado, sem
                  // nenhuma automação depois do primeiro contato. A própria
                  // action confere `leads.ai_enabled` e pula se um humano já
                  // assumiu a conversa — não precisa checar aqui de novo.
                  // `await` de propósito: função Deno não garante execução
                  // em segundo plano depois da resposta HTTP sem
                  // EdgeRuntime.waitUntil (não usado em nenhum outro lugar do
                  // projeto ainda, não quis introduzir sem testar isolado).
                  // Usa mensagemParaClara (não messageText) — pra imagem/
                  // outro tipo, o texto rico com [IMAGEM]/url é só pro
                  // histórico do painel; a Clara não tem visão, recebe uma
                  // descrição em texto do que chegou.
                  if (mensagemParaClara) {
                    try {
                      await supabase.functions.invoke('ai-sdr', {
                        body: {
                          action: 'continue_conversation',
                          lead_id: leadId,
                          mensagem: mensagemParaClara,
                          // Pedido da Adriana 26/08/2026: Clara só responde por
                          // áudio (voz clonada dela) quando o cliente mandou
                          // áudio primeiro nesta mensagem.
                          foi_audio: foiAudio,
                        },
                      })
                    } catch (e) {
                      console.error('Erro ao chamar ai-sdr:', e)
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    if (payload.nome && payload.telefone && !payload.object) {
      const origemForm = payload.origem || 'site_formulario'
      // Simulador de financiamento (28/11/2026): o cliente digita "(34) 99999-9999", mas a Meta
      // grava quem chama no WhatsApp quase sempre com 55 + DDD + 8 dígitos, sem o 9 (124 de 151
      // leads em 120 dias). Guardar no mesmo formato faz a conversa que vier depois cair NESTE
      // lead, em vez de criar outro. Procura as duas formas antes de criar.
      const variantes = origemForm === 'site_simulador' ? variantesTelefoneBR(payload.telefone) : []
      const cleanTelefone = variantes[0] || normalizarTelefone(payload.telefone)
      let leadExistente: Awaited<ReturnType<typeof encontrarLeadAtivo>> = null
      for (const tel of variantes.length ? variantes : [cleanTelefone]) {
        leadExistente = await encontrarLeadAtivo(supabase, {
          telefone: tel,
          email: payload.email || null,
        })
        if (leadExistente) break
      }
      const textoExtra =
        typeof payload.observacoes === 'string' ? payload.observacoes.slice(0, 1000) : ''
      const veiculoId =
        typeof payload.veiculo_id === 'string' && /^[0-9a-f-]{36}$/i.test(payload.veiculo_id)
          ? payload.veiculo_id
          : null

      const { data: newLead, error } = leadExistente
        ? await supabase
            .from('leads')
            .update({
              veiculo_interesse: payload.veiculo_interesse || undefined,
              observacoes: [anexarNotaContato(leadExistente.observacoes, origemForm), textoExtra]
                .filter(Boolean)
                .join('\n'),
              updated_at: new Date().toISOString(),
            })
            .eq('id', leadExistente.id)
            .select('id')
            .single()
        : await supabase
            .from('leads')
            .insert({
              nome: payload.nome,
              telefone: cleanTelefone,
              email: payload.email,
              origem: origemForm,
              veiculo_interesse: payload.veiculo_interesse,
              ...(veiculoId ? { veiculo_id: veiculoId } : {}),
              ...(payload.campanha ? { campanha: String(payload.campanha).slice(0, 100) } : {}),
              ...(textoExtra ? { observacoes: textoExtra } : {}),
              ...(origemForm === 'site_simulador' ? { tipo: 'compra', temperatura: 'quente' } : {}),
              status: 'novo',
            })
            .select('id')
            .single()

      if (error) throw error

      // Só o id volta para o navegador (antes voltava a linha inteira do lead: quem mandasse o
      // telefone de outra pessoa recebia os dados do lead dela).
      return new Response(JSON.stringify({ success: true, lead_id: newLead?.id ?? null }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    console.error('Error processing webhook:', err)
    await supabase
      .from('lead_errors')
      .insert({
        lead_data: { source: 'receive-leads', timestamp: new Date().toISOString() },
        error_message: err.message,
      })
      .catch(() => {})
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
