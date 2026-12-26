import { createClient } from 'jsr:@supabase/supabase-js@2'
import { tentarEmOrdem } from './ia-reserva.ts'

export type ThinkingLevel = 'minimal' | 'medium' | 'high'

export interface GeminiOptions {
  thinkingLevel?: ThinkingLevel
  temperature?: number
  jsonSchema?: Record<string, unknown>
  systemPrompt?: string
  functions?: Record<string, unknown>[]
  // Turnos anteriores da conversa (12/08/2026, pra Clara conseguir responder
  // a mensagens seguintes, não só a primeira) — `prompt` continua sendo o
  // turno mais recente do usuário, `history` é o que veio antes dele.
  history?: Array<{ role: 'user' | 'model'; text: string }>
  // Tempo máximo de cada IA antes de passar para a próxima. Sem valor = sem limite.
  timeoutMs?: number
}

export interface GeminiResult {
  text: string
  json: Record<string, unknown> | null
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>
  tokenUsage: { input: number; output: number }
}

// Corrigido em 12/08/2026: 'gemini-1.5-flash' está descontinuado (404 em
// toda chamada, sempre caindo pro fallback Groq sem ninguém perceber — nunca
// tinha um log de sucesso do Gemini em logs_ia). Atual: gemini-3.6-flash.
const MODEL = 'gemini-3.6-flash'
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
// 26/12/2026: reserva no próprio Google, para o 503 de alta demanda do modelo principal. Não usar
// gemini-3.5-flash: o Google redireciona para o 3.6 (ai.google.dev/gemini-api/docs/deprecations).
const MODEL_RESERVA = 'gemini-3.5-flash-lite'
// O llama-3.3-70b-versatile foi desligado em 16/08/2026; este é o substituto indicado pelo Groq
// (console.groq.com/docs/deprecations).
const GROQ_MODEL = 'openai/gpt-oss-120b'

const THINKING_BUDGET: Record<ThinkingLevel, number> = {
  minimal: 0,
  medium: 8192,
  high: 24576,
}

