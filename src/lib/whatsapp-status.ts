// Status de entrega das mensagens enviadas pelo WhatsApp (Conversador).
// Vem do webhook da Meta (receive-leads) e é gravado em conversation_history.status_envio.

export type StatusEnvio = 'enviado' | 'entregue' | 'lido' | 'falhou'

export const ROTULO_STATUS: Record<StatusEnvio, string> = {
  enviado: 'Enviado (aceito pelo WhatsApp, ainda sem confirmação de entrega)',
  entregue: 'Entregue no celular do cliente',
  lido: 'Lido pelo cliente',
  falhou: 'Não entregue',
}

// Códigos de erro da Meta -> frase que a equipe entende (em português, sem jargão).
// Fonte: tabela oficial de erros do WhatsApp da Meta (conferida em 11/11/2026):
// https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
// Só 131042 (pagamento) e 131047 (janela de 24 h) apareceram nos logs da loja até hoje; os
// demais seguem a documentação. O 131048 é listado pela Meta, mas há relato de que ela passou
// a usar o 131049 no lugar — por isso as duas frases existem.
const ERROS_META: Record<string, string> = {
  '131042':
    'Problema de pagamento na conta do WhatsApp Business. Confira a forma de pagamento na Meta.',
  '131047':
    'Passaram-se mais de 24 h desde a última mensagem do cliente. Só é possível enviar um modelo (template) aprovado.',
  '131026':
    'A mensagem não pôde ser entregue. O número pode não ter WhatsApp, ou o cliente pode estar com o app desatualizado ou sem aceitar os termos do WhatsApp. Tentar de novo costuma dar o mesmo erro: confirme o número ou use o chat do portal ou uma ligação.',
  '131049':
    'A Meta não entregou este modelo de divulgação para proteger o cliente. Aguarde pelo menos 24 h antes de reenviar.',
  '131048':
    'O número da loja tem restrição de envio, geralmente por muitas mensagens bloqueadas ou marcadas como spam. Confira a qualidade do número na Meta.',
  '130429': 'Muitos envios ao mesmo tempo. Tente novamente em alguns minutos.',
  // 10/12/2026: apareceu num lead real (3 tentativas). A Meta escolhe quem não recebe
  // mensagem de marketing; insistir não resolve.
  '130472':
    'A Meta não entrega mensagens de divulgação a este número (experimento dela). Tentar de novo não adianta: fale por outro canal, como ligação ou o chat do portal.',
}

/** Frase para mostrar no balão quando a mensagem falhou. */
export function explicarFalhaWhatsApp(codigo?: string | null, textoOriginal?: string | null) {
  if (codigo && ERROS_META[codigo]) return ERROS_META[codigo]
  if (codigo) return `Falha no envio (código ${codigo} da Meta).`
  return textoOriginal ? `Falha no envio: ${textoOriginal}` : 'Falha no envio.'
}

// 11/12/2026 (investigação das falhas de 10 e 11/12): 10 de 11 falhas vieram de atendentes tentando
// de novo, pelo painel, números que a Meta já tinha recusado e que nunca receberam nada.
// Estes dois erros dizem que o NÚMERO não recebe; insistir não resolve e piora a qualidade do número.
const ERROS_NUMERO_SEM_ENTREGA = new Set(['131026', '130472'])

export interface AvisoSemEntrega {
  falhas: number
  codigo: string
  titulo: string
  detalhe: string
}

/**
 * Olha o histórico (em ordem cronológica) e diz se o número está "queimado": vale o ÚLTIMO sinal.
 * Uma resposta do cliente ou uma entrega/leitura prova que o número recebe (zera a contagem);
 * 131026 ou 130472 somam uma falha. Outros erros (pagamento, janela de 24 h...) são ignorados.
 */
export function numeroSemEntrega(linhas: Array<Record<string, any>>): AvisoSemEntrega | null {
  let falhas = 0
  let codigo = ''
  for (const m of linhas) {
    if (m.sender === 'client' || m.status_envio === 'entregue' || m.status_envio === 'lido') {
      falhas = 0
      codigo = ''
    } else if (m.status_envio === 'falhou' && ERROS_NUMERO_SEM_ENTREGA.has(m.erro_codigo)) {
      falhas += 1
      codigo = m.erro_codigo
    }
  }
  if (falhas === 0) return null
  const vezes = falhas === 1 ? '1 vez' : `${falhas} vezes`
  return codigo === '130472'
    ? {
        falhas,
        codigo,
        titulo: `A Meta não entregou a este número (${vezes})`,
        detalhe:
          'Ela não envia mensagens de divulgação a este número (experimento dela). Tentar de novo não adianta: fale por ligação ou pelo chat do portal.',
      }
    : {
        falhas,
        codigo,
        titulo: `Este número falhou ${vezes} e nunca confirmou recebimento`,
        detalhe:
          'Pode não ter WhatsApp, ou o app do cliente está desatualizado. Prefira ligação ou o chat do portal; insistir piora a qualidade do número da loja.',
      }
}

/** Assinatura usada para só redesenhar o chat quando algo mudou de verdade. */
export function assinaturaConversa(linhas: Array<Record<string, any>>) {
  // 17/12/2026: inclui edição, exclusão e correção, senão a tela não redesenha após editar.
  return linhas
    .map(
      (m) =>
        `${m.id}:${m.status_envio ?? ''}:${m.reacao ?? ''}:${m.editada_em ?? ''}:${m.excluida_em ?? ''}:${m.corrigida_em ?? ''}`,
    )
    .join('|')
}
