import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { constantTimeEqual } from '../_shared/hmac-validator.ts'

// Ponte de estoque com o CRM Nina (etapa 2, bloco 2 — 01/12/2026).
//
// Server-to-Server: só a Nina chama, com o cabeçalho `x-nina-estoque-secret`
// comparado ao segredo próprio NINA_ESTOQUE_SECRET (não é o
// INTERNAL_SERVICE_SECRET: se a chave da Nina vazar, abre só esta função).
//
// Ações:
// - `ler`: carros em todos os status, com uma lista fechada de campos. Nunca
//   devolve dados do proprietário (proprietario_*), que são dados pessoais.
// - `gravar`: cria ou atualiza um carro com uma lista fechada de campos e as
//   mesmas regras da tela do admin (VehicleFormModal) e do banco:
//   * carro novo entra sempre como `rascunho` e com `exibir_no_site=false`
//     (não entra na fila do Mercado Livre antes da hora);
//   * status só muda para vendido/reservado/preparacao/devolvido. Ir para
//     `disponivel` depende do mapeamento dos portais (bloco 6);
//   * nunca grava publicado_*, slug, exibir_no_site nem contadores;
//   * "De" (preco_revenda) é sempre igual ao valor FIPE (regra de 12/08/2026);
//   * "Por" entre 65% e 135% da FIPE (Webmotors);
//   * fotos de 1 a 20 (o banco recusa mais de 20); menos de 8 vira aviso (ML).
//
// Ninguém chama esta função até o bloco 6 da etapa 2; criá-la não muda o uso
// diário do admin.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-nina-estoque-secret',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })

// Listas da tela do admin e do banco (conferidas em 29/11/2026).
const CORES = [
  'Branco',
  'Preto',
  'Prata',
  'Cinza',
  'Vermelho',
  'Azul',
  'Verde',
  'Amarelo',
  'Laranja',
  'Marrom',
  'Bege',
  'Dourado',
  'Vinho',
  'Bronze',
  'Rosa',
  'Roxo',
]
const COMBUSTIVEIS = ['Gasolina', 'Álcool', 'Flex', 'Diesel', 'GNV', 'Híbrido', 'Elétrico']
const CAMBIOS = ['Manual', 'Automático', 'Semi-automático', 'CVT']
const DIRECOES = ['Manual', 'Hidráulica', 'Elétrica', 'Assistida']
// CHECK categoria_valida_ml do banco. "Moto" aparece na tela, mas o banco recusa.
const CATEGORIAS = ['SUV', 'Picape', 'Hatch', 'Sedan', 'Van', 'Esportivo']
const ML_TIPOS = ['silver', 'gold_special', 'gold_premium']
const STATUS_PERMITIDOS_NA_ATUALIZACAO = ['vendido', 'reservado', 'preparacao', 'devolvido']
const MAX_FOTOS = 20
const MIN_FOTOS_ML = 8

// Campos que a ação `ler` devolve. Sem proprietario_* (LGPD).
const CAMPOS_LEITURA = [
  'id',
  'placa',
  'marca',
  'modelo',
  'versao',
  'ano_fabricacao',
  'ano_modelo',
  'cor',
  'quilometragem',
  'cambio',
  'combustivel',
  'portas',
  'direcao',
  'categoria',
  'lugares',
  'preco_venda',
  'preco_minimo',
  'preco_revenda',
  'valor_fipe',
  'fipe_ref',
  'mes_referencia',
  'codigo_fipe',
  'descricao',
  'descricao_webmotors',
  'tag_promocional',
  'ml_listing_type',
  'notas_internas',
  'status',
  'em_preparacao',
  'is_zero_km',
  'garantia',
  'laudo_cautelar',
  'destaque',
  'exibir_no_site',
  'chassi',
  'renavam',
  'is_consignado',
  'fotos',
  'publicado_webmotors',
  'publicado_napista',
  'publicado_mercadolivre',
  'publicado_olx',
  'publicado_icarros',
  'slug',
  'entrada_estoque_em',
  'data_venda',
  'updated_at',
].join(', ')

