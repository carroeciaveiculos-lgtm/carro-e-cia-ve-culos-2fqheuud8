/**
 * Preço e quilometragem só quando o cliente pedir (pedido da Dryka, 26/12/2026).
 * A regra não depende só da IA: enquanto o cliente não pede, a consulta ao estoque volta sem esses
 * dados. Se a trava errar, a IA pode consultar de novo avisando que o cliente pediu.
 */

export type PedidoPrecoKm = { preco: boolean; km: boolean }

const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

// "80 mil km rodados": o cliente está contando a km do carro dele, não perguntando a do nosso.
const KM_INFORMADA = /\d[\d.,]*\s*(mil\s*)?(kms?\b|quilometros?\b)?\s*(rodad[oa]s?\b)?/g
const PEDE_PRECO = /\b(quanto|qto|qnto|qnt|precos?|valor(es)?|vlr|custa(ndo|m)?|fipe)\b/
const PEDE_KM =
  /\b(kms?|quilometrage[mn]s?|kilometrage[mn]s?|quilometros?|rodad[oa]s?|rodou|rodagem)\b/

/** O que o cliente já pediu nesta conversa, pelas palavras dele. */
export function lerPedidoPrecoKm(falas: string[]): PedidoPrecoKm {
  const textos = falas.map(normalizar)
  return {
    preco: textos.some((t) => PEDE_PRECO.test(t)),
    km: textos.some((t) => PEDE_KM.test(t.replace(KM_INFORMADA, ' '))),
  }
}

const PRECO_NO_TEXTO = /(\b(por|de|a partir de)\s+)?(apenas\s+)?R\$\s*\d[\d.,]*\d(\s*mil\b)?/gi
// Não pega "0 km" (carro novo), "15 km/l" (consumo) nem "180 km/h".
const KM_NO_TEXTO =
  /(\bcom\s+)?(\bapenas\s+)?\b[1-9][\d.,]*\s*(mil\s*)?(kms?|quil[oô]metros)\b(?!\s*(\/|por\s))(\s*rodados)?/gi
const KM_ROTULADA = /\b(km|quilometragem)(\s+atual)?\s*:\s*\d[\d.,]*/gi

/** Tira os números do texto livre (descrição do anúncio), que também traz preço e km. */
export function tirarPrecoKmDoTexto(texto: string, pedido: PedidoPrecoKm): string {
  let t = texto
  if (!pedido.preco) t = t.replace(PRECO_NO_TEXTO, '')
  if (!pedido.km) t = t.replace(KM_NO_TEXTO, '').replace(KM_ROTULADA, '')
  return t
}

/** Resultado do estoque como a IA vai ver: sem o que o cliente ainda não pediu. */
export function ocultarNaoPedido(
  veiculos: Record<string, unknown>[],
  pedido: PedidoPrecoKm,
): { veiculos: Record<string, unknown>[]; aviso?: string } {
  if (pedido.preco && pedido.km) return { veiculos }
  const limpos = veiculos.map((v) => {
    const c = { ...v }
    if (!pedido.preco) {
      delete c.preco_venda
      delete c.valor_fipe
    }
    if (!pedido.km) delete c.quilometragem
    if (typeof c.descricao === 'string') c.descricao = tirarPrecoKmDoTexto(c.descricao, pedido)
    return c
  })
  const faltam = [
    !pedido.preco && 'preço (cliente_pediu_preco)',
    !pedido.km && 'quilometragem (cliente_pediu_km)',
  ].filter(Boolean)
  return {
    veiculos: limpos,
    aviso: `Dados guardados porque o cliente não pediu: ${faltam.join(' e ')}. Não toque nesse assunto. Se ele pediu, chame consultar_estoque de novo com o campo indicado em true. Nunca diga ao cliente que o dado falta nem chame o consultor por isso.`,
  }
}

const CAMPO_PRECO = {
  type: 'BOOLEAN',
  description:
    'true SÓ se o cliente perguntou o preço/valor de um carro da loja nesta conversa. Dizer quanto quer gastar não é perguntar o preço.',
}
const CAMPO_KM = {
  type: 'BOOLEAN',
  description:
    'true SÓ se o cliente perguntou a quilometragem de um carro da loja nesta conversa. Contar a km do carro dele não é perguntar.',
}

// Ajuste aqui, e não em _shared/gemini-client.ts, para o deploy afetar só o ai-sdr.
// deno-lint-ignore no-explicit-any
export function ajustarFerramentasPrecoKm(ferramentas: any[]): any[] {
  return ferramentas.map((f) => {
    if (f.name !== 'consultar_estoque' && f.name !== 'enviar_produto_catalogo') return f
    const catalogo = f.name === 'enviar_produto_catalogo'
    return {
      ...f,
      description: catalogo
        ? `${f.description} O card mostra o preço: só use se o cliente pediu o preço; senão use enviar_midia_veiculo.`
        : f.description,
      parameters: {
        ...f.parameters,
        properties: {
          ...f.parameters.properties,
          cliente_pediu_preco: CAMPO_PRECO,
          ...(catalogo ? {} : { cliente_pediu_km: CAMPO_KM }),
        },
      },
    }
  })
}

/** Vai no fim das instruções da IA e vence o que estiver escrito antes. */
export const REGRA_PRECO_KM = `
PREÇO E QUILOMETRAGEM (vence qualquer instrução ou exemplo anterior): só informe o preço ou a quilometragem de um carro da loja quando o cliente pedir na conversa, mesmo que ele tenha chegado por um anúncio de um carro específico. Pediu só o preço, informe só o preço; pediu só a quilometragem, informe só a quilometragem. "Quero mais informações", "me fala mais" ou "está disponível?" não são pedido de preço nem de quilometragem: fale de ano, versão, câmbio e opcionais. Não ofereça esses dados nem diga que está deixando de informar. Se o cliente disser quanto quer gastar, mostre os carros dentro desse valor sem citar o preço de cada um. Quando ele pedir, responda na hora, com o valor exato do estoque, sem rodeios.`
