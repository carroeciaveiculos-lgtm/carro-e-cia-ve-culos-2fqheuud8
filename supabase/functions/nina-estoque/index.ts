import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { constantTimeEqual } from '../_shared/hmac-validator.ts'
import { gerarUrlEnvioR2 } from '../_shared/r2-url-envio.ts'
import { consultarPlaca, ErroConsultaPlaca } from '../_shared/consulta-placa.ts'
import { confirmarMapeamentoWebmotors, mapearVeiculoWebmotors } from '../_shared/wm-mapeamento.ts'
import {
  buscarMelhorVersaoParaModelo,
  confirmarMapeamentoNapista,
  garantirModelosDaMarca,
  mapearVeiculoNapista,
} from '../_shared/napista-mapeamento.ts'
import { ErroMapeamento } from '../_shared/erro-mapeamento.ts'
import { checarAtributosPortais } from '../_shared/catalogos-portais.ts'
import { versaoValeParaAno } from '../_shared/wm-versoes.ts'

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
// Bloco 6 da etapa 2 (01/12/2026) — publicar pela Nina, igual ao "Validar e
// Salvar" do admin. Pedido completo em docs/pedido-nina-estoque-bloco6.md.
// - `url_foto`: URL assinada de PUT no R2 do site (mesma regra do admin).
// - `consultar_placa`: cache primeiro; sem API_BRASIL_TOKEN dá 503 (nunca
//   dados simulados nem gravação no cache, ao contrário do painel).
// - `gravar` aceita também url_fipe e historico_fipe (em info_personalizadas).
// - `mapear`, `ler_mapeamento`, `opcoes_mapeamento`, `confirmar_mapeamento`:
//   mesmo código do painel (_shared/wm-mapeamento.ts e napista-mapeamento.ts).
// - `publicar`: confere as regras e o mapeamento confirmado por pessoa nas
//   duas plataformas; grava status='disponivel' + exibir_no_site=true e cria a
//   fila do Mercado Livre (o gatilho do ML só age no INSERT). Não mexe em
//   estoque_publicacoes da Webmotors/NaPista (isso segue na tela Portais).
// Nenhuma ação lê ou grava proprietario_*.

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
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp']
const PLATAFORMAS = ['webmotors', 'napista'] as const
type Plataforma = (typeof PLATAFORMAS)[number]
// Status de onde a ponte pode publicar. Carro vendido/devolvido/reservado não
// volta ao ar pela Nina (no admin, "Validar e Salvar" só libera rascunho).
const STATUS_PUBLICAVEIS = ['rascunho', 'disponivel']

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

/**
 * url_fipe e historico_fipe não são colunas: vão para info_personalizadas, como
 * o admin faz (VehicleFormModal, handleValidarESalvar). Tira os dois de
 * `entrada` e devolve o pedaço a juntar em info_personalizadas.
 */
