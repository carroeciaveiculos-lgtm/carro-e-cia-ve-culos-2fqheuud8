// Regra incondicional da Dryka (22/12/2026): quando o cliente fala em fechar, forma de pagar ou
// desconto, a IA NUNCA sugere nem responde nada de negociação. Ela chama um consultor humano e
// pede ao cliente que aguarde.
//
// A regra fica no CÓDIGO, não só no prompt: no caso que motivou o pedido, a IA puxou o assunto e
// prometeu desconto mesmo já tendo chamado a equipe. São duas travas:
//   1. clienteFalaEmNegociacao: mensagem do cliente sobre o assunto não vai para a IA; sai um
//      texto fixo e a equipe é avisada.
//   2. removerNegociacao: frase da IA sobre o assunto é cortada antes de ir ao cliente.
// Funções puras: dá para testar fora do Deno.
//
// 25/12/2026 (Dryka): carro na troca e laudo cautelar saíram desta regra. Na troca a IA continua o
// atendimento, colhe os dados do carro e chama para a avaliação na loja; ao laudo ela responde que
// sim. Valor do carro da troca, desconto, forma de pagar e fechamento seguem só com o consultor.

import { situacaoDaLoja } from './horario.ts'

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
  // "tenho um Ka 2015 para dar de entrada" é troca; "20 mil de entrada" é pagamento
  /\b(meu|minha|carro|veiculo|moto|caminhonete|usado|seminovo|ford|fiat|chevrolet|gm|vw|volkswagen|renault|toyota|honda|hyundai|jeep|nissan|peugeot|citroen|mitsubishi|kia|ka|gol|onix|palio|uno|celta|corsa|fox|hb20|civic|corolla|strada|saveiro)( (?!mil\b|r\$|reais\b|dinheiro\b|sem\b|com\b|qual\b|quanto\b|valor\b|preco\b)[\w.,/-]+){0,6} (de|como|na) entrada\b/g,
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
  // Troca é permitida; quanto vale o carro do cliente e a diferença a pagar, não.
  /\b(seu|sua|troca)\b.{0,40}\b(vale|valem|entra por|avaliad[oa] (em|por))\b.{0,20}(r\$|\d[\d.]* ?mil\b|\d{1,3}\.\d{3})/,
  /\b(pagamos|oferecemos)\b.{0,20}(r\$|\d[\d.]* ?mil\b|\d{1,3}\.\d{3})/,
  /\b(diferenca|troco)\b.{0,25}(r\$|\d[\d.]* ?mil\b|\d{1,3}\.\d{3})/,
  /\b(melhor|menor) (preco|valor)\b/,
  /\b(fechar|fechamos) (o |a |um )?(negocio|compra|venda)\b/,
]

// Todo carro da loja tem laudo cautelar (Dryka, 25/12/2026). O resultado a IA não conhece: no caso de
// 22/12 ela disse "100% aprovado" com base no texto de propaganda do anúncio.
const LAUDO_APROVADO = /\blaudo\b.{0,60}\baprovad|\baprovad.{0,60}\blaudo\b/
const RESPOSTA_LAUDO =
  'Temos laudo cautelar, sim! O consultor mostra o resultado para você na loja.'

function corrigirLaudo(texto: string): { texto: string; corrigiu: boolean } {
  if (!LAUDO_APROVADO.test(normalizar(texto))) return { texto, corrigiu: false }
  let trocou = false
  const novo = texto
    .split('\n')
    .map((linha) =>
      linha
        .split(/(?<=[.!?…])\s+/)
        .map((frase) => {
          if (!LAUDO_APROVADO.test(normalizar(frase))) return frase
          if (trocou) return ''
          trocou = true
          return RESPOSTA_LAUDO
        })
        .filter(Boolean)
        .join(' '),
    )
    .join('\n')
  // Assunto dividido entre duas frases: fica só a resposta certa.
  return LAUDO_APROVADO.test(normalizar(novo.replace(RESPOSTA_LAUDO, '')))
    ? { texto: RESPOSTA_LAUDO, corrigiu: true }
    : { texto: trocou ? novo : RESPOSTA_LAUDO, corrigiu: true }
}

const CARRO_NA_TROCA =
  /\b(na|em|como|de|minha|aceita\w*|faz\w*|pega\w*|para|pra|uma) troca\b|\btroc(ar|o) (o |a )?(meu|minha)\b|\bpega\w* (o |a )?(meu|minha)\b/

