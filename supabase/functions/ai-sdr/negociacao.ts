// Regra incondicional da Dryka (22/12/2026): quando o cliente fala em fechar, forma de pagar ou
// desconto, a IA NUNCA sugere nem responde nada de negociação. Ela chama um consultor humano e
// pede ao cliente que aguarde.
//
// A regra fica no CÓDIGO, não só no prompt: no caso que motivou o pedido, a IA puxou o assunto e
// prometeu desconto mesmo já tendo chamado a equipe. São duas travas:
//   1. clienteFalaEmNegociacao: mensagem do cliente sobre o assunto não vai para a IA; sai um
//      texto fixo e a equipe é avisada.
//   2. removerNegociacao: frase da IA sobre o assunto é cortada antes de ir ao cliente.
// Funções puras, sem imports: dá para testar fora do Deno.

// Marcador em conversation_history (sender = 'internal_note').
export const MARCADOR_NEGOCIACAO = 'negociacao_consultor_chamado'

function normalizar(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// "troca de óleo", "entrada USB", "chave reserva" e "boas condições" falam do carro, não do pagamento.
const FORA_DO_ASSUNTO: RegExp[] = [
  /\btrocas? (de |do |da |dos |das )(?!(carro|veiculo|automovel|moto)s?\b)\w+/g,
  /\bentradas? (usb|auxiliar|aux|hdmi|de ar)\b/g,
  /\breserv\w+ (um |o |esse |este )?(horario|dia|visita)\b/g,
  // item do carro, não reservar o carro (23/12/2026: "Chave reserva?" chamou o consultor à toa)
  /\b(chaves?|pneus?|rodas?|estepes?|copias?|tanques?|luz|combustivel|gasolina) ((de|da|do|na|no) )?reservas?\b/g,
  /\breservas? (da|de|das) (chaves?|combustivel|gasolina)\b/g,
]

const ASSUNTO_CLIENTE: RegExp[] = [
  // desconto e preço
  /\bdescont/,
  /\babatimento/,
  /\bnegoci(a|ar|as|am|amos|acao|acoes|avel|ado|ando)\b/,
  /\b(contra)?propostas?\b/,
  /\b(melhor|menor|ultimo) (preco|valor)\b|\b(preco|valor) (minimo|final)\b/,
  /\b(baixa|baixar|abaixa|abaixar|melhora|melhorar|diminui|diminuir) (um pouco |mais |ai )*(o |no |esse |nesse |este )?(preco|valor)\b/,
  /\b(faz|fazem|faria|fariam|fazer|deixa|deixam|deixaria|vende|vendem|leva|levo) (ele |ela |o carro )?por (r\$|\d|quanto|menos)/,
  /\baceita\w* (r\$ ?)?\d/,
  // forma de pagar
  /\b(a|as) vista\b|\bavista\b/,
  /\bfinanci(?!ad)/,
  /\bparcel/,
  /\bprestac(ao|oes)\b(?! de servico)/,
  /\bpagamentos?\b/,
  /\b(como|posso|quero|consigo|vou|da pra|da para|pretendo|prefiro) (eu )?(posso )?pagar\b(?! (umas|as|minhas?|meus?) (penden|divida|conta))/,
  /\bpag(ar|o|aria|ando) (a|em|no|com|por|tudo|parte|metade|o restante)\b/,
  /\b(sem|de|com|minha|uma|a|na|pra|para|dar|dando|tenho|valor da) entrada\b|^entrada\b/,
  /\bcondic(ao|oes) (de|do|para|pra|especia\w*|comercia\w*) ?(pag|compra|financ|parcel|venda)?/,
  /\b(ver|saber|quais|qual|passa|passar|manda|mandar|me fala)( \w+){0,3} condic(ao|oes)\b/,
  /^(as )?condic(ao|oes)\W*$/,
  /\bpix\b|\bboletos?\b|\bcheques?\b|\bjuros\b|\bcarnes?\b|\ba prazo\b|\bcartao\b|\bcartoes\b/,
  /\bsimul(a|ar|acao|acoes|e|em)\b/,
  /\bcredito\b|\bcarta contemplada\b/,
  /\bpor mes\b|\bmensa(l|is)\b/,
  // carro na troca é parte do pagamento
  /\btrocas?\b/,
  /\btroc(ar|a|am|o|aria|ariam) (em|por|no|na|num|numa|com|o meu|a minha|meu|minha|meus|de carro|de veiculo|ele|ela)\b/,
  /\bpega\w* (o |a )?(meu|minha)\b/,
  // fechar
  /\bfech(ar|amos|o|ado) (o |a |um |esse )?(negocio|compra|contrato|venda)\b/,
  /\b(quero|vou|vamos|bora|posso|podemos|pode|gostaria de|consigo|da pra|da para|como faco para|como faco pra|pra|para) (querer )?fechar\b(?! (a loja|a porta))/,
  /\bfecho (com|em|por|hoje|agora|ne)/,
  /\b(quero|vou|posso) (levar|ficar com|comprar) (ele|ela|esse|essa|este|esta|o carro)\b|\bfico com (ele|ela|o carro)\b/,
  /\breserv(a|am|ar|o|e|em)\b|\b(dar|dou|deixar|mandar) (um |o )?sinal\b/,
  /\bsegura\w* (ele|ela|o carro|esse|essa|pra mim|para mim)\b/,
]

/** Recado do sistema (arquivo, foto, retomada), que não é fala do cliente. */
function ehRecadoDoSistema(texto: string): boolean {
  return /^\[(o cliente enviou|nota do sistema|imagem\]|video\]|documento)/i.test(texto.trim())
}

