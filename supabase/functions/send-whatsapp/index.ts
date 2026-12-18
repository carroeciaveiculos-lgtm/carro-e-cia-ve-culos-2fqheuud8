import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import { constantTimeEqual } from '../_shared/hmac-validator.ts'
import {
  LIMITE_AUDIO_BYTES,
  TIPOS_AUDIO_EQUIPE,
  audioConfere,
  base64ParaBytes,
  subirAudioNaMeta,
} from './audio.ts'

const R2_BASE_URL = 'https://imagens.carroeciamotors.com.br'

// Achado 15/09/2026: fotos sincronizadas do Google Drive nao passam pelo
// resize que o formulario de cadastro ja faz (src/lib/image-resize.ts) --
// ficam no tamanho bruto da camera do celular, as vezes >5MB. WhatsApp
// recusa qualquer imagem acima de 5MB (erro 131053 "Media upload error"),
// e a falha e assincrona/silenciosa -- ninguem ficava sabendo que a foto
// nao chegou no cliente. Redimensiona via Cloudflare Image Resizing (zona
// ja habilitada, mesmo mecanismo usado no site -- ver
// src/lib/image-utils.ts, applyCloudflareResize) antes de mandar pro Meta.
// Nao mexe em URL que nao seja da nossa zona R2 (link externo passa direto).
function otimizarImagemParaWhatsApp(url: string): string {
  if (!url || !url.startsWith(R2_BASE_URL)) return url
  if (url.includes('/cdn-cgi/image/')) return url
  const pathAndQuery = url.slice(R2_BASE_URL.length)
  return `${R2_BASE_URL}/cdn-cgi/image/width=1280,quality=75,format=jpeg${pathAndQuery}`
}