type Campos = Record<string, unknown>

// Campos que a ação `gravar` aceita, com o tipo esperado.
const CAMPOS_GRAVACAO: Record<string, 'texto' | 'inteiro' | 'numero' | 'booleano' | 'fotos'> = {
  placa: 'texto',
  marca: 'texto',
  modelo: 'texto',
  versao: 'texto',
  ano_fabricacao: 'inteiro',
  ano_modelo: 'inteiro',
  cor: 'texto',
  quilometragem: 'inteiro',
  cambio: 'texto',
  combustivel: 'texto',
  portas: 'inteiro',
  direcao: 'texto',
  categoria: 'texto',
  lugares: 'inteiro',
  preco_venda: 'numero',
  preco_minimo: 'numero',
  valor_fipe: 'numero',
  fipe_ref: 'texto',
  codigo_fipe: 'texto',
  descricao: 'texto',
  descricao_webmotors: 'texto',
  tag_promocional: 'texto',
  ml_listing_type: 'texto',
  notas_internas: 'texto',
  status: 'texto',
  em_preparacao: 'booleano',
  is_zero_km: 'booleano',
  garantia: 'booleano',
  laudo_cautelar: 'booleano',
  destaque: 'booleano',
  chassi: 'texto',
  renavam: 'texto',
  is_consignado: 'booleano',
  fotos: 'fotos',
}

const placaNormalizada = (p: string) => p.replace(/[^A-Za-z0-9]/g, '').toUpperCase()

const semAcento = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

// Acha o valor da lista ignorando acento e maiúsculas ("automatico" → "Automático").
const daLista = (valor: string, lista: string[]) =>
  lista.find((item) => semAcento(item) === semAcento(valor)) ?? null

/** Converte e confere o tipo de cada campo. Campo fora da lista é recusado. */
function limparCampos(entrada: Campos, erros: string[]): Campos {
  const saida: Campos = {}
  for (const [campo, valor] of Object.entries(entrada)) {
    const tipo = CAMPOS_GRAVACAO[campo]
    if (!tipo) {
      erros.push(`Campo não aceito pela ponte: ${campo}`)
      continue
    }
    if (valor === null || valor === '') {
      saida[campo] = null
      continue
    }
    if (tipo === 'texto') {
      if (typeof valor !== 'string') erros.push(`${campo} precisa ser texto`)
      else saida[campo] = valor.trim()
    } else if (tipo === 'inteiro' || tipo === 'numero') {
      const n = Number(valor)
      if (!Number.isFinite(n) || n < 0) erros.push(`${campo} precisa ser um número positivo`)
      else saida[campo] = tipo === 'inteiro' ? Math.trunc(n) : n
    } else if (tipo === 'booleano') {
      if (typeof valor !== 'boolean') erros.push(`${campo} precisa ser verdadeiro ou falso`)
      else saida[campo] = valor
    } else if (tipo === 'fotos') {
      if (!Array.isArray(valor) || valor.some((u) => typeof u !== 'string')) {
        erros.push('fotos precisa ser uma lista de endereços')
      } else {
        saida[campo] = [...new Set(valor.map((u: string) => u.trim()).filter(Boolean))]
      }
    }
  }
  return saida
}

