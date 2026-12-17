// Resposta da Clara pelo chat da OLX (17/12/2026). Ver docs/clara-chat-portais.md.
//
// QUANDO: a conversa veio do chat da OLX e (a) o lead não tem telefone, ou (b) a abertura da Clara
// pelo WhatsApp foi recusada pela Meta com 131049 ou 130472. Nos dois casos o cliente ficaria sem
// resposta; a regra da Adriana (13/12/2026) é que nenhum lead fique sem a Clara.
//
// O QUE: UMA mensagem fixa por conversa (não é texto livre da IA). Sem link, sem telefone, sem
// convite para sair da OLX: os termos do chat da OLX (29/10/2024) proíbem levar o usuário a outra
// plataforma. Ao cliente a IA se apresenta como "Adriana" (regra da Adriana, 15/12/2026) e usa a
// abertura padrão dela (16/12/2026).
//
// ENVIO: POST https://apps.olx.com.br/autoservice/v1/chat/send, campos textMessage, messageId e
// chatId (https://developers.olx.com.br/chat/send_message.html, lida em 17/12/2026). A página não
// diz o que é o `messageId`: usamos o id da mensagem do comprador que estamos respondendo. NÃO
// TESTADO com a OLX; o primeiro envio real dirá (o código HTTP fica gravado em olx_chats).
//
// LIGA/DESLIGA: segredo OLX_CHAT_RESPOSTA_CLARA = 'ativa' ou olx_credenciais.resposta_clara_ativa = true
// envia de verdade. Qualquer outro valor
// (ou ausente) = ENSAIO: grava a nota interna com o texto que seria enviado e não chama a OLX.

export const ERROS_WHATSAPP_BLOQUEIO = ['131049', '130472']

export function textoRespostaClara(nome: string | null, veiculo: string | null): string {
  const primeiroNome = (nome ?? '').trim().split(/\s+/)[0]
  const saudacao = primeiroNome && !/^lead\b/i.test(nome ?? '') ? `Olá, ${primeiroNome}!` : 'Olá!'
  const veiculoTxt =
    veiculo && !/^Anúncio OLX/i.test(veiculo)
      ? `Vi seu interesse no ${veiculo}, anunciado na OLX.`
      : 'Vi seu interesse no nosso anúncio na OLX.'
  return (
    `${saudacao} Aqui é a Adriana, da Carro e Cia. ${veiculoTxt} ` +
    `Será um prazer conversar com você! Me conta: o que você gostaria de saber sobre esse veículo?`
  )
}

export function temLink(texto: string | null | undefined): boolean {
  return /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|link|ly)(\.br)?\b)/i.test(
    texto ?? '',
  )
}

// Sinais de propaganda de fornecedor (não de comprador). Caso real em 17/12/2026: "Imagine escalar seu
// estoque de veículos no OLX sem precisar aumentar sua equipe...". Regra: tem link, ou 2+ sinais.
const SINAIS_PROPAGANDA = [
  /\bescalar\b/i,
  /sem precisar/i,
  /sua equipe/i,
  /automa[çc][ãa]o|automatiz/i,
  /\bplataforma\b/i,
  /\bCRM\b/,
  /demonstra[çc][ãa]o/i,
  /nossa (solu[çc][ãa]o|ferramenta|empresa)/i,
  /aumentar (suas|as) vendas/i,
  /mais leads|gerar leads/i,
  /\bparceria\b/i,
]

export function pareceProapaganda(texto: string | null | undefined): boolean {
  if (temLink(texto)) return true
  const t = texto ?? ''
  return SINAIS_PROPAGANDA.filter((r) => r.test(t)).length >= 2
}

type Decisao = { responder: boolean; motivo: string }

// Regra pura (testável sem banco).
export function decidirRespostaChat(entrada: {
  jaRespondeu: boolean
  aiEnabled: boolean | null
  temTelefone: boolean
  ultimoErroWhatsapp: string | null
  clienteRespondeuWhatsapp: boolean
  humanoAtendeu: boolean
  mensagemCliente?: string | null
}): Decisao {
  // Propaganda de fornecedor (link ou texto de venda de serviço): a Adriana não responde.
  if (pareceProapaganda(entrada.mensagemCliente))
    return { responder: false, motivo: 'possivel_propaganda' }
  if (entrada.jaRespondeu) return { responder: false, motivo: 'ja_respondeu_neste_chat' }
  if (entrada.aiEnabled === false) return { responder: false, motivo: 'ia_desligada' }
  if (entrada.humanoAtendeu) return { responder: false, motivo: 'humano_ja_atendeu' }
  if (entrada.clienteRespondeuWhatsapp) return { responder: false, motivo: 'conversa_no_whatsapp' }
  if (!entrada.temTelefone) return { responder: true, motivo: 'sem_telefone' }
  if (entrada.ultimoErroWhatsapp && ERROS_WHATSAPP_BLOQUEIO.includes(entrada.ultimoErroWhatsapp)) {
    return { responder: true, motivo: `whatsapp_recusado_${entrada.ultimoErroWhatsapp}` }
  }
  return { responder: false, motivo: 'whatsapp_ok_ou_pendente' }
}