function extrairInfoFipe(entrada: Campos, erros: string[]): Campos | null {
  if (!('url_fipe' in entrada) && !('historico_fipe' in entrada)) return null
  const info: Campos = {}
  if ('url_fipe' in entrada) {
    const url = entrada.url_fipe
    delete entrada.url_fipe
    if (url === null || url === '') info.url_fipe = null
    else if (typeof url !== 'string' || !/^https?:\/\//.test(url) || url.length > 500)
      erros.push('url_fipe precisa ser um endereço http(s) de até 500 caracteres')
    else info.url_fipe = url.trim()
  }
  if ('historico_fipe' in entrada) {
    const hist = entrada.historico_fipe
    delete entrada.historico_fipe
    if (hist === null) info.historico_fipe = []
    else if (
      !Array.isArray(hist) ||
      hist.length > 120 ||
      hist.some((p) => !p || typeof p !== 'object' || Array.isArray(p))
    )
      erros.push('historico_fipe precisa ser uma lista (até 120 itens) de { mes, valor }')
    else info.historico_fipe = hist
  }
  return info
}

type Candidato = { id: string; nome: string | null; score: number; anos?: number[] | null }

const candidatosWm = (lista: any[] | null): Candidato[] =>
  (lista || []).map((c) => ({
    id: c.codigo_wm,
    nome: c.nome_wm,
    score: c.score || 0,
    anos: c.anos_modelo ?? null,
  }))
const candidatosNapista = (lista: any[] | null): Candidato[] =>
  (lista || []).map((c) => ({ id: c.id, nome: c.nome, score: c.score || 0 }))

/**
 * Estado do mapeamento numa plataforma, com os nomes legíveis — os mesmos que
 * o MapeamentoCatalogoDialog do admin mostra. `sem_opcao` é a regra do botão
 * "Seguir sem a plataforma": marca não reconhecida, ou modelo/versão sem
 * nenhum candidato no catálogo dela.
 */
async function blocoMapeamento(supabase: any, id: string, plataforma: Plataforma) {
  let linha: any
  let marcaNome: string | null = null
  let modeloNome: string | null = null
  let versaoNome: string | null = null
  let candModelo: Candidato[]
  let candVersao: Candidato[]
  let marcaId: string | null
  let modeloId: string | null
  let versaoId: string | null

  if (plataforma === 'napista') {
    const { data, error } = await supabase
      .from('napista_mapeamento_veiculos')
      .select(
        'status_sincronizacao, confirmado_manualmente, erro_msg, napista_marca_id, napista_modelo_id, napista_version_id, candidatos_modelo, candidatos_versao',
      )
      .eq('veiculo_id', id)
      .maybeSingle()
    if (error) throw error
    if (!data) return null
    linha = data
    marcaId = data.napista_marca_id
    modeloId = data.napista_modelo_id
    versaoId = data.napista_version_id
    candModelo = candidatosNapista(data.candidatos_modelo)
    candVersao = candidatosNapista(data.candidatos_versao)
    const [marca, modelo, versao] = await Promise.all([
      marcaId
        ? supabase.from('napista_marcas').select('nome').eq('id', marcaId).maybeSingle()
        : null,
      modeloId
        ? supabase.from('napista_modelos').select('nome').eq('id', modeloId).maybeSingle()
        : null,
      versaoId
        ? supabase.from('napista_versoes').select('nome').eq('id', versaoId).maybeSingle()
        : null,
    ])
    marcaNome = marca?.data?.nome ?? null
    modeloNome = modelo?.data?.nome ?? null
    versaoNome = versao?.data?.nome ?? null
  } else {
    const { data, error } = await supabase
      .from('wm_mapeamento_veiculos')
      .select(
        'status_sincronizacao, confirmado_manualmente, erro_msg, codigo_marca_wm, codigo_modelo_wm, codigo_versao_wm, candidatos_modelo, candidatos_versao',
      )
      .eq('veiculo_id', id)
      .maybeSingle()
    if (error) throw error
    if (!data) return null
    linha = data
    marcaId = data.codigo_marca_wm
    modeloId = data.codigo_modelo_wm
    versaoId = data.codigo_versao_wm
    candModelo = candidatosWm(data.candidatos_modelo)
    candVersao = candidatosWm(data.candidatos_versao)
    const [marca, modelo, versao] = await Promise.all([
      marcaId
        ? supabase.from('wm_marcas').select('nome_wm').eq('codigo_wm', marcaId).maybeSingle()
        : null,
      modeloId
        ? supabase
            .from('wm_modelos')
            .select('nome_wm')
            .eq('codigo_wm', modeloId)
            .eq('codigo_marca_wm', marcaId ?? '')
            .maybeSingle()
        : null,
      versaoId
        ? supabase
            .from('wm_versoes')
            .select('nome_wm')
            .eq('codigo_wm', versaoId)
            .eq('codigo_modelo_wm', modeloId ?? '')
            .maybeSingle()
        : null,
    ])
    marcaNome = marca?.data?.nome_wm ?? null
    modeloNome = modelo?.data?.nome_wm ?? null
    versaoNome = versao?.data?.nome_wm ?? null
  }

  const mapeado = linha.status_sincronizacao === 'mapeado'
  // Mesma dedução do diálogo do admin: em qual etapa o mapeamento parou.
  const motivo = mapeado
    ? null
    : !marcaId
      ? 'marca'
      : !modeloId
        ? 'modelo'
        : !versaoId
          ? 'versao'
          : 'catalogo'
  const semOpcao =
    !mapeado &&
    (motivo === 'marca' ||
      (motivo === 'modelo' && candModelo.length === 0) ||
      (motivo === 'versao' && candVersao.length === 0))

  return {
    status_sincronizacao: linha.status_sincronizacao,
    confirmado_manualmente: !!linha.confirmado_manualmente,
    erro_msg: linha.erro_msg,
    motivo,
    sem_opcao: semOpcao,
    marca: { id: marcaId, nome: marcaNome },
    modelo: { id: modeloId, nome: modeloNome },
    versao: { id: versaoId, nome: versaoNome },
    candidatos_modelo: candModelo,
    candidatos_versao: candVersao,
  }
}

/** Saída de `ler_mapeamento` (e de `mapear`/`confirmar_mapeamento`). */
async function lerMapeamento(supabase: any, id: string) {
  const [veiculo, webmotors, napista] = await Promise.all([
    supabase.from('veiculos').select('requires_review, lugares').eq('id', id).maybeSingle(),
    blocoMapeamento(supabase, id, 'webmotors'),
    blocoMapeamento(supabase, id, 'napista'),
  ])
  if (veiculo.error) throw veiculo.error
  return {
    webmotors,
    napista,
    requires_review: veiculo.data?.requires_review ?? null,
    lugares: veiculo.data?.lugares ?? null,
  }
}

/** Mesma regra de ensureMLListings (src/services/plataformas.ts). */
async function garantirFilaML(supabase: any, id: string): Promise<'criada' | 'ja_existia'> {
  const { data: existente, error } = await supabase
    .from('ml_listings')
    .select('veiculo_id')
    .eq('veiculo_id', id)
    .limit(1)
  if (error) throw error
  if ((existente ?? []).length > 0) return 'ja_existia'
  const { error: insErro } = await supabase.from('ml_listings').insert({
    veiculo_id: id,
    status: 'pending_create',
    last_synced_at: new Date().toISOString(),
  })
  if (insErro) throw insErro
  return 'criada'
}

async function carroExiste(supabase: any, id: unknown): Promise<boolean> {
  if (typeof id !== 'string' || !id) return false
  const { data, error } = await supabase.from('veiculos').select('id').eq('id', id).maybeSingle()
  if (error) throw error
  return !!data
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
    nome_arquivo?: string
    content_type?: string
    forcar?: boolean
    plataforma?: string
    modelo_id?: string
    versao_id?: string
    sem_webmotors?: boolean
    sem_napista?: boolean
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
      const entrada: Campos = { ...corpo.campos }
      const infoFipe = extrairInfoFipe(entrada, erros)
      const campos = limparCampos(entrada, erros)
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
      // Como o admin: codigo_fipe, url_fipe e historico_fipe também em info_personalizadas.
      if (infoFipe) {
        const base = (atual?.info_personalizadas as Campos | null) ?? {}
        campos.info_personalizadas = {
          ...base,
          ...('codigo_fipe' in campos ? { codigo_fipe: campos.codigo_fipe } : {}),
          ...infoFipe,
        }
      }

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

    // ── url_foto: PUT assinado no R2 do site ───────────────────────────────
    if (corpo.acao === 'url_foto') {
      const nome = typeof corpo.nome_arquivo === 'string' ? corpo.nome_arquivo.trim() : ''
      const tipo = typeof corpo.content_type === 'string' ? corpo.content_type.trim() : ''
      if (!nome || nome.length > 200) {
        return json({ ok: false, erros: ['Envie nome_arquivo (até 200 caracteres)'] }, 400)
      }
      if (!TIPOS_FOTO.includes(tipo)) {
        return json(
          { ok: false, erros: [`content_type não aceito. Use: ${TIPOS_FOTO.join(', ')}`] },
          422,
        )
      }
      try {
        // Pasta `media`: a mesma das fotos que o admin envia (VehicleFormModal).
        const { uploadUrl, publicUrl } = await gerarUrlEnvioR2(nome, tipo, 'media')
        return json({ ok: true, url_envio: uploadUrl, url_publica: publicUrl })
      } catch (e) {
        console.error('[nina-estoque] url_foto', (e as Error)?.message)
        return json({ ok: false, erros: ['Envio de fotos indisponível no servidor do site'] }, 503)
      }
    }

    // ── consultar_placa: cache primeiro; sem token, erro (nunca simulação) ──
    if (corpo.acao === 'consultar_placa') {
      const placa = typeof corpo.placa === 'string' ? corpo.placa : ''
      if (!placaNormalizada(placa)) {
        return json({ ok: false, erros: ['Envie a placa'] }, 400)
      }
      try {
        const { data, cached } = await consultarPlaca(supabase, placa, {
          permitirSimulacao: false,
        })
        return json({ ok: true, cached, data })
      } catch (e) {
        if (e instanceof ErroConsultaPlaca) {
          const status = { entrada: 400, sem_token: 503, nao_encontrado: 404, falha_api: 502 }[
            e.tipo
          ]
          return json({ ok: false, erros: [e.message] }, status)
        }
        throw e
      }
    }

    // ── mapear: roda o automático da Webmotors e da NaPista ────────────────
    if (corpo.acao === 'mapear') {
      if (!(await carroExiste(supabase, corpo.id))) {
        return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)
      }
      const id = corpo.id as string
      const forcar = corpo.forcar === true
      const [wm, np] = await Promise.allSettled([
        mapearVeiculoWebmotors(supabase, id, forcar),
        mapearVeiculoNapista(supabase, { veiculo_id: id, force: forcar }),
      ])
      const avisos: string[] = []
      if (wm.status === 'rejected')
        avisos.push(`Webmotors: ${(wm.reason as Error)?.message ?? 'falha no mapeamento'}`)
      if (np.status === 'rejected')
        avisos.push(`NaPista: ${(np.reason as Error)?.message ?? 'falha no mapeamento'}`)
      if (wm.status === 'rejected' && np.status === 'rejected') {
        return json({ ok: false, erros: avisos }, 502)
      }
      return json({ ok: true, ...(await lerMapeamento(supabase, id)), avisos })
    }

    // ── ler_mapeamento ─────────────────────────────────────────────────────
    if (corpo.acao === 'ler_mapeamento') {
      if (!(await carroExiste(supabase, corpo.id))) {
        return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)
      }
      return json({ ok: true, ...(await lerMapeamento(supabase, corpo.id as string)) })
    }

    // ── opcoes_mapeamento: a lista do "Trocar" ──────────────────────────────
    if (corpo.acao === 'opcoes_mapeamento') {
      const plataforma = corpo.plataforma as Plataforma
      if (!PLATAFORMAS.includes(plataforma)) {
        return json({ ok: false, erros: ['plataforma precisa ser webmotors ou napista'] }, 400)
      }
      const { data: veiculo, error: vErro } = await supabase
        .from('veiculos')
        .select('id, modelo, versao, ano_modelo')
        .eq('id', corpo.id ?? '')
        .maybeSingle()
      if (vErro) throw vErro
      if (!veiculo) return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)
      const modeloId =
        typeof corpo.modelo_id === 'string' && corpo.modelo_id ? corpo.modelo_id : null
      const marcaNaoReconhecida = json(
        {
          ok: false,
          erros: [
            'A marca deste carro ainda não foi reconhecida pela plataforma. Rode "mapear" primeiro.',
          ],
        },
        422,
      )

      if (plataforma === 'webmotors') {
        const { data: map } = await supabase
          .from('wm_mapeamento_veiculos')
          .select('codigo_marca_wm, ano_modelo_override_wm')
          .eq('veiculo_id', veiculo.id)
          .maybeSingle()
        if (!map?.codigo_marca_wm) return marcaNaoReconhecida
        if (!modeloId) {
          const { data, error } = await supabase
            .from('wm_modelos')
            .select('codigo_wm, nome_wm')
            .eq('codigo_marca_wm', map.codigo_marca_wm)
            .order('nome_wm')
            .limit(500)
          if (error) throw error
          return json({
            ok: true,
            etapa: 'modelo',
            itens: (data ?? []).map((m: any) => ({ id: m.codigo_wm, nome: m.nome_wm })),
          })
        }
        const ano = map.ano_modelo_override_wm ?? veiculo.ano_modelo
        const { data, error } = await supabase
          .from('wm_versoes')
          .select('codigo_wm, nome_wm, anos_modelo')
          .eq('codigo_modelo_wm', modeloId)
          .order('nome_wm')
          .limit(500)
        if (error) throw error
        // Só as versões que valem para o ano do carro (versão sem anos conhecidos não é excluída).
        const itens = (data ?? [])
          .filter((v: any) => versaoValeParaAno({ anos_modelo: v.anos_modelo }, ano))
          .map((v: any) => ({ id: v.codigo_wm, nome: v.nome_wm, anos: v.anos_modelo ?? null }))
        return json({ ok: true, etapa: 'versao', ano, itens })
      }

      // NaPista
      const { data: map } = await supabase
        .from('napista_mapeamento_veiculos')
        .select('napista_marca_id')
        .eq('veiculo_id', veiculo.id)
        .maybeSingle()
      if (!map?.napista_marca_id) return marcaNaoReconhecida
      if (!modeloId) {
        const carregar = async () => {
          const { data, error } = await supabase
            .from('napista_modelos')
            .select('id, nome')
            .eq('marca_id', map.napista_marca_id)
            .order('nome')
            .limit(500)
          if (error) throw error
          return (data ?? []).map((m: any) => ({ id: m.id, nome: m.nome }))
        }
        let itens = await carregar()
        if (itens.length === 0) {
          // Catálogo da marca vazio no cache: baixa da NaPista (como o "Trocar" do admin).
          await garantirModelosDaMarca(supabase, map.napista_marca_id, true)
          itens = await carregar()
        }
        return json({ ok: true, etapa: 'modelo', itens })
      }
      const ano = Number(veiculo.ano_modelo) || null
      const texto = [veiculo.modelo, veiculo.versao].filter(Boolean).join(' ')
      const { versoesComScore, usouFallbackAno } = await buscarMelhorVersaoParaModelo(
        supabase,
        modeloId,
        map.napista_marca_id,
        ano,
        texto,
      )
      // Sem versão do ano do carro, a NaPista só oferece aproximações de outros
      // anos (o admin também mostra, marcadas com o ano) — `outro_ano: true`.
      return json({
        ok: true,
        etapa: 'versao',
        ano,
        outro_ano: usouFallbackAno,
        itens: versoesComScore.map((v: any) => ({ id: v.id, nome: v.nome })),
      })
    }

    // ── confirmar_mapeamento ───────────────────────────────────────────────
    if (corpo.acao === 'confirmar_mapeamento') {
      const plataforma = corpo.plataforma as Plataforma
      if (!PLATAFORMAS.includes(plataforma)) {
        return json({ ok: false, erros: ['plataforma precisa ser webmotors ou napista'] }, 400)
      }
      if (!(await carroExiste(supabase, corpo.id))) {
        return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)
      }
      const id = corpo.id as string
      const modeloId =
        typeof corpo.modelo_id === 'string' && corpo.modelo_id ? corpo.modelo_id : null
      const versaoId =
        typeof corpo.versao_id === 'string' && corpo.versao_id ? corpo.versao_id : null

      // A ponte confere o que a tela do admin garante pela própria lista: o
      // modelo é da marca reconhecida e a versão é do modelo. Sem ids, vale o
      // que está mapeado (é o "Está certo" do admin, que manda os ids atuais).
      // Confirmar exige modelo e versão, salvo quando o catálogo não tem
      // nenhuma versão para o modelo (como no admin). Na NaPista isso também
      // evita o remapeamento automático do admin, que refaz a escolha a partir
      // do texto.
      const tabMap =
        plataforma === 'webmotors' ? 'wm_mapeamento_veiculos' : 'napista_mapeamento_veiculos'
      const { data: map } = await supabase
        .from(tabMap)
        .select(
          plataforma === 'webmotors'
            ? 'marca:codigo_marca_wm, modelo:codigo_modelo_wm, versao:codigo_versao_wm'
            : 'marca:napista_marca_id, modelo:napista_modelo_id, versao:napista_version_id',
        )
        .eq('veiculo_id', id)
        .maybeSingle()
      if (!map) {
        return json(
          {
            ok: false,
            erros: ['Este carro ainda não foi mapeado nesta plataforma. Rode "mapear" primeiro.'],
          },
          404,
        )
      }
      const modeloFinal: string | null = modeloId ?? map.modelo ?? null
      // Modelo novo escolhido: a versão antiga não vale mais para ele.
      const versaoFinal: string | null = versaoId ?? (modeloId ? null : (map.versao ?? null))
      if (!modeloFinal) {
        return json(
          { ok: false, erros: ['Escolha o modelo (use opcoes_mapeamento sem modelo_id)'] },
          422,
        )
      }
      if (modeloId) {
        const { data: m } =
          plataforma === 'webmotors'
            ? await supabase
                .from('wm_modelos')
                .select('codigo_wm')
                .eq('codigo_wm', modeloId)
                .eq('codigo_marca_wm', map.marca ?? '')
                .maybeSingle()
            : await supabase
                .from('napista_modelos')
                .select('id')
                .eq('id', modeloId)
                .eq('marca_id', map.marca ?? '')
                .maybeSingle()
        if (!m) {
          return json(
            { ok: false, erros: ['modelo_id não pertence à marca deste carro nesta plataforma'] },
            422,
          )
        }
      }
      if (versaoFinal) {
        const { data: v } =
          plataforma === 'webmotors'
            ? await supabase
                .from('wm_versoes')
                .select('codigo_wm')
                .eq('codigo_wm', versaoFinal)
                .eq('codigo_modelo_wm', modeloFinal)
                .maybeSingle()
            : await supabase
                .from('napista_versoes')
                .select('id')
                .eq('id', versaoFinal)
                .eq('modelo_id', modeloFinal)
                .maybeSingle()
        if (!v) {
          return json({ ok: false, erros: ['A versão não pertence ao modelo escolhido'] }, 422)
        }
      } else {
        const { count } =
          plataforma === 'webmotors'
            ? await supabase
                .from('wm_versoes')
                .select('codigo_wm', { count: 'exact', head: true })
                .eq('codigo_modelo_wm', modeloFinal)
            : await supabase
                .from('napista_versoes')
                .select('id', { count: 'exact', head: true })
                .eq('modelo_id', modeloFinal)
        if ((count ?? 0) > 0) {
          return json(
            {
              ok: false,
              erros: ['Escolha também a versão (use opcoes_mapeamento com o modelo_id)'],
            },
            422,
          )
        }
      }

      try {
        if (plataforma === 'webmotors') {
          await confirmarMapeamentoWebmotors(
            supabase,
            {
              veiculo_id: id,
              codigo_modelo_wm: modeloFinal,
              codigo_versao_wm: versaoFinal ?? undefined,
              forcar: corpo.forcar === true,
            },
            { checarNapista: true },
          )
        } else {
          await confirmarMapeamentoNapista(supabase, {
            veiculo_id: id,
            napista_modelo_id: modeloFinal,
            napista_version_id: versaoFinal ?? undefined,
          })
        }
      } catch (e) {
        if (e instanceof ErroMapeamento) {
          return json({ ok: false, erros: [e.message] }, e.tipo === 'nao_encontrado' ? 404 : 422)
        }
        throw e
      }
      return json({ ok: true, ...(await lerMapeamento(supabase, id)) })
    }

    // ── publicar: igual ao "Validar e Salvar" do admin ──────────────────────
    if (corpo.acao === 'publicar') {
      if (typeof corpo.id !== 'string' || !corpo.id) {
        return json({ ok: false, erros: ['Envie o id do carro'] }, 400)
      }
      const { data: carro, error: cErro } = await supabase
        .from('veiculos')
        .select(
          'id, status, exibir_no_site, marca, modelo, categoria, ano_fabricacao, ano_modelo, cor, combustivel, cambio, direcao, ml_listing_type, preco_venda, valor_fipe, quilometragem, is_zero_km, fotos, lugares, descricao_webmotors',
        )
        .eq('id', corpo.id)
        .maybeSingle()
      if (cErro) throw cErro
      if (!carro) return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)

      const pendencias: string[] = []
      const avisos: string[] = []

      if (!STATUS_PUBLICAVEIS.includes(carro.status)) {
        pendencias.push(
          `Carro com status "${carro.status}" não é publicado pela ponte (só rascunho)`,
        )
      }

      // 1) As mesmas regras de `gravar`, aplicadas ao carro como está no banco.
      validar(carro, pendencias, avisos)
      const listas: Campos = {}
      for (const campo of [
        'cor',
        'combustivel',
        'cambio',
        'direcao',
        'categoria',
        'ml_listing_type',
      ]) {
        if (typeof carro[campo] === 'string' && carro[campo]) listas[campo] = carro[campo]
      }
      normalizarListas(listas, pendencias)

      // 2) As do admin que `gravar` não tem: câmbio obrigatório e cor/câmbio/
      //    combustível existentes nos catálogos da Webmotors e da NaPista.
      pendencias.push(
        ...(await checarAtributosPortais(supabase, {
          cor: carro.cor,
          cambio: carro.cambio,
          combustivel: carro.combustivel,
        })),
      )

      // 3) Mapeamento confirmado por uma pessoa nas duas plataformas.
      const mapa = await lerMapeamento(supabase, carro.id)
      const nomes: Record<Plataforma, string> = { webmotors: 'Webmotors', napista: 'NaPista' }
      const semPedido: Record<Plataforma, boolean> = {
        webmotors: corpo.sem_webmotors === true,
        napista: corpo.sem_napista === true,
      }
      for (const p of PLATAFORMAS) {
        const b = mapa[p]
        const nome = nomes[p]
        if (b?.status_sincronizacao === 'excluido_manualmente') {
          avisos.push(`${nome}: carro excluído manualmente desta plataforma (segue fora dela)`)
          continue
        }
        if (semPedido[p]) {
          // "Seguir sem a plataforma": só quando ela não tem opção nenhuma.
          if (b?.sem_opcao) {
            avisos.push(`${nome}: publicado sem esta plataforma (catálogo dela não tem este carro)`)
          } else {
            pendencias.push(
              `${nome}: "sem_${p}" só vale quando a plataforma não tem nenhum candidato para o carro`,
            )
          }
          continue
        }
        if (!b) {
          pendencias.push(`${nome}: carro ainda não mapeado (rode "mapear")`)
        } else if (b.status_sincronizacao !== 'mapeado') {
          pendencias.push(
            `${nome}: mapeamento pendente${b.erro_msg ? ` — ${b.erro_msg}` : ''} (resolva com confirmar_mapeamento)`,
          )
        } else if (!b.confirmado_manualmente) {
          pendencias.push(
            `${nome}: mapeamento automático ainda não confirmado por uma pessoa (use confirmar_mapeamento)`,
          )
        }
      }

      const veiculoSaida = {
        id: carro.id,
        status: carro.status,
        exibir_no_site: carro.exibir_no_site,
      }
      if (pendencias.length > 0) {
        return json(
          { ok: false, erros: pendencias, pendencias, avisos, veiculo: veiculoSaida },
          422,
        )
      }

      let publicado = veiculoSaida
      if (carro.status === 'disponivel' && carro.exibir_no_site === true) {
        avisos.push('O carro já estava publicado')
      } else {
        // status e exibir_no_site no mesmo update. O filtro pelo status lido
        // evita publicar um carro que mudou de status no meio do caminho.
        const { data, error } = await supabase
          .from('veiculos')
          .update({ status: 'disponivel', exibir_no_site: true })
          .eq('id', carro.id)
          .eq('status', carro.status)
          .select('id, status, exibir_no_site')
          .maybeSingle()
        if (error) throw error
        if (!data) {
          return json(
            {
              ok: false,
              erros: ['O carro mudou de status durante a publicação; leia de novo e repita'],
            },
            409,
          )
        }
        publicado = data
      }

      // Fila do Mercado Livre: o gatilho só cria no INSERT com exibir_no_site=true,
      // e a ponte cria o carro com false.
      try {
        const fila = await garantirFilaML(supabase, carro.id)
        if (fila === 'criada') avisos.push('Mercado Livre: carro entrou na fila de publicação')
      } catch (e) {
        console.error('[nina-estoque] fila ML', (e as Error)?.message)
        avisos.push(
          'Mercado Livre: não consegui criar a fila de publicação; avise o suporte do site',
        )
      }

      return json({ ok: true, veiculo: publicado, pendencias: [], avisos })
    }

    return json(
      {
        error:
          'Ação desconhecida. Use: ler, gravar, url_foto, consultar_placa, mapear, ler_mapeamento, opcoes_mapeamento, confirmar_mapeamento, publicar',
      },
      400,
    )
  } catch (e) {
    const err = e as { code?: string; message?: string }
    // 23505 = placa repetida (veiculos_placa_normalizada_unica); P0001 = gatilho (ex.: fotos).
    if (err?.code === '23505')
      return json({ ok: false, erros: ['Já existe um carro com esta placa'] }, 409)
    if (err?.code === 'P0001')
      return json({ ok: false, erros: [err.message ?? 'Recusado pelo banco'] }, 422)
    // 22P02 = id que não é um UUID válido: para quem chama, é carro não encontrado.
    if (err?.code === '22P02')
      return json({ ok: false, erros: ['Carro não encontrado pelo id'] }, 404)
    console.error('[nina-estoque]', err?.code, err?.message)
    return json({ ok: false, erros: ['Erro ao acessar o estoque do site'] }, 500)
  }
})