/** Regras da tela do admin aplicadas ao carro como ficará depois de gravar. */
function validar(final: Campos, erros: string[], avisos: string[]) {
  const obrigatorios: [string, string][] = [
    ['marca', 'Marca'],
    ['modelo', 'Modelo'],
    ['categoria', 'Categoria'],
    ['ano_fabricacao', 'Ano'],
    ['cor', 'Cor'],
    ['combustivel', 'Combustível'],
    ['preco_venda', 'Preço'],
  ]
  for (const [campo, nome] of obrigatorios) {
    if (final[campo] === null || final[campo] === undefined || final[campo] === '') {
      erros.push(`Obrigatório: ${nome}`)
    }
  }
  if (!final.is_zero_km && !final.quilometragem) erros.push('Obrigatório: KM (ou marcar 0 km)')

  const fotos = (final.fotos as string[] | null) ?? []
  if (fotos.length === 0) erros.push('Obrigatório: pelo menos 1 foto')
  if (fotos.length > MAX_FOTOS)
    erros.push(`Máximo de ${MAX_FOTOS} fotos (enviadas: ${fotos.length})`)
  if (fotos.some((u) => !u.startsWith('https://')))
    erros.push('Toda foto precisa de endereço https://')
  if (fotos.length > 0 && fotos.length < MIN_FOTOS_ML) {
    avisos.push(`Mercado Livre pede no mínimo ${MIN_FOTOS_ML} fotos (há ${fotos.length})`)
  }

  const fipe = Number(final.valor_fipe) || 0
  const venda = Number(final.preco_venda) || 0
  if (fipe > 0 && venda > 0) {
    const min = fipe * 0.65
    const max = fipe * 1.35
    if (venda < min || venda > max) {
      erros.push(
        `Preço fora da faixa da Webmotors (65%–135% da FIPE): R$ ${Math.round(min)} a R$ ${Math.round(max)}`,
      )
    } else if (venda > fipe) {
      avisos.push(
        'Preço acima da FIPE: a Webmotors pode recusar (erro 22|78), risco aceito em 12/08/2026',
      )
    }
  } else if (venda > 0) {
    avisos.push('Sem valor FIPE: a faixa de preço não foi conferida')
  }

  const anoAtual = new Date().getFullYear()
  for (const campo of ['ano_fabricacao', 'ano_modelo']) {
    const ano = final[campo] as number | null
    if (ano !== null && ano !== undefined && (ano < 1950 || ano > anoAtual + 1)) {
      erros.push(`${campo} fora do intervalo 1950–${anoAtual + 1}`)
    }
  }
  const lugares = final.lugares as number | null
  if (lugares !== null && lugares !== undefined && (lugares < 2 || lugares > 9)) {
    erros.push('Lugares precisa ficar entre 2 e 9')
  }
  const descWm = final.descricao_webmotors as string | null
  if (descWm && descWm.length > 500) erros.push('Descrição Webmotors com mais de 500 caracteres')
}

