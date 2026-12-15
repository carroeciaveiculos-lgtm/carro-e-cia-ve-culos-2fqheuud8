// 15/12/2026 (regra da Dryka): quando a Clara passa o atendimento para a equipe, ela NÃO se
// desliga. Continua respondendo e pede ao cliente que aguarde o retorno da equipe no horário
// comercial da loja. Quem pausa a Clara é a própria equipe, ao responder por texto pelo painel
// (send-whatsapp grava a pausa e o clara-retomada-cron religa depois de 2 h sem resposta).
//
// Fica aqui (e não em _shared/gemini-client.ts) para o deploy afetar só o ai-sdr — mudar
// _shared faz o workflow publicar todas as functions de uma vez.

// Marcadores em conversation_history (sender = 'internal_note'), mesmo padrão de midia_enviada.
export const MARCADOR_ATENDIMENTO_HUMANO = 'atendimento_humano_solicitado'
export const MARCADOR_ENCAMINHADO_PREFIXO = 'encaminhado_parceiro:'

// Instrução devolvida à Clara junto com o resultado da ferramenta.
export const INSTRUCAO_APOS_PASSAR_EQUIPE =
  'A equipe foi avisada. Você CONTINUA no atendimento — não se despeça nem encerre a conversa. ' +
  'Diga ao cliente, com suas palavras, que a equipe já foi avisada e vai retornar dentro do horário ' +
  'comercial da loja (o mesmo da REGRA DE AGENDAMENTO); se agora estiver fora desse horário, diga que ' +
  'o retorno será no próximo horário de atendimento. Não prometa hora exata. Peça que ele aguarde e ' +
  'continue tirando as dúvidas dele normalmente enquanto isso.'

export const INSTRUCAO_JA_PASSADO =
  'A equipe JÁ foi avisada sobre este cliente e ainda não respondeu — não chame solicitar_atendimento_humano de novo. ' +
  'Continue o atendimento normalmente e, se o cliente perguntar pelo retorno, reforce que a equipe vai falar com ele ' +
  'dentro do horário comercial da loja.'

// Descrições que substituem as de _shared/gemini-client.ts só para a Clara (ai-sdr).
const DESCRICAO_SOLICITAR_HUMANO =
  'Avisar a equipe de vendas para assumir o cliente quando o lead estiver qualificado ou pedir explicitamente para falar com uma pessoa. ' +
  'Você NÃO sai da conversa: depois de chamar, continue atendendo e peça ao cliente que aguarde o retorno da equipe no horário comercial da loja.'

const DESCRICAO_TIPO_ESPECIAL =
  'Use quando o cliente pedir seguro, consórcio, financiamento ou consignação durante uma conversa que já está rolando (lead já existente) — ' +
  'funciona igual a criar um lead novo desses tipos: dispara aviso automático pro responsável e manda o contato dele ao cliente. ' +
  'Você NÃO sai da conversa: avise que o responsável retorna no horário comercial da loja e siga ajudando no que for da loja ' +
  '(veículos, visita, dúvidas gerais); sobre o assunto em si não negocie condições, diga que o responsável vai tratar. ' +
  'Só use quando o cliente já demonstrou interesse real em ser atendido sobre esse assunto, não por curiosidade genérica ' +
  '(ex: "vocês fazem financiamento?" sozinho não conta).'

// deno-lint-ignore no-explicit-any
export function ajustarFerramentasHandoff(ferramentas: any[]): any[] {
  return ferramentas.map((f) => {
    if (f?.name === 'solicitar_atendimento_humano') {
      return { ...f, description: DESCRICAO_SOLICITAR_HUMANO }
    }
    if (f?.name === 'atualizar_estagio_lead' && f.parameters?.properties?.tipo_interesse_especial) {
      return {
        ...f,
        parameters: {
          ...f.parameters,
          properties: {
            ...f.parameters.properties,
            tipo_interesse_especial: {
              ...f.parameters.properties.tipo_interesse_especial,
              description: DESCRICAO_TIPO_ESPECIAL,
            },
          },
        },
      }
    }
    return f
  })
}