// 29/11/2026 (autorizado pela Adriana): antes qualquer pessoa que achasse o endereço desta function
// mandava WhatsApp pelo número da Clara (verify_jwt=false e nenhuma conferência interna).
// Agora só passa: (a) outra function nossa — chave service_role (supabase.functions.invoke de
// ai-sdr, follow-up-2h-cron, ml-webhook) ou x-internal-secret; (b) usuário logado no painel que
// existe em `usuarios` e não está bloqueado (ConversationPanel, LeadManagementPanel).
// A chave pública (anon) não é usuário: auth.getUser recusa.
async function chamadaAutorizada(req: Request): Promise<boolean> {
  if (isInternalRequestAuthorized(req)) return true

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim()
  const apikey = (req.headers.get('apikey') || '').trim()
  if (
    serviceKey &&
    (constantTimeEqual(token, serviceKey) || constantTimeEqual(apikey, serviceKey))
  ) {
    return true
  }
  if (!token) return false

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data?.user) return false
  const { data: usuario } = await admin
    .from('usuarios')
    .select('nivel')
    .eq('id', data.user.id)
    .maybeSingle()
  return !!usuario && usuario.nivel !== 'bloqueado'
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!(await chamadaAutorizada(req))) return unauthorizedResponse(corsHeaders)

  try {
    const payload = await req.json()
    const {
      action,
      to,
      templateName,
      components,
      documentUrl,
      filename,
      text,
      leadId,
      buttons,
      catalogId,
      productRetailerId,
    } = payload
    // origem declara quem está chamando esta function, pra gravar o sender
    // certo no histórico e decidir se desliga a Clara pro lead (ver abaixo).
    // Default 'sistema' é a opção mais segura pra chamada antiga sem esse
    // campo — nunca desliga a IA por engano.
    const origem: 'atendente' | 'clara' | 'sistema' =
      payload.origem === 'atendente' || payload.origem === 'clara' ? payload.origem : 'sistema'

    if (!to) {
      return new Response(JSON.stringify({ error: "O número 'to' é obrigatório." }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 16/12/2026: formulários do site gravam o telefone como digitado, sem o 55
    // (ex.: "(34) 9xxxx-xxxx" = 11 dígitos). Sem o código do país a Meta lê "34" como
    // Espanha e devolve 131026 (não entregue). Número brasileiro de 10/11 dígitos ganha o 55.
    const soDigitos = String(to).replace(/\D/g, '')
    const cleanTo =
      soDigitos.length === 10 || soDigitos.length === 11 ? `55${soDigitos}` : soDigitos
    const waToken = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')!
    const waPhoneId =
      Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')!

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    let body: any = {
      messaging_product: 'whatsapp',
      to: cleanTo,
    }

    // 18/12/2026: áudio gravado no chat de Conversas. Confere o arquivo, sobe na Meta (sem
    // endereço público) e depois guarda uma cópia no bucket PRIVADO do lead, para a equipe ouvir.
    let audioEquipe: { bytes: Uint8Array; mime: string; ext: string } | null = null
    if (action === 'audio') {
      const mime = String(payload.audioMime || '')
      const tipo = TIPOS_AUDIO_EQUIPE[mime]
      const bytes =
        typeof payload.audioBase64 === 'string' ? base64ParaBytes(payload.audioBase64) : null
      const falha = (motivo: string, status = 400) =>
        new Response(JSON.stringify({ error: 'audio_invalido', motivo }), {
          status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      if (!leadId) return falha('Áudio precisa estar ligado a um lead.')
      if (!tipo || !bytes) return falha('Formato de áudio não aceito. Grave de novo.')
      if (bytes.length > LIMITE_AUDIO_BYTES) return falha('Áudio grande demais (máximo 16 MB).')
      if (!audioConfere(mime, bytes))
        return falha('O arquivo de áudio veio corrompido. Grave de novo.')
      const subida = await subirAudioNaMeta(waToken, waPhoneId, bytes, mime, tipo.ext)
      if ('erro' in subida) {
        console.error('Meta recusou a subida do áudio:', JSON.stringify(subida.erro))
        return falha('O WhatsApp recusou o arquivo de áudio.', 502)
      }
      body.type = 'audio'
      body.audio = tipo.voz ? { id: subida.id, voice: true } : { id: subida.id }
      audioEquipe = { bytes, mime, ext: tipo.ext }
    }

    if (action === 'template') {
      body.type = 'template'
      body.template = {
        name: templateName,
        language: { code: 'pt_BR' },
        components: components || [],
      }
    } else if (action === 'document') {
      body.type = 'document'
      body.document = {
        link: documentUrl,
        filename: filename || 'documento.pdf',
        caption: text || '',
      }
    } else if (action === 'image') {
      // Permite o envio de fotos do estoque pelo chat do CRM
      body.type = 'image'
      body.image = {
        link: otimizarImagemParaWhatsApp(documentUrl),
        caption: text || '',
      }
    } else if (action === 'video') {
      // Adicionado em 12/08/2026 pra Clara mandar vídeo do veículo — espelha
      // o branch 'image' acima.
      body.type = 'video'
      body.video = {
        link: documentUrl,
        caption: text || '',
      }
    } else if (action === 'buttons') {
      // 19/09/2026 — botões de resposta rápida (até 3, título de até 20
      // caracteres cada, limite do próprio WhatsApp). A resposta do cliente
      // chega como mensagem tipo 'interactive'/button_reply — tratada em
      // receive-leads/index.ts como se fosse texto normal (o título do
      // botão vira a mensagem), pra não precisar de lógica nova na Clara.
      body.type = 'interactive'
      body.interactive = {
        type: 'button',
        body: { text: text || '' },
        action: {
          buttons: (Array.isArray(buttons) ? buttons : [])
            .slice(0, 3)
            .map((label: string, i: number) => ({
              type: 'reply',
              reply: { id: `opt_${i}`, title: String(label).slice(0, 20) },
            })),
        },
      }
    } else if (action === 'product') {
      // 22/09/2026 — card nativo de produto do catálogo do WhatsApp (Clara,
      // tool enviar_produto_catalogo). catalogId/productRetailerId vêm do
      // catálogo "Carro e Cia - WhatsApp" (vertical commerce) já vinculado à
      // WABA; productRetailerId = veiculos.id (mesmo valor usado como "id"
      // no feed gerado por public-inventory-feed?formato=commerce).
      body.type = 'interactive'
      body.interactive = {
        type: 'product',
        body: { text: text || '' },
        action: {
          catalog_id: catalogId,
          product_retailer_id: productRetailerId,
        },
      }
    } else if (action === 'location') {
      // 19/09/2026 — pin de localização real, em vez de só endereço em
      // texto. Genérico (recebe lat/long por parâmetro) -- nenhuma
      // coordenada fixa aqui, pra nunca mandar pin errado sem confirmação.
      body.type = 'location'
      body.location = {
        latitude: payload.latitude,
        longitude: payload.longitude,
        name: payload.locationName || '',
        address: payload.locationAddress || '',
      }
    } else if (action !== 'audio') {
      body.type = 'text'
      body.text = { body: text }
    }

    // 17/12/2026: "Corrigir mensagem" no chat. A API da Meta não edita nem apaga mensagem já
    // entregue; a correção vai como RESPOSTA citando a mensagem errada (context.message_id),
    // para o cliente ver a qual texto ela se refere. Só aceita um wamid bem formado.
    const responderA = typeof payload.responderA === 'string' ? payload.responderA.trim() : ''
    if (responderA && /^wamid\.[A-Za-z0-9+/=_-]{10,300}$/.test(responderA)) {
      body.context = { message_id: responderA }
    }

    const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error('Erro retornado pelo WhatsApp do Meta:', JSON.stringify(data))
      return new Response(JSON.stringify({ error: 'Meta API Error', details: data }), {
        status: res.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let iaDesligadaAgora = false
    if (leadId) {
      let msgText = text || `[Template: ${templateName}]`
      if (action === 'document') msgText = `[Documento Enviado: ${filename}] ${text || ''}`
      // Achado 23/08/2026: gravava só o rótulo "[Imagem Enviada]", sem a
      // URL — o painel não tinha como mostrar a imagem de volta, só o
      // texto. Usa o mesmo formato [IMAGEM]<url> que receive-leads grava
      // pra foto recebida do cliente, pra ConversationPanel.tsx renderizar
      // os dois lados da conversa igual.
      if (action === 'image') msgText = `[IMAGEM]${documentUrl}${text ? '\n' + text : ''}`
      if (action === 'product') msgText = `[Card do catálogo enviado] ${text || ''}`
      // 19/09/2026 — mesmo espírito: grava as opções junto do texto, pra
      // quem olhar o histórico depois entender que era uma pergunta com
      // botões, não texto solto.
      if (action === 'buttons') {
        const opcoes = Array.isArray(buttons) ? buttons.join(' | ') : ''
        msgText = `${text || ''}${opcoes ? `\n[Opções: ${opcoes}]` : ''}`
      }
      if (action === 'location') {
        msgText = `[Localização enviada]${payload.locationName ? ` ${payload.locationName}` : ''}`
      }
      // Cópia do áudio da equipe no bucket privado (só quem enxerga o lead ouve). Se falhar, o
      // áudio já foi entregue: o histórico só fica sem o botão de ouvir.
      let audioCaminho: string | null = null
      if (audioEquipe) {
        msgText = '[Áudio enviado pela equipe]'
        const caminho = `${leadId}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}_equipe.${audioEquipe.ext}`
        const { error: upErr } = await supabase.storage
          .from('leads-documentos')
          .upload(caminho, audioEquipe.bytes, { contentType: audioEquipe.mime, upsert: false })
        if (upErr) console.error('Cópia do áudio da equipe não guardada:', upErr.message)
        else audioCaminho = caminho
      }

      // Achado 17/09/2026: antes desta correção, todo envio por aqui gravava
      // sender:'human' sem checar quem chamou — a foto/vídeo de veículo que
      // a própria Clara manda (ai-sdr, enviar_midia_veiculo) e a mensagem de
      // boas-vindas automática do ml-webhook ficavam com o rótulo errado.
      // 10/11/2026: guarda o wamid (id da mensagem no WhatsApp) para o webhook da Meta poder
      // marcar depois "entregue/lido/falhou" nesta mesma linha (receive-leads). Se as colunas
      // novas ainda não existirem, cai para o insert simples: o histórico nunca se perde.
      const wamid: string | null = data?.messages?.[0]?.id ?? null
      const linha = {
        lead_id: leadId,
        sender: origem === 'atendente' ? 'human' : 'bot',
        message_text: msgText,
      }
      const comAudio = audioCaminho ? { audio_caminho: audioCaminho } : {}
      let { error: dbError } = await supabase.from('conversation_history').insert(
        wamid
          ? {
              ...linha,
              ...comAudio,
              wamid,
              status_envio: 'enviado',
              status_em: new Date().toISOString(),
            }
          : { ...linha, ...comAudio },
      )
      if (dbError && wamid) {
        console.error('Insert com status falhou, gravando sem rastreio:', dbError)
        ;({ error: dbError } = await supabase.from('conversation_history').insert(linha))
      }
      if (dbError) console.error('Erro ao gravar histórico do vendedor:', dbError)

      // Atendente respondendo texto de verdade pelo painel = assumiu a
      // conversa, desliga a Clara pra esse lead. Foto/documento/template
      // avulsos do mesmo atendente NÃO desligam (decisão da Adriana,
      // 17/09/2026) — só resposta de texto conta.
      const ehTextoLivre = ![
        'template',
        'document',
        'image',
        'video',
        'buttons',
        'location',
        'product',
      ].includes(action)
      // 11/11/2026: agora é uma PAUSA com hora marcada (ai_desligada_auto_em). Se o cliente
      // escrever e ficar 2 h sem resposta, clara-retomada-cron religa a Clara. Só marca quando a
      // Clara estava ligada (ou já pausada por texto): se alguém desligou pelo BOTÃO (marca nula e
      // ai_enabled=false), a resposta do atendente não transforma isso em pausa.
      if (origem === 'atendente' && ehTextoLivre) {
        const { data: pausados, error: aiOffError } = await supabase
          .from('leads')
          .update({ ai_enabled: false, ai_desligada_auto_em: new Date().toISOString() })
          .eq('id', leadId)
          .or('ai_enabled.is.null,ai_enabled.eq.true,ai_desligada_auto_em.not.is.null')
          .select('id')
        if (aiOffError) console.error('Erro ao pausar IA do lead:', aiOffError)
        else iaDesligadaAgora = (pausados?.length ?? 0) > 0
      }
    }

    // `ia_desligada_agora` avisa o painel que essa chamada específica foi a
    // que desligou a Clara (pedido da Adriana, 17/09/2026) — o toggle já
    // reflete o estado via realtime, mas sem isso o atendente só percebe se
    // olhar o toggle depois.
    return new Response(JSON.stringify({ ...data, ia_desligada_agora: iaDesligadaAgora }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
