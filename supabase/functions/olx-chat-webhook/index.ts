import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { constantTimeEqual } from '../_shared/hmac-validator.ts'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'
import { registrarLeadPortal } from '../_shared/lead-portal.ts'
import { pareceProapaganda, responderPeloChatOlx } from './resposta-clara.ts'

// Recebe as mensagens do CHAT da OLX (webhook OLX → CRM) e as grava como lead.
//
// POR QUE EXISTE (12/12/2026): o aviso por e-mail do chat da OLX não traz contato, mas o webhook de
// chat traz nome, e-mail e telefone do comprador. Fonte oficial lida em 12/12/2026:
// https://developers.olx.com.br/chat/receive_message.html (atualizada em 07/12/2026).
// Campos: chatId, message, senderType (account|system), email, name, phone, messageTimestamp,
// messageId, origin (buyer|seller), listId. A página NÃO diz se `phone` vem sempre preenchido.
//
// SEGURANÇA: a OLX não assina a chamada (só informa o IP de saída 54.162.151.93). A URL cadastrada
// leva um segredo (`?k=<OLX_CHAT_WEBHOOK_SECRET>`, o cadastro aceita no máximo 100 caracteres). Sem o
// segredo configurado no Supabase a função recusa tudo (503): nasce desligada.
//
// ESTADO (17/12/2026): ATIVO desde 12/12 (cadastro HTTP 201; 9 conversas recebidas até 17/12).
// Nota antiga: código pronto, NÃO ativado. Faltam (ações da Adriana / OLX): escopo `chat` na autorização
// OAuth (`OLX_SCOPE`), o segredo acima, e cadastrar o webhook em POST /autoservice/v1/chat.
//
// Responde 200 para tudo que for válido (a OLX não reenvia; a chave em portal_leads_recebidos impede
// duplicar). Mensagens do vendedor e do sistema não viram lead.

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