// Corrigido em 12/08/2026: as funções abaixo eram declaradas pro Gemini mas
// NUNCA executadas em lugar nenhum (ai-sdr descartava functionCalls). Também
// tinha nome divergente do prompt (buscar_veiculos_estoque vs
// consultar_estoque, que o prompt já pedia) e enum de status que não batia
// com o Kanban real. Ver docs/leads-e-sdr.md.
export const CRM_FUNCTIONS = [
  {
    name: 'consultar_estoque',
    description: 'Buscar veiculos disponiveis no estoque da concessionaria',
    parameters: {
      type: 'OBJECT',
      properties: {
        marca: { type: 'STRING', description: 'Marca do veiculo' },
        modelo: { type: 'STRING', description: 'Modelo do veiculo' },
        versao: {
          type: 'STRING',
          description:
            'Versao/acabamento/motorizacao do veiculo (ex: automatico, hibrido, LTZ, GT-Line, diesel) -- use quando o cliente descrever o carro por essas caracteristicas em vez do nome do modelo',
        },
        preco_max: { type: 'NUMBER', description: 'Preco maximo' },
        limite: { type: 'INTEGER', description: 'Limite de resultados' },
      },
    },
  },
  {
    name: 'criar_lead_crm',
    // Reforçado 23/09/2026 (achado real: leads Márcio e Lazaro criados com
    // telefone quebrado porque a Clara chamou isto em vez de
    // atualizar_estagio_lead pro proprio lead da conversa). Guarda de codigo
    // equivalente ja existe em ai-sdr/index.ts (telefoneUsavel), isto aqui e
    // so pra reduzir a IA escolher a ferramenta errada, nao substitui a guarda.
    description:
      'Criar um novo lead no CRM para um contato REALMENTE NOVO — alguem que ainda nao e o lead desta conversa (nome e telefone informados agora pela primeira vez, ex: uma indicacao de conhecido). IMPORTANTE: se o pedido de seguro_auto, consorcio, financiamento ou consignacao e do PROPRIO cliente com quem voce ja esta conversando (o lead desta conversa ja existe), NAO use esta funcao — use atualizar_estagio_lead com tipo_interesse_especial em vez disso, que reaproveita o telefone e o historico ja confirmados desta conversa em vez de criar um cadastro duplicado.',
    parameters: {
      type: 'OBJECT',
      properties: {
        nome: { type: 'STRING' },
        telefone: { type: 'STRING' },
        email: { type: 'STRING', description: 'E-mail do cliente, se ja informado' },
        veiculo_interesse: { type: 'STRING' },
        tipo: {
          type: 'STRING',
          description:
            'O que o cliente quer, de acordo com a conversa: comprador (quer comprar um veiculo do estoque), vendedor (quer vender o carro dele pra loja), troca (quer trocar o carro dele por outro), consignacao (quer deixar o carro na loja pra loja vender por ele), financiamento (quer financiar a compra de um veiculo), seguro_auto (quer contratar seguro de carro), consorcio (quer entrar em consorcio pra comprar veiculo)',
          enum: [
            'comprador',
            'vendedor',
            'troca',
            'consignacao',
            'financiamento',
            'seguro_auto',
            'consorcio',
          ],
        },
      },
      required: ['nome', 'telefone'],
    },
  },
  {
    name: 'salvar_email_lead',
    description:
      'Salvar ou atualizar o e-mail do cliente atual no cadastro do CRM, assim que ele informar durante a conversa',
    parameters: {
      type: 'OBJECT',
      properties: {
        email: { type: 'STRING', description: 'E-mail informado pelo cliente' },
      },
      required: ['email'],
    },
  },
  {
    name: 'agendar_visita',
    description:
      'Agendar visita/avaliacao presencial na loja para um lead, na data e horario escolhidos pelo cliente',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
        data_hora: { type: 'STRING', description: 'Data e hora em ISO 8601' },
        veiculo_id: { type: 'STRING', description: 'Veiculo de interesse, se houver' },
        tipo: { type: 'STRING', enum: ['visita', 'avaliacao'] },
      },
      required: ['lead_id', 'data_hora'],
    },
  },
  {
    name: 'atualizar_estagio_lead',
    description:
      'Atualizar estagio do lead no funil de vendas, a temperatura (qualificacao), o veiculo de interesse e/ou a forma de pagamento planejada dele. Pode chamar so com um campo, ou varios juntos.',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
        status: {
          type: 'STRING',
          enum: ['novo', 'em_contato', 'agendamento', 'visita', 'fechado', 'perdido'],
        },
        temperatura: {
          type: 'STRING',
          description:
            'frio: cliente so curioso, sem decisao tomada ainda. morno: demonstrou interesse real mas ainda esta decidindo (comparando opcoes, sem pressa). quente: pronto pra avancar (quer agendar, fechar negocio, ou pediu pra falar com um humano). Reavalie sempre que o tom da conversa mudar.',
          enum: ['frio', 'morno', 'quente'],
        },
        veiculo_interesse: {
          type: 'STRING',
          description:
            'Marca, modelo e ano do veiculo que o cliente demonstrou interesse (ex: "Honda HR-V 2017", "Toyota RAV4 2.5 SX Hibrido 2023"). Chame assim que identificar ou o cliente trocar de veiculo de interesse na conversa — mesmo que ja tenha sido mencionado no anuncio que trouxe o lead, o campo so fica preenchido se voce chamar isso.',
        },
        forma_pagamento: {
          type: 'STRING',
          description:
            'Como o cliente pretende pagar o veiculo de interesse — so preencha depois que ele ja demonstrou interesse real num veiculo especifico, nunca pergunte isso logo de cara. a_vista: vai pagar tudo direto, sem financiar. financiamento: vai financiar (parte ou o total, com ou sem entrada) e nao tem carro pra dar de entrada. troca_valor_menor: vai dar um carro na troca que vale menos que o veiculo de interesse (provavel complemento em dinheiro ou financiamento da diferenca). troca_valor_maior: vai dar um carro na troca que vale mais que o veiculo de interesse (provavel troco ou credito pra proxima compra) — sinalize isso, o time de vendas trata diferente.',
          enum: ['a_vista', 'financiamento', 'troca_valor_menor', 'troca_valor_maior'],
        },
        veiculo_troca_descricao: {
          type: 'STRING',
          description:
            'Se o cliente mencionou um carro pra dar de entrada/troca, descreva o que ele ja disse (marca, modelo, ano, quilometragem aproximada — so o que ele informou, sem inventar). Ex: "Jeep Compass Limited Diesel 2018, uso particular". Preencha junto com forma_pagamento quando for troca_valor_menor ou troca_valor_maior.',
        },
        intencao: {
          type: 'STRING',
          description:
            'O que o cliente quer, pelo que ELE disse na conversa: compra (quer comprar um veiculo), troca (quer trocar o carro dele por outro), venda (quer vender o carro dele pra loja), consignacao (quer deixar o carro na loja pra loja vender). Preencha quando ficar claro e atualize se mudar. Nao deduza: na duvida, nao envie este campo e nao faca pergunta so pra preencher.',
          enum: ['compra', 'troca', 'venda', 'consignacao'],
        },
        cidade: {
          type: 'STRING',
          description:
            'So o nome da cidade do cliente (ex: "Uberaba"), quando ele mencionar. Nunca envie rua, bairro, numero ou CEP, e nao pergunte so pra preencher.',
        },
        faixa_orcamento: {
          type: 'STRING',
          description:
            'Faixa de quanto o cliente disse que pretende gastar no veiculo, quando ele mencionar um valor. Nunca use renda ou salario, nem o preco do anuncio, e nao pergunte so pra preencher.',
          enum: ['ate_50mil', '50_a_80mil', '80_a_120mil', '120_a_200mil', 'acima_200mil'],
        },
        tipo_interesse_especial: {
          type: 'STRING',
          description:
            'Use quando o cliente pedir seguro, consórcio, financiamento ou consignação durante uma conversa que já está rolando (lead já existente) — funciona igual a criar um lead novo desses tipos: dispara aviso automático pro parceiro responsável e ENCERRA sua participação nessa conversa (você para de responder esse lead, igual a solicitar_atendimento_humano). Só use quando o cliente já demonstrou interesse real em ser atendido sobre esse assunto, não por curiosidade genérica (ex: "vocês fazem financiamento?" sozinho não conta).',
          enum: ['seguro_auto', 'consorcio', 'financiamento', 'consignacao'],
        },
        notas_para_equipe: {
          type: 'STRING',
          description:
            'Anote aqui informações importantes que o time humano precisa saber e que não têm campo próprio: dados de simulação de seguro/consórcio que o cliente informou (nascimento, tipo de seguro, valor do bem, parcela, prazo, lance...), ou uma objeção real do cliente (ex: "achou o preço alto", "vai comparar com outra loja"). Seja objetiva, uma frase ou lista curta. Isso fica salvo no cadastro do lead pra quem for atender depois — não aparece pro cliente.',
        },
        motivo_perda: {
          type: 'STRING',
          description:
            'Quando o status virar (ou já estiver) "perdido", descreva em poucas palavras o motivo real que o cliente deu (ex: "achou caro, vai comparar com outra loja", "desistiu de comprar agora"). Não invente — só preencha se o cliente disse algo que explique a perda.',
        },
      },
      required: ['lead_id'],
    },
  },
  {
    name: 'solicitar_atendimento_humano',
    description:
      'Transferir a conversa para um vendedor humano quando o lead estiver qualificado ou pedir explicitamente para falar com uma pessoa',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
        motivo: { type: 'STRING' },
      },
      required: ['lead_id'],
    },
  },
  {
    name: 'enviar_opcoes_rapidas',
    description:
      'Envia uma pergunta com até 3 botões de resposta rápida pro cliente tocar em vez de digitar. Use quando fizer sentido oferecer escolhas curtas e objetivas (ex: "manhã ou tarde?", "visita ou mais fotos primeiro?"). Cada opção precisa caber em até 20 caracteres (limite do WhatsApp) — se não conseguir resumir nisso, não use esta função, pergunte em texto normal.',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
        texto: {
          type: 'STRING',
          description: 'A pergunta ou contexto que aparece acima dos botões',
        },
        opcoes: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description:
            'De 2 a 3 opções curtas (máximo 20 caracteres cada) pro cliente escolher tocando',
        },
      },
      required: ['lead_id', 'texto', 'opcoes'],
    },
  },
  {
    name: 'enviar_localizacao_loja',
    description:
      'Envia o pin de localização real da loja no mapa do WhatsApp (endereço e coordenada fixos). Use quando o cliente perguntar o endereço, onde fica a loja, ou como chegar.',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
      },
      required: ['lead_id'],
    },
  },
  {
    name: 'enviar_midia_veiculo',
    description:
      'Enviar fotos e/ou video de um veiculo do estoque pelo WhatsApp para o lead. IMPORTANTE: só chame esta funcao DEPOIS de ja ter o veiculo_id real, devolvido por uma chamada anterior de consultar_estoque nesta mesma conversa — nunca invente ou suponha um veiculo_id. Se ainda nao consultou o estoque, chame consultar_estoque primeiro e espere o resultado antes de enviar midia.',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
        veiculo_id: { type: 'STRING', description: 'UUID real, obtido de consultar_estoque' },
        incluir_video: { type: 'BOOLEAN' },
      },
      required: ['lead_id', 'veiculo_id'],
    },
  },
  {
    name: 'enviar_produto_catalogo',
    description:
      'Envia o card oficial de produto do catálogo do WhatsApp pro veículo (foto, nome e preço direto do catálogo, com botão nativo de "Ver detalhes"). Use como alternativa a enviar_midia_veiculo quando quiser mostrar preço e ficha junto da foto num único card, em vez de fotos soltas. IMPORTANTE: só chame com um veiculo_id real, devolvido por consultar_estoque nesta mesma conversa — nunca invente. Não chame de novo pro mesmo veiculo_id se já enviou nesta conversa.',
    parameters: {
      type: 'OBJECT',
      properties: {
        lead_id: { type: 'STRING' },
        veiculo_id: { type: 'STRING', description: 'UUID real, obtido de consultar_estoque' },
      },
      required: ['lead_id', 'veiculo_id'],
    },
  },
]

