// Aviso de LGPD fixo da Clara (pedido da Adriana, 12/12/2026).
//
// Antes: a frase só existia dentro do prompt (ai_prompts_config, fluxo de financiamento) e a IA
// só a dizia em ~metade dos pedidos de CPF. Agora o sistema acrescenta a frase, uma vez por lead,
// na primeira resposta em que a Clara pede um dado/documento sensível ou agradece um arquivo.
// Funções puras: sem banco e sem rede, para poder testar com bun.

export const FRASE_LGPD =
  'Fique tranquilo(a), seus dados são tratados conforme a LGPD e usados só para analisar sua proposta.'

// Dados sensíveis que a Clara pode pedir.
const DADO_SENSIVEL =
  /\b(cpf|cnh|carteira de habilita[cç][aã]o|comprovante de renda|holerite|contracheque|crlv|documento do (ve[ií]culo|carro|autom[oó]vel)|documentos? (pessoais|do ve[ií]culo)|data de nascimento)\b/i

// Verbos de pedido: evita acrescentar o aviso quando a Clara só cita o CPF de passagem.
const PEDIDO =
  /(envi|mand|pass|inform|anex|me d[aá]|preciso d|precisamos d|qual (é|e) (o|a) seu|poderia|pode me|consegue)/i

export function claraPedeDadoSensivel(textoClara: string): boolean {
  const t = (textoClara || '').trim()
  if (!t) return false
  return DADO_SENSIVEL.test(t) && PEDIDO.test(t)
}

// Marcador que o receive-leads escreve para a Clara quando o cliente manda um documento.
export function clienteEnviouDocumento(mensagemDoCliente: string): boolean {
  return /^\[o cliente enviou o documento .*ficou salvo para a equipe/i.test(
    (mensagemDoCliente || '').trim(),
  )
}

export function jaMencionaLgpd(texto: string): boolean {
  return /lgpd/i.test(texto || '')
}

export function jaAvisadoNoHistorico(
  historico: { sender?: string; message_text?: string }[],
): boolean {
  return (historico || []).some(
    (h) => (h.sender === 'bot' || h.sender === 'human') && jaMencionaLgpd(h.message_text || ''),
  )
}

// Devolve o texto final a enviar ao cliente (com o aviso, se for o caso).
export function aplicarAvisoLgpd(opts: {
  textoClara: string
  mensagemDoCliente: string
  historico: { sender?: string; message_text?: string }[]
  // true se uma consulta ao banco já achou o aviso em QUALQUER ponto da conversa (o histórico
  // passado à IA só tem as últimas 30 mensagens).
  jaAvisadoNoBanco?: boolean
}): { texto: string; acrescentou: boolean } {
  const { textoClara, mensagemDoCliente, historico, jaAvisadoNoBanco } = opts
  const texto = (textoClara || '').trim()
  if (!texto) return { texto: textoClara, acrescentou: false }
  if (jaMencionaLgpd(texto)) return { texto: textoClara, acrescentou: false }
  if (jaAvisadoNoBanco || jaAvisadoNoHistorico(historico)) {
    return { texto: textoClara, acrescentou: false }
  }
  if (!claraPedeDadoSensivel(texto) && !clienteEnviouDocumento(mensagemDoCliente)) {
    return { texto: textoClara, acrescentou: false }
  }
  return { texto: `${texto}\n\n${FRASE_LGPD}`, acrescentou: true }
}