export async function responderPeloChatOlx(
  supabase: any,
  p: { chatId: string; messageId: string; leadId: string; mensagemCliente?: string | null },
): Promise<{ status: string; motivo: string }> {
  const { data: chat } = await supabase
    .from('olx_chats')
    .select('clara_respondeu_em')
    .eq('chat_id', p.chatId)
    .maybeSingle()
  const { data: lead } = await supabase
    .from('leads')
    .select('id, nome, telefone, ai_enabled, veiculo_interesse, possivel_propaganda')
    .eq('id', p.leadId)
    .maybeSingle()
  if (!lead) return { status: 'ignorado', motivo: 'lead_nao_encontrado' }
  // Marcado como propaganda (por uma mensagem anterior ou pela equipe): nunca responde.
  if (lead.possivel_propaganda) return { status: 'ignorado', motivo: 'possivel_propaganda' }

  const { data: hist } = await supabase
    .from('conversation_history')
    .select('sender, erro_codigo, created_at')
    .eq('lead_id', p.leadId)
    .neq('sender', 'internal_note')
    .order('created_at', { ascending: false })
    .limit(30)
  const linhas = (hist ?? []) as { sender: string; erro_codigo: string | null }[]
  const ultimoBot = linhas.find((h) => h.sender === 'bot')

  const d = decidirRespostaChat({
    jaRespondeu: !!chat?.clara_respondeu_em,
    aiEnabled: lead.ai_enabled ?? null,
    temTelefone: !!(lead.telefone ?? '').trim(),
    ultimoErroWhatsapp: ultimoBot?.erro_codigo ?? null,
    clienteRespondeuWhatsapp: linhas.some((h) => h.sender === 'client'),
    humanoAtendeu: linhas.some((h) => h.sender === 'human'),
    mensagemCliente: p.mensagemCliente ?? null,
  })
  if (!d.responder) return { status: 'ignorado', motivo: d.motivo }

  const texto = textoRespostaClara(lead.nome, lead.veiculo_interesse)
  // Liga/desliga: segredo OLX_CHAT_RESPOSTA_CLARA=ativa OU a coluna olx_credenciais.resposta_clara_ativa
  // (17/12/2026: a janela de gravar segredo não funcionou no aparelho da Adriana; a coluna é ligada por SQL).
  const { data: chave } = await supabase
    .from('olx_credenciais')
    .select('resposta_clara_ativa')
    .eq('id', 1)
    .maybeSingle()
  const ativa =
    Deno.env.get('OLX_CHAT_RESPOSTA_CLARA') === 'ativa' || chave?.resposta_clara_ativa === true

  // Marca ANTES de enviar: duas mensagens do comprador chegando juntas não geram duas respostas.
  const { data: trava } = await supabase
    .from('olx_chats')
    .update({ clara_respondeu_em: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('chat_id', p.chatId)
    .is('clara_respondeu_em', null)
    .select('chat_id')
  if (!trava || trava.length === 0) return { status: 'ignorado', motivo: 'ja_respondeu_neste_chat' }

  let status: 'enviada' | 'ensaio' | 'falhou' = 'ensaio'
  let http: number | null = null
  if (ativa) {
    const { data: cred } = await supabase
      .from('olx_credenciais')
      .select('access_token')
      .eq('id', 1)
      .maybeSingle()
    if (!cred?.access_token) {
      status = 'falhou'
    } else {
      try {
        const res = await fetch('https://apps.olx.com.br/autoservice/v1/chat/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cred.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ textMessage: texto, messageId: p.messageId, chatId: p.chatId }),
          signal: AbortSignal.timeout(15_000),
        })
        http = res.status
        status = res.ok ? 'enviada' : 'falhou'
      } catch {
        status = 'falhou'
      }
    }
  }

  await supabase
    .from('olx_chats')
    .update({
      clara_resposta_status: status,
      clara_resposta_http: http,
      // Falhou: libera para a próxima mensagem do comprador tentar de novo.
      clara_respondeu_em: status === 'falhou' ? null : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('chat_id', p.chatId)

  // Nota interna no Conversador (não é mensagem de WhatsApp): a equipe vê o que a Clara fez.
  const motivoTxt =
    d.motivo === 'sem_telefone'
      ? 'o lead não tem telefone'
      : `o WhatsApp recusou a abertura (erro ${d.motivo.replace('whatsapp_recusado_', '')})`
  const cabecalho =
    status === 'enviada'
      ? `Clara respondeu pelo chat da OLX porque ${motivoTxt}. Continue a conversa pelo chat da OLX.`
      : status === 'ensaio'
        ? `ENSAIO (nada foi enviado): a Clara responderia pelo chat da OLX porque ${motivoTxt}.`
        : `A Clara tentou responder pelo chat da OLX e falhou${http ? ` (HTTP ${http})` : ''}. Responda o cliente pelo chat da OLX.`
  await supabase.from('conversation_history').insert({
    lead_id: p.leadId,
    sender: 'internal_note',
    message_text: `${cabecalho}\n\nTexto: ${texto}`,
  })
  await supabase.from('logs_integracao').insert({
    portal: 'olx_chat',
    status: status === 'falhou' ? 'error' : 'success',
    payload_erro: { acao: 'resposta_clara', resultado: status, http, motivo: d.motivo },
  })
  return { status, motivo: d.motivo }
}