export function clienteFalaEmNegociacao(mensagem: unknown): boolean {
  const original = String(mensagem ?? '')
  if (!original.trim() || ehRecadoDoSistema(original)) return false
  let t = normalizar(original)
  // "estado do carro", não condição de pagamento.
  t = t.replace(/\b(boas?|otimas?|perfeitas?|pessimas?|mas|minhas) condic(ao|oes)\b/g, ' ')
  t = t.replace(/\bcondic(ao|oes) (do|da|de) (carro|veiculo|motor|pneus?|uso|conservacao)\b/g, ' ')
  for (const r of FORA_DO_ASSUNTO) t = t.replace(r, ' ')
  return ASSUNTO_CLIENTE.some((r) => r.test(t))
}

// O que a IA não pode dizer. "Negociação" sozinha fica de fora: o texto da consignação diz
// "cuidamos do anúncio, do atendimento e da negociação".
const ASSUNTO_IA: RegExp[] = [
  /\bdescont/,
  /\babatimento/,
  /\bnegociar\b|\bmargem\b/,
  /\bpropostas?\b/,
  /\b(a|as) vista\b|\bavista\b/,
  /\bfinanci/,
  /\bparcel/,
  /\bpagamentos?\b|\bpretende pagar\b/,
  /\b(sem|de|com|sua|dar|valor da|quanto\W.{0,20}) entrada\b/,
  /\bcondic(ao|oes) (especia|comercia|de compra|para fechar|pra fechar)/,
  /\bjuros\b|\btaxa de\b|\bsimulacao\b|\bsimular\b/,
  /\b(na|em|como|de|faz\w*|aceita\w*) troca\b/,
  /\b(melhor|menor) (preco|valor)\b/,
  /\b(fechar|fechamos) (o |a |um )?(negocio|compra|venda)\b/,
  // Laudo: no caso de 22/12 a IA disse "100% aprovado" com base no texto de propaganda do anúncio.
  /\blaudo\b.{0,60}\baprovad|\baprovad.{0,60}\blaudo\b/,
]

export function textoTemNegociacao(texto: unknown): boolean {
  let t = normalizar(texto)
  for (const r of FORA_DO_ASSUNTO) t = t.replace(r, ' ')
  return ASSUNTO_IA.some((r) => r.test(t))
}

/**
 * Corta da resposta da IA as frases sobre negociação. `vazio` = não sobrou nada que valha enviar
 * (nesse caso quem chama passa o cliente ao consultor).
 */