const texto = (v: unknown): string | null => {
  const s = typeof v === 'string' ? v.trim() : ''
  return s ? s : null
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'método não permitido' }, 405)

  // Chamada INTERNA (receive-leads / ai-sdr, com a service role): a Meta recusou a abertura da Clara
  // pelo WhatsApp (131049/130472) depois que a conversa do chat já tinha chegado. A recusa vem pelo
  // webhook de status da Meta, segundos depois do envio, então a checagem feita na chegada da
  // mensagem do chat não a enxerga: este caminho cobre esse atraso.
  const chaveServico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (
    (chaveServico &&
      constantTimeEqual(req.headers.get('Authorization') ?? '', `Bearer ${chaveServico}`)) ||
    isInternalRequestAuthorized(req)
  ) {
    const corpo = await req.json().catch(() => null)
    if (corpo?.acao !== 'whatsapp_recusado' || typeof corpo?.lead_id !== 'string') {
      return json({ error: 'ação interna inválida' }, 400)
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: chat } = await supabase
      .from('olx_chats')
      .select('chat_id, ultima_mensagem_id')
      .eq('lead_id', corpo.lead_id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!chat) return json({ clara: { status: 'ignorado', motivo: 'sem_chat_olx' } })
    const clara = await responderPeloChatOlx(supabase, {
      chatId: chat.chat_id,
      messageId: chat.ultima_mensagem_id ?? chat.chat_id,
      leadId: corpo.lead_id,
    })
    return json({ clara })
  }

  const esperado = Deno.env.get('OLX_CHAT_WEBHOOK_SECRET')
  if (!esperado) return json({ error: 'webhook de chat da OLX não configurado' }, 503)
  const recebido = new URL(req.url).searchParams.get('k') ?? ''
  if (!constantTimeEqual(recebido, esperado)) return json({ error: 'não autorizado' }, 401)

  try {
    const msg = await req.json().catch(() => null)
    if (!msg || typeof msg !== 'object') return json({ error: 'corpo inválido' }, 400)

    // Só a mensagem do comprador interessa. A do vendedor e a do sistema são ignoradas.
    if (msg.origin !== 'buyer' || msg.senderType === 'system') {
      return json({ ignorado: 'mensagem do vendedor ou do sistema' })
    }
    const messageId = texto(msg.messageId) ?? texto(msg.chatId)
    if (!messageId) return json({ error: 'mensagem sem messageId/chatId' }, 400)

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // listId (anúncio na OLX) → nosso veículo, pela tabela de anúncios enviados.
    let veiculoId: string | null = null
    let veiculoInteresse: string | null = null
    const listId = texto(String(msg.listId ?? ''))
    if (listId) {
      const { data: anuncio } = await supabase
        .from('olx_anuncios')
        .select('veiculo_id')
        .eq('list_id', listId)
        .maybeSingle()
      if (anuncio?.veiculo_id) {
        veiculoId = anuncio.veiculo_id
        const { data: v } = await supabase
          .from('veiculos')
          .select('marca, modelo, ano_modelo')
          .eq('id', anuncio.veiculo_id)
          .maybeSingle()
        if (v) veiculoInteresse = `${v.marca} ${v.modelo} ${v.ano_modelo || ''}`.trim()
      }
    }

    const mensagem = texto(msg.message)
    const res = await registrarLeadPortal(supabase, {
      chave: `olx-chat:${messageId}`,
      origem: 'olx',
      externalId: texto(msg.chatId),
      nome: texto(msg.name),
      telefone: texto(msg.phone),
      email: texto(msg.email),
      veiculoId,
      veiculoInteresse: veiculoInteresse ?? (listId ? `Anúncio OLX ${listId}` : null),
      permitirSemContato: true,
      observacao: `Chat da OLX: ${(mensagem ?? '(sem texto)').slice(0, 500)}`,
    })
    // Liga a conversa do chat ao lead e, se o cliente ficaria sem resposta (sem telefone ou WhatsApp
    // recusado pela Meta), a Clara responde por aqui. Nunca derruba o registro do lead.
    let clara: { status: string; motivo: string } | null = null
    const chatId = texto(msg.chatId)
    const leadId = 'leadId' in res ? res.leadId : null
    if (chatId && leadId) {
      try {
        await supabase.from('olx_chats').upsert(
          {
            chat_id: chatId,
            lead_id: leadId,
            list_id: listId,
            ultima_mensagem_id: texto(msg.messageId),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'chat_id' },
        )
        // A mensagem do comprador aparece no Conversador como NOTA INTERNA (não como 'client'): assim o
        // painel não tenta responder por WhatsApp algo que veio do chat da OLX. Resposta: pelo app da OLX.
        const propaganda = pareceProapaganda(mensagem)
        if (propaganda) {
          // Liga o aviso laranja no Conversador. Não muda status: a equipe confirma e marca perdido.
          await supabase.from('leads').update({ possivel_propaganda: true }).eq('id', leadId)
        }
        await supabase.from('conversation_history').insert({
          lead_id: leadId,
          sender: 'internal_note',
          message_text: propaganda
            ? `POSSÍVEL PROPAGANDA de fornecedor no chat da OLX (a Adriana não responde): ${(mensagem ?? '(sem texto)').slice(0, 1000)}`
            : `Mensagem do cliente no chat da OLX (responda pelo chat da OLX): ${(mensagem ?? '(sem texto)').slice(0, 1000)}`,
        })
        clara = await responderPeloChatOlx(supabase, {
          chatId,
          messageId: texto(msg.messageId) ?? chatId,
          leadId,
          mensagemCliente: mensagem,
        })
      } catch (e) {
        console.error('[olx-chat-webhook] resposta da Clara:', e instanceof Error ? e.message : e)
      }
    }
    return json(
      { ok: res.status !== 'erro', resultado: res.status, clara },
      res.status === 'erro' ? 500 : 200,
    )
  } catch (err: any) {
    console.error('[olx-chat-webhook] erro:', err?.message)
    return json({ error: 'erro interno' }, 500)
  }
})
