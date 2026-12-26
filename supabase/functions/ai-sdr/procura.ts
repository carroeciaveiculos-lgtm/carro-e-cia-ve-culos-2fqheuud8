// 25/12/2026 (pedido da Dryka): quando a loja não tem o carro, a Clara pede os detalhes e cadastra o
// cliente em Compra e Venda ("Quem quer comprar"), em vez de passar direto à equipe.
//
// LGPD: a ficha não leva nome, telefone nem documento (o cliente é o lead). A autorização para ser
// avisado (90 dias) só é gravada quando o código acha na conversa a pergunta e o "sim" do cliente:
// não basta a IA dizer que ele autorizou.
//
// Fica aqui (e não em _shared/gemini-client.ts) para o deploy afetar só o ai-sdr.

// Mesma pergunta da tela Compra e Venda (src/components/admin/compra-venda/Autorizacao.tsx).
export const PERGUNTA_AVISO = 'Podemos te avisar quando aparecer um carro assim? Vale por 90 dias.'

const MODELO_LIVRE = 'Sem modelo definido'
const MARCA_LIVRE = 'Sem marca definida'
const MAX_FICHAS = 3

export const REGISTRAR_PROCURA = {
  name: 'registrar_procura',
  description:
    'Cadastrar em Compra e Venda ("Quem quer comprar") o carro que o cliente procura, quando consultar_estoque não trouxe nenhum que sirva. ' +
    'Pergunte antes os detalhes e até quanto ele quer gastar. Chame de novo se ele mudar ou completar algum dado, ou responder se quer ser avisado.',
  parameters: {
    type: 'OBJECT',
    properties: {
      marca: { type: 'STRING', description: 'Marca desejada. Omita se ele não tem preferência.' },
      modelo: {
        type: 'STRING',
        description:
          'Um modelo só, sem a marca (ex: "Onix"). Se ele aceita dois modelos, chame uma vez para cada. Omita se ele não tem preferência.',
      },
      detalhes: {
        type: 'STRING',
        description:
          'Versão, câmbio, tipo de carro e uso, em poucas palavras (ex: "hatch automático para cidade"). Nunca dados pessoais.',
      },
      ano_minimo: { type: 'NUMBER', description: 'Ano mínimo aceito, se ele disse' },
      km_maxima: { type: 'NUMBER', description: 'Quilometragem máxima aceita, se ele disse' },
      valor_maximo: {
        type: 'NUMBER',
        description:
          'Até quanto quer gastar, em reais (25 mil = 25000). Mande 0 só se você perguntou e ele não quis dizer.',
      },
      aceita_aviso: {
        type: 'BOOLEAN',
        description: `true só se ele respondeu sim à pergunta "${PERGUNTA_AVISO}"`,
      },
    },
    required: ['valor_maximo'],
  },
}

export type DadosProcura = {
  marca: string
  modelo: string
  versao: string | null
  ano: number | null
  km: number | null
  valor: number | null
}