export function removerNegociacao(texto: string): {
  texto: string
  cortou: boolean
  vazio: boolean
} {
  const original = String(texto ?? '')
  if (!textoTemNegociacao(original)) return { texto: original, cortou: false, vazio: false }
  const limpo = original
    .split('\n')
    .map((linha) =>
      linha
        // fim de frase só com espaço depois: não quebra "2.0" nem "R$ 64.897"
        .split(/(?<=[.!?…])\s+/)
        .filter((frase) => !textoTemNegociacao(frase))
        .join(' '),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  // Assunto dividido entre duas frases: na dúvida, não envia.
  if (textoTemNegociacao(limpo)) return { texto: '', cortou: true, vazio: true }
  // Só emoji, saudação curta ou "Perfeito, Fulano!" não é resposta.
  const letras = limpo.replace(/[^\p{L}\p{N}]/gu, '')
  const vazio = letras.length < 25
  // O corte costuma levar embora a pergunta final: põe uma neutra para a conversa seguir.
  const final =
    vazio || limpo.includes('?') ? limpo : `${limpo}\n\nO que mais você gostaria de saber?`
  return { texto: final, cortou: true, vazio }
}

/** Situação da loja agora, no fuso de Uberaba. Seg a sex 8h às 18h, sáb 8h às 12h. */
export function situacaoDaLoja(agora: Date): { aberta: boolean; reabre: string } {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(agora)
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? ''
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parte('weekday'))
  const hora = Number(parte('hour'))
  const fecha = (d: number) => (d === 0 ? 0 : d === 6 ? 12 : 18)
  if (hora >= 8 && hora < fecha(dia)) return { aberta: true, reabre: '' }
  if (dia !== 0 && hora < 8) return { aberta: false, reabre: 'hoje às 8h' }
  if (dia === 0 || dia === 5) return { aberta: false, reabre: 'amanhã às 8h' }
  if (dia === 6) return { aberta: false, reabre: 'na segunda-feira às 8h' }
  return { aberta: false, reabre: 'amanhã às 8h' }
}

/** Texto fixo ao cliente. Não cita preço, prazo, desconto nem forma de pagamento. */
export function textoAguardeConsultor(opts: { agora: Date; jaChamado: boolean }): string {
  const loja = situacaoDaLoja(opts.agora)
  const inicio = opts.jaChamado
    ? 'Nosso consultor já foi chamado e é ele quem vai falar com você sobre isso, por aqui mesmo.'
    : 'Quem fala com você sobre isso é um dos nossos consultores. Estou chamando ele agora para continuar o seu atendimento por aqui mesmo.'
  const fim = loja.aberta
    ? 'Aguarde só um pouquinho, por favor. 😊'
    : `A loja está fechada neste momento e volta a atender ${loja.reabre}. Aguarde o contato dele, por favor. 😊`
  return `${inicio}\n\n${fim}`
}

/** Motivo que vai no aviso à equipe: trecho da fala do cliente, sem número de documento. */
export function motivoParaEquipe(falas: string[]): string {
  const assunto = falas.some(clienteFalaEmNegociacao)
    ? 'quer negociar'
    : 'pergunta para o consultor responder'
  const trecho = falas
    .join(' / ')
    .replace(/\s+/g, ' ')
    .replace(/\d[\d.\-/]{8,}\d/g, '[número]')
    .trim()
    .slice(0, 120)
  return `${assunto}${trecho ? `: "${trecho}"` : ''}`
}

/** Forma de pagamento dita pelo cliente, só quando é uma única e clara. */
export function formaDePagamentoDita(falas: string[]): 'a_vista' | 'financiamento' | null {
  const t = normalizar(falas.join(' '))
  if (/\btrocas?\b|\b(nao|sem)\b/.test(t)) return null
  const vista = /\ba vista\b|\bavista\b/.test(t)
  const financ = /\bfinanci(?!ad)|\bparcel/.test(t)
  if (vista === financ) return null
  return vista ? 'a_vista' : 'financiamento'
}

/** Vai no fim das instruções da IA e vence o que estiver escrito antes. */
export const REGRA_NEGOCIACAO = `
REGRA INCONDICIONAL SOBRE NEGOCIAÇÃO (vence qualquer instrução anterior): você NUNCA sugere, pergunta nem responde nada sobre desconto, forma de pagamento (à vista, financiamento, parcelas, entrada, carro na troca), proposta, condições ou fechamento de venda. Não pergunte como o cliente pretende pagar, não ofereça "condições de pagamento" e não diga que há margem, desconto ou proposta a caminho. Se o cliente falar disso, chame solicitar_atendimento_humano e peça que ele aguarde o consultor, sem dizer mais nada sobre o assunto. O preço anunciado e a quilometragem que a consulta ao estoque trouxe você continua informando. Depois de chamar o consultor, siga ajudando só com o que não é negociação: dados do veículo, fotos, endereço, horário e visita. No fim da resposta, prefira perguntar o que o cliente quer saber do carro ou se quer agendar uma visita.
LAUDO E DOCUMENTOS DO VEÍCULO: nunca diga que o laudo cautelar está aprovado nem prometa enviar laudo, proposta ou documento, mesmo que a descrição do anúncio cite laudo. Diga que o consultor confirma essa informação e chame solicitar_atendimento_humano.`