// Achado em auditoria (13/08/2026, captura real de conversa com cliente):
// às vezes o modelo escreve a chamada de função como texto solto dentro da
// própria resposta (ex: <function=consultar_estoque>{"marca":"Toyota"}
// </function>) em vez de usar o mecanismo de function-calling de verdade —
// e isso ia direto pro cliente, sem filtro nenhum. Rede de segurança: limpa
// qualquer coisa nesse formato do texto antes de devolver, não importa qual
// provedor (Gemini ou Groq) gerou. Não resolve a causa (o modelo não devia
// fazer isso), só impede que vaze pro cliente de novo enquanto isso não é
// investigado a fundo.
function limparTextoDeChamadasDeFuncao(texto: string): string {
  return texto
    .replace(/<function[=:][^>]*>[\s\S]*?<\/function>/gi, '')
    .replace(/<function[=:][^>]*\/>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Converte declaração de função no formato Gemini (types em MAIÚSCULO, ex.
// 'OBJECT'/'STRING') pro formato OpenAI/Groq (types em minúsculo), usado no
// fallback. Groq só entende JSON Schema padrão.
function toGroqTools(functions: Record<string, any>[]): any[] {
  const lowerTypes = (schema: any): any => {
    if (!schema || typeof schema !== 'object') return schema
    const out: any = { ...schema }
    if (typeof out.type === 'string') out.type = out.type.toLowerCase()
    if (out.properties) {
      out.properties = Object.fromEntries(
        Object.entries(out.properties).map(([k, v]) => [k, lowerTypes(v)]),
      )
    }
    return out
  }
  return functions.map((fn) => ({
    type: 'function',
    function: {
      name: fn.name,
      description: fn.description,
      parameters: lowerTypes(fn.parameters) || { type: 'object', properties: {} },
    },
  }))
}

export class GeminiClient {
  private apiKey: string | null
  private groqKey: string | null
  private supabase: ReturnType<typeof createClient>

  constructor() {
    // GEMINI_APY_KEY: nome do secret configurado de verdade no projeto (erro
    // de digitação histórico — "APY" em vez de "API"). Aceita os dois nomes
    // pra não depender de renomear o secret. Descoberto em 12/08/2026: o
    // GeminiClient nunca funcionou nenhuma vez desde que existe (zero
    // registros de sucesso em logs_ia pra acao='gemini_generate') porque só
    // procurava GEMINI_API_KEY.
    this.apiKey = Deno.env.get('GEMINI_API_KEY') || Deno.env.get('GEMINI_APY_KEY') || null
    this.groqKey = Deno.env.get('GROQ_API_KEY') || null
    if (!this.apiKey && !this.groqKey) {
      throw new Error('Nem GEMINI_API_KEY/GEMINI_APY_KEY nem GROQ_API_KEY estão configurados')
    }
    this.supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )
  }

  async generate(prompt: string, options: GeminiOptions = {}): Promise<GeminiResult> {
    return await tentarEmOrdem([
      ...(this.apiKey
        ? [MODEL, MODEL_RESERVA].map((modelo) => ({
            nome: modelo,
            executar: () => this.generateViaGemini(prompt, options, modelo),
          }))
        : []),
      ...(this.groqKey
        ? [{ nome: 'groq', executar: () => this.generateViaGroq(prompt, options) }]
        : []),
    ])
  }

  private async generateViaGemini(
    prompt: string,
    options: GeminiOptions,
    modelo: string,
  ): Promise<GeminiResult> {
    const thinkingLevel = options.thinkingLevel ?? 'medium'
    const contents = [
      ...(options.history || []).map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
      { role: 'user', parts: [{ text: prompt }] },
    ]
    const generationConfig: Record<string, unknown> = {
      temperature: options.temperature ?? 0.7,
      // O modelo reserva usa o padrão dele: a documentação não garante thinkingBudget ali.
      ...(modelo === MODEL
        ? { thinkingConfig: { thinkingBudget: THINKING_BUDGET[thinkingLevel] } }
        : {}),
    }
    if (options.jsonSchema) {
      generationConfig.responseMimeType = 'application/json'
      generationConfig.responseSchema = options.jsonSchema
    }
    const body: Record<string, unknown> = { contents, generationConfig }
    if (options.systemPrompt) {
      body.systemInstruction = { parts: [{ text: options.systemPrompt }] }
    }
    if (options.functions) {
      body.tools = [{ functionDeclarations: options.functions }]
    }

    const url = `${API_BASE}/${modelo}:generateContent?key=${this.apiKey}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(options.timeoutMs ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Gemini API ${res.status}: ${errText}`)
    }
    const data = await res.json()
    const candidate = data.candidates?.[0]
    const text = limparTextoDeChamadasDeFuncao(candidate?.content?.parts?.[0]?.text ?? '')
    let json: Record<string, unknown> | null = null
    if (options.jsonSchema && text) {
      try {
        json = JSON.parse(text)
      } catch {
        json = null
      }
    }
    const functionCalls = (candidate?.content?.parts ?? [])
      .filter((p: any) => p.functionCall)
      .map((p: any) => ({ name: p.functionCall.name, args: p.functionCall.args }))
    const tokenUsage = {
      input: data.usageMetadata?.promptTokenCount ?? 0,
      output: data.usageMetadata?.candidatesTokenCount ?? 0,
    }

    await this.logUso('google', modelo, thinkingLevel, tokenUsage)
    return { text, json, functionCalls, tokenUsage }
  }

  // Plano B (12/08/2026, pedido da Adriana): se o Gemini falhar (chave,
  // quota, indisponibilidade), tenta de novo via Groq antes de desistir.
  // Function-calling é traduzido pro formato OpenAI/Groq (ver toGroqTools).
  private async generateViaGroq(prompt: string, options: GeminiOptions): Promise<GeminiResult> {
    const messages = [
      ...(options.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []),
      ...(options.history || []).map((h) => ({
        role: h.role === 'model' ? 'assistant' : 'user',
        content: h.text,
      })),
      { role: 'user', content: prompt },
    ]
    const body: Record<string, unknown> = {
      model: GROQ_MODEL,
      messages,
      temperature: options.temperature ?? 0.7,
    }
    if (options.functions) body.tools = toGroqTools(options.functions)
    if (options.jsonSchema) body.response_format = { type: 'json_object' }

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.groqKey}`,
      },
      body: JSON.stringify(body),
      ...(options.timeoutMs ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Groq API ${res.status}: ${errText}`)
    }
    const data = await res.json()
    const message = data.choices?.[0]?.message
    const text = limparTextoDeChamadasDeFuncao(message?.content ?? '')
    let json: Record<string, unknown> | null = null
    if (options.jsonSchema && text) {
      try {
        json = JSON.parse(text)
      } catch {
        json = null
      }
    }
    const functionCalls = (message?.tool_calls || []).map((tc: any) => ({
      name: tc.function?.name,
      args: (() => {
        try {
          return JSON.parse(tc.function?.arguments || '{}')
        } catch {
          return {}
        }
      })(),
    }))
    const tokenUsage = {
      input: data.usage?.prompt_tokens ?? 0,
      output: data.usage?.completion_tokens ?? 0,
    }

    await this.logUso('groq', GROQ_MODEL, options.thinkingLevel ?? 'medium', tokenUsage)
    return { text, json, functionCalls, tokenUsage }
  }

  private async logUso(
    provider: string,
    modelo: string,
    thinkingLevel: ThinkingLevel,
    tokenUsage: { input: number; output: number },
  ) {
    await this.supabase
      .from('logs_ia')
      .insert({
        acao: 'gemini_generate',
        provider,
        modelo,
        status: 'sucesso',
        tokens_input: tokenUsage.input,
        tokens_output: tokenUsage.output,
        certeza_reportada: `thinking:${thinkingLevel} | Input: ${tokenUsage.input}, Output: ${tokenUsage.output}`,
      })
      .then(
        () => {},
        () => {},
      )
  }

  async generateStructured(
    prompt: string,
    schema: Record<string, unknown>,
    options: Omit<GeminiOptions, 'jsonSchema'> = {},
  ): Promise<GeminiResult> {
    return this.generate(prompt, { ...options, jsonSchema: schema })
  }
}