/** Troca cada valor de lista pela grafia exata do site; recusa o que não existe. */
function normalizarListas(c: Campos, erros: string[]) {
  const listas: [string, string[]][] = [
    ['cor', CORES],
    ['combustivel', COMBUSTIVEIS],
    ['cambio', CAMBIOS],
    ['direcao', DIRECOES],
    ['categoria', CATEGORIAS],
    ['ml_listing_type', ML_TIPOS],
  ]
  for (const [campo, lista] of listas) {
    const valor = c[campo]
    if (typeof valor !== 'string') continue
    const certo = daLista(valor, lista)
    if (certo) c[campo] = certo
    else erros.push(`${campo} "${valor}" não aceito. Use: ${lista.join(', ')}`)
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const enviado = req.headers.get('x-nina-estoque-secret')
  const esperado = Deno.env.get('NINA_ESTOQUE_SECRET')
  if (!enviado || !esperado || !constantTimeEqual(enviado, esperado)) {
    return json({ error: 'Unauthorized' }, 401)
  }

  let corpo: {
    acao?: string
    id?: string
    placa?: string
    ids?: string[]
    desde?: string
    campos?: Campos
  }
  try {
    corpo = await req.json()
  } catch {
    return json({ error: 'Corpo inválido: envie JSON' }, 400)
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  )

  try {
    // ── ler ──────────────────────────────────────────────────────────────
    if (corpo.acao === 'ler') {
      let q = supabase
        .from('veiculos')
        .select(CAMPOS_LEITURA)
        .order('updated_at', { ascending: false })
      if (Array.isArray(corpo.ids) && corpo.ids.length > 0) q = q.in('id', corpo.ids.slice(0, 200))
      if (typeof corpo.desde === 'string' && corpo.desde) q = q.gte('updated_at', corpo.desde)
      const { data, error } = await q.limit(1000)
      if (error) throw error
      return json({ ok: true, veiculos: data ?? [] })
    }

    // ── gravar ───────────────────────────────────────────────────────────
    if (corpo.acao === 'gravar') {
      if (!corpo.campos || typeof corpo.campos !== 'object' || Array.isArray(corpo.campos)) {
        return json({ ok: false, erros: ['Envie os campos do carro em "campos"'] }, 400)
      }
      const erros: string[] = []
      const avisos: string[] = []
      const campos = limparCampos(corpo.campos, erros)
      normalizarListas(campos, erros)

      // Procura o carro: primeiro pelo id do site, depois pela placa.
      let atual: Campos | null = null
      if (corpo.id) {
        const { data, error } = await supabase
          .from('veiculos')
          .select('*')
          .eq('id', corpo.id)
          .maybeSingle()
        if (error) throw error
        if (!data) return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)
        atual = data
      } else {
        const placa = String(campos.placa ?? corpo.placa ?? '')
        if (placa) {
          const { data, error } = await supabase
            .from('veiculos')
            .select('*')
            .not('placa', 'is', null)
            .ilike('placa', `%${placaNormalizada(placa).slice(-4)}%`)
          if (error) throw error
          atual =
            (data ?? []).find(
              (v) => placaNormalizada(String(v.placa)) === placaNormalizada(placa),
            ) ?? null
        }
      }

      // Status: carro novo é sempre rascunho; existente só muda para a lista fechada.
      if (campos.status !== undefined) {
        const pedido = String(campos.status)
        if (!atual) erros.push('Carro novo entra sempre como rascunho; não envie status')
        else if (pedido !== atual.status && !STATUS_PERMITIDOS_NA_ATUALIZACAO.includes(pedido)) {
          erros.push(
            `Status "${pedido}" não permitido pela ponte. Use: ${STATUS_PERMITIDOS_NA_ATUALIZACAO.join(', ')}. Publicar (disponivel) fica para o mapeamento dos portais`,
          )
        }
      }

      // Regras derivadas, como na tela do admin.
      if (campos.is_zero_km === true) campos.quilometragem = 0
      if ('valor_fipe' in campos) campos.preco_revenda = campos.valor_fipe

      const final: Campos = { ...(atual ?? {}), ...campos }
      validar(final, erros, avisos)
      if (erros.length > 0) return json({ ok: false, erros, avisos }, 422)

      if (atual) {
        const { data, error } = await supabase
          .from('veiculos')
          .update(campos)
          .eq('id', atual.id)
          .select('id, status, placa')
          .single()
        if (error) throw error
        return json({ ok: true, acao: 'atualizado', veiculo: data, avisos })
      }

      const { data, error } = await supabase
        .from('veiculos')
        .insert({ ...campos, status: 'rascunho', exibir_no_site: false })
        .select('id, status, placa')
        .single()
      if (error) throw error
      return json({ ok: true, acao: 'criado', veiculo: data, avisos })
    }

    return json({ error: 'Ação desconhecida. Use "ler" ou "gravar"' }, 400)
  } catch (e) {
    const err = e as { code?: string; message?: string }
    // 23505 = placa repetida (veiculos_placa_normalizada_unica); P0001 = gatilho (ex.: fotos).
    if (err?.code === '23505')
      return json({ ok: false, erros: ['Já existe um carro com esta placa'] }, 409)
    if (err?.code === 'P0001')
      return json({ ok: false, erros: [err.message ?? 'Recusado pelo banco'] }, 422)
    console.error('[nina-estoque]', err?.code, err?.message)
    return json({ ok: false, erros: ['Erro ao acessar o estoque do site'] }, 500)
  }
})