export function clienteFalaEmTroca(falas: string[]): boolean {
  return falas.some((f) => {
    if (ehRecadoDoSistema(f)) return false
    let t = normalizar(f)
    const semOleo = FORA_DO_ASSUNTO.slice(1)
    if (FORA_DO_ASSUNTO[0].test(t)) {
      FORA_DO_ASSUNTO[0].lastIndex = 0
      return true
    }
    for (const r of semOleo) t = t.replace(r, ' ')
    return CARRO_NA_TROCA.test(t)
  })
}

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
  const { texto: original, corrigiu } = corrigirLaudo(String(texto ?? ''))
  if (!textoTemNegociacao(original)) return { texto: original, cortou: corrigiu, vazio: false }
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

// Telefones da loja que já estão no rodapé do site: só ligação, nunca wa.me.
const TELEFONES_EQUIPE = '(34) 3315-9400 ou (34) 99289-3615'

/**
 * Texto fixo ao cliente. Não promete preço, desconto nem condição. Dryka, 25/12/2026: avisar que
 * desconto e negociação final são só com o consultor, passar o telefone da equipe ou aguardar o
 * retorno, e terminar perguntando se ajuda com algo mais. Se ele também falou de um carro na troca,
 * a pergunta final são os dados do carro.
 */
export function textoAguardeConsultor(opts: {
  agora: Date
  jaChamado: boolean
  falouEmTroca?: boolean
}): string {
  const loja = situacaoDaLoja(opts.agora)
  const inicio = opts.jaChamado
    ? 'Descontos e negociação final são somente com o nosso consultor, e ele já foi chamado para falar com você.'
    : 'Descontos e negociação final são somente com o nosso consultor. Já estou chamando ele para falar com você.'
  const fim = loja.aberta
    ? `Se preferir, ligue para ${TELEFONES_EQUIPE}, ou aguarde o retorno dele por aqui.`
    : `A loja está fechada neste momento e volta a atender ${loja.reabre}. A partir desse horário você pode ligar para ${TELEFONES_EQUIPE}, ou aguardar o retorno dele por aqui.`
  const pergunta =
    opts.falouEmTroca && !opts.jaChamado
      ? 'Enquanto isso, me conta do carro que você quer colocar na troca: qual é o modelo, o ano e a quilometragem?'
      : 'Posso te ajudar com algo mais? 😊'
  return `${inicio}\n\n${fim}\n\n${pergunta}`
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
REGRA INCONDICIONAL SOBRE NEGOCIAÇÃO (vence qualquer instrução anterior): você NUNCA sugere, pergunta nem responde nada sobre desconto, forma de pagamento (à vista, financiamento, parcelas, entrada), proposta, condições ou fechamento de venda. Não pergunte como o cliente pretende pagar, não ofereça "condições de pagamento" e não diga que há margem, desconto ou proposta a caminho. Se o cliente falar disso, chame solicitar_atendimento_humano e diga só que isso é com o consultor. Sempre que chamar o consultor, por qualquer motivo, diga que o cliente pode ligar para ${TELEFONES_EQUIPE} no horário da loja ou aguardar o retorno do consultor por aqui, e termine perguntando se pode ajudar com algo mais. O preço anunciado e a quilometragem do estoque você pode informar, mas só quando o cliente pedir. Depois de chamar o consultor, siga ajudando só com o que não é negociação: dados do veículo, fotos, endereço, horário, visita e os dados do carro da troca. No fim da resposta, prefira perguntar o que o cliente quer saber do carro ou se quer agendar uma visita.
CARRO NA TROCA (vence qualquer instrução anterior): NÃO é motivo para chamar o consultor; você continua o atendimento. Quando o cliente disser que tem um carro para a troca, diga que a loja aceita alguns veículos na troca, depois da avaliação. Pergunte, uma coisa por mensagem e só o que ele ainda não disse: marca e modelo, ano, quilometragem e estado de conservação. Grave com atualizar_estagio_lead (intencao "troca" e veiculo_troca_descricao, sem forma_pagamento). Depois explique que o consultor precisa avaliar o carro na loja e convide para agendar a avaliação, com DUAS opções de dia e horário, mesmo que você já tenha convidado para visita antes. Quando ele escolher, chame agendar_visita com tipo "avaliacao". Se ele for de fora, ofereça a videochamada. Nunca garanta que a loja aceita aquele carro, nunca diga nem estime quanto ele vale, nem diferença ou troco: isso só o consultor, na avaliação. Ao falar disso, diga "na troca", nunca "de entrada".
LAUDO CAUTELAR (vence qualquer instrução anterior): se o cliente perguntar se tem laudo cautelar, responda que sim, porque todos os carros da loja têm, e siga a conversa com uma pergunta. Não chame o consultor por essa pergunta. Não diga que o laudo está "aprovado" nem fale do resultado: o consultor mostra o laudo na loja. Só chame solicitar_atendimento_humano se ele pedir o arquivo do laudo ou outro documento, e não prometa enviar.`