const texto = (v: unknown, max: number) =>
  (typeof v === 'string' ? v : '')
    .replace(/\p{Cc}+/gu, ' ')
    // telefone, CPF ou placa que a IA tenha copiado para cá
    .replace(/\d[\d.\-/ ]{8,}\d/g, '')
    .replace(/\b[a-z]{3}-?\d[a-z\d]\d{2}\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()

const normalizar = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function lerProcura(args: Record<string, unknown>): DadosProcura | { error: string } {
  const valor = Number(args.valor_maximo)
  if (args.valor_maximo == null || !Number.isFinite(valor) || valor < 0)
    return { error: 'Falta o valor: pergunte até quanto o cliente quer gastar no carro.' }
  if (valor > 0 && (valor < 1000 || valor > 9_999_999))
    return { error: 'valor_maximo deve estar em reais (25 mil = 25000). Confirme e chame de novo.' }
  const marca = texto(args.marca, 60)
  const modelo = texto(args.modelo, 80)
  const detalhes = texto(args.detalhes, 80)
  if (!modelo && !detalhes)
    return {
      error:
        'Faltam detalhes do carro: pergunte o modelo ou, se ele não tem preferência, o tipo de carro, o câmbio e o uso.',
    }
  const ano = Math.trunc(Number(args.ano_minimo))
  const km = Math.trunc(Number(args.km_maxima))
  return {
    marca: marca || MARCA_LIVRE,
    modelo: modelo || MODELO_LIVRE,
    versao: detalhes || null,
    ano: ano >= 1950 && ano <= 2100 ? ano : null,
    km: km > 0 && km <= 2_000_000 ? km : null,
    valor: valor > 0 ? valor : null,
  }
}

type Mensagem = { sender: string; message_text: string | null }

const PERGUNTOU_AVISO = /\b(te|lhe|voce) avis(ar|amos|e|o)\b|\bavisar (voce|quando)\b/
const NAO = /\b(nao|nem|nunca|negativo|dispenso|deixa pra la)\b/
const SIM =
  /\b(sim|s|pode|podem|claro|quero|ok|okay|blz|beleza|certeza|isso|perfeito|aceito|autorizo|positivo|favor|ss|uhum|bora|otimo|show)\b|👍|👌|✅/u

/**
 * O cliente disse sim à pergunta do aviso? `historico` em ordem cronológica. Vale a última pergunta,
 * e só a resposta que veio logo depois dela.
 */
export function clienteAceitouAviso(historico: Mensagem[]): boolean {
  const falas = historico.filter((m) => m.message_text && m.sender !== 'internal_note')
  const i = falas.findLastIndex(
    (m) =>
      m.sender === 'bot' &&
      m.message_text!.includes('?') &&
      PERGUNTOU_AVISO.test(normalizar(m.message_text!)),
  )
  if (i < 0) return false
  const resposta: string[] = []
  for (const m of falas.slice(i + 1)) {
    if (m.sender !== 'client') break
    resposta.push(normalizar(m.message_text!))
  }
  const r = resposta.join(' ')
  return SIM.test(r) && !NAO.test(r)
}

type FichaAberta = {
  id: string
  marca: string
  modelo: string
  criado_por: string | null
  autorizado: boolean
}

/** Ficha que a Clara deve atualizar em vez de criar outra. Nunca mexe na que a equipe criou. */
export function escolherFicha(abertas: FichaAberta[], d: DadosProcura): FichaAberta | null {
  const igual = (f: FichaAberta) => normalizar(f.modelo) === normalizar(d.modelo)
  // Sem modelo agora = completando a procura que já existe.
  if (d.modelo === MODELO_LIVRE)
    return abertas.find(igual) ?? abertas.find((f) => f.criado_por === null) ?? null
  return (
    abertas.find((f) => igual(f)) ??
    abertas.find((f) => f.criado_por === null && f.modelo === MODELO_LIVRE) ??
    null
  )
}

// deno-lint-ignore no-explicit-any
export async function registrarProcura(supabase: any, args: any, leadId: string): Promise<any> {
  const dados = lerProcura(args ?? {})
  if ('error' in dados) return dados

  const { data: abertas, error: erroLeitura } = await supabase
    .from('compra_venda_fichas')
    .select('id, marca, modelo, criado_por, autorizado')
    .eq('lead_id', leadId)
    .eq('lado', 'comprar')
    .eq('situacao', 'ativa')
  if (erroLeitura) return { error: erroLeitura.message }

  let aceitou = false
  if (args.aceita_aviso === true) {
    const { data: historico } = await supabase
      .from('conversation_history')
      .select('sender, message_text')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: false })
      .limit(30)
    aceitou = clienteAceitouAviso((historico ?? []).reverse())
  }
  const autorizacao = aceitou ? { autorizado: true, autorizacao_forma: 'whatsapp' } : {}

  const ficha = escolherFicha(abertas ?? [], dados)
  let autorizado = aceitou
  if (ficha && ficha.criado_por !== null) {
    return {
      ok: true,
      ja_cadastrado: true,
      instrucao:
        'A equipe já tinha cadastrado esta procura. Não cadastre de novo e siga a conversa.',
    }
  }
  if (ficha) {
    // Dado que o cliente não repetiu agora continua como estava.
    const informados = Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== null))
    if (dados.marca === MARCA_LIVRE) delete informados.marca
    if (dados.modelo === MODELO_LIVRE) delete informados.modelo
    const { error } = await supabase
      .from('compra_venda_fichas')
      .update({ ...informados, ...autorizacao })
      .eq('id', ficha.id)
    if (error) return { error: error.message }
    autorizado = aceitou || ficha.autorizado
  } else {
    if ((abertas ?? []).length >= MAX_FICHAS)
      return {
        error: `Este cliente já tem ${MAX_FICHAS} procuras cadastradas. Pergunte qual delas ele quer trocar e chame solicitar_atendimento_humano.`,
      }
    const { error } = await supabase
      .from('compra_venda_fichas')
      .insert({ lead_id: leadId, lado: 'comprar', ...dados, ...autorizacao })
    if (error) return { error: error.message }
  }

  return {
    ok: true,
    cadastrado: true,
    aviso_autorizado: autorizado,
    instrucao: autorizado
      ? 'Cadastrado. Diga que anotou a procura e que a equipe avisa se aparecer um carro assim. Não prometa prazo nem que vai aparecer.'
      : `Cadastrado, mas sem autorização para avisar o cliente. Se ainda não perguntou, diga que anotou e pergunte exatamente: "${PERGUNTA_AVISO}" Se ele disser sim, chame registrar_procura de novo com os mesmos dados e aceita_aviso true. Se ele já disse não, respeite.`,
  }
}

export const REGRA_PROCURA = `CARRO QUE NÃO TEMOS (vence qualquer instrução anterior que mande chamar o consultor nesse caso): quando consultar_estoque não trouxer o carro que o cliente quer nem um parecido que sirva, NÃO chame solicitar_atendimento_humano por isso. Diga que no momento não temos e peça os detalhes, uma pergunta por mensagem e só o que ele ainda não disse: marca e modelo (ou o tipo de carro e o uso, se ele não tem preferência), a partir de que ano, câmbio, e até quanto quer gastar. Com o carro e o valor, chame registrar_procura e siga a instrução devolvida. Nunca diga que cadastrou sem ter chamado a função. Se consultar_estoque devolver ERRO (não é lista vazia), aí sim chame solicitar_atendimento_humano.`
