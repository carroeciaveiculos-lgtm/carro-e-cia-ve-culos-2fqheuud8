import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'
import {
  AVISOS_GERAIS,
  acharMarca,
  equivalenciaOlx,
  montarAnuncio,
  normalizar,
  traduzirStatusOlx,
  type ItemCatalogo,
  type VeiculoOlx,
} from './montar.ts'
import { montarSituacao, type AnuncioOlx, type DestaqueOlx } from './situacao.ts'
import {
  MAX_RETIRADAS,
  MAX_TENTATIVAS_24H,
  STATUS_FORA_DO_ESTOQUE,
  decidirRetirada,
  type LinhaRetirada,
} from './retirada.ts'

// Sincronização do estoque com a OLX (Autos). Ver docs/olx-integracao.md.
//
// Ações:
//   ensaio            monta e valida SEM enviar nada (não lê o token, não grava)  {veiculo_ids?, checar_fotos?}
//   saldo             lê plano e vagas na OLX (somente leitura)
//   situacao          lista na OLX os anúncios da conta e quais estão em destaque (somente leitura,
//                     não grava nada); é o que os cartões de veículo em Portais mostram
//   status            consulta o status das importações e atualiza olx_anuncios (leitura na OLX)
//   conferencia_diaria  (cron diário) status + conta carros fora do estoque ainda anunciados;
//                     grava sync_log e integracao_batimentos. Não muda nada na OLX.
//   retirada_automatica (cron a cada 10 min, só chamada interna) MUDA a OLX: retira o anúncio de
//                     carro vendido, devolvido ou excluído. Travas em retirada.ts.
//   publicar | remover  MUDAM a OLX: exigem confirmar:true e veiculo_ids explícitos (máx. 5 por envio
//                     na fase de teste); publicar só envia o que passou no ensaio e confere as vagas
// Plano da loja: Plus Empresa, 30 anúncios (LIMITE_PLANO). Ordem do lote: mais novo no estoque primeiro.
//
// Autenticação (verify_jwt = false no config.toml, validado aqui dentro, padrão do projeto):
//   • chamada interna: header x-internal-secret; ou
//   • painel: sessão de usuário com nível admin_master ou gerente.

type Admin = ReturnType<typeof createClient>
// Plano Plus Empresa da loja (informado pela Adriana em 09/12/2026): 30 anúncios básicos.
const LIMITE_PLANO = 30
// Fase de teste: o envio real só aceita poucos veículos por chamada, sempre com IDs explícitos.
const MAX_POR_ENVIO = 5
// Pode estar no ar: aceito, enviado, ou recusado/erro numa edição ou retirada de anúncio que já existia.
const FILTRO_PODE_ESTAR_NO_AR =
  'status.in.(aceito,enviado),and(status.in.(recusado,erro),list_id.not.is.null)'

const idsDe = (body: { veiculo_ids?: unknown }): string[] =>
  Array.isArray(body?.veiculo_ids)
    ? body.veiculo_ids.filter((x: unknown) => typeof x === 'string' && UUID.test(x)).slice(0, 50)
    : []

const NIVEIS_PERMITIDOS = ['admin_master', 'gerente']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LIMITE_FOTO_BYTES = 5 * 1024 * 1024
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/gif']

const COLUNAS_VEICULO =
  'id, status, marca, modelo, versao, ano_modelo, ano_fabricacao, cor, quilometragem, cambio, combustivel, portas, placa, preco_venda, preco_classificados, descricao, fotos, elegivel_portais, em_preparacao, requires_review, is_consignado'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

// HEAD em cada foto: acessível, tipo e tamanho. Só quando pedido (são centenas de chamadas).
async function conferirFotos(urls: string[]): Promise<string[]> {
  // Em paralelo: 20 fotos em fila levavam ~30 s por carro e estourariam o tempo da function em lote.
  const resultados = await Promise.all(
    urls.slice(0, 20).map(async (url): Promise<string[]> => {
      try {
        const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) })
        if (!res.ok) return [`Foto inacessível (HTTP ${res.status}): ${url}`]
        const p: string[] = []
        const tipo = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
        const bytes = Number(res.headers.get('content-length') ?? '0')
        if (tipo && !TIPOS_FOTO.includes(tipo))
          p.push(`Foto em formato não aceito (${tipo}): ${url}`)
        if (bytes > LIMITE_FOTO_BYTES)
          p.push(`Foto acima de 5 MB (${(bytes / 1048576).toFixed(1)} MB): ${url}`)
        return p
      } catch {
        return [`Foto não respondeu a tempo: ${url}`]
      }
    }),
  )
  return resultados.flat()
}

// Monta (e valida) os anúncios de uma lista de veículos, ou de todos os disponíveis (mais novos
// primeiro). É o MESMO código para o ensaio e para o envio: o que se ensaia é o que se envia.
async function montarLote(admin: Admin, ids: string[], checarFotos: boolean) {
  // ── Veículos: os informados, ou todos os disponíveis ──
  let consulta = admin
    .from('veiculos')
    .select(COLUNAS_VEICULO)
    .order('entrada_estoque_em', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(100)
  consulta = ids.length ? consulta.in('id', ids) : consulta.eq('status', 'disponivel')
  const { data: veiculos, error: erroVeiculos } = await consulta
  if (erroVeiculos) throw new Error(`veiculos: ${erroVeiculos.message}`)

  // ── Ligação já existente (id curto do anúncio) e catálogo da OLX ──
  const { data: ligacoes } = await admin
    .from('olx_anuncios')
    .select('veiculo_id, id')
    .in(
      'veiculo_id',
      (veiculos ?? []).map((v: { id: string }) => v.id),
    )
  const idCurtoPorVeiculo = new Map<string, number>(
    (ligacoes ?? []).map((l: { veiculo_id: string; id: number }) => [l.veiculo_id, l.id]),
  )

  const { data: marcasDb } = await admin
    .from('olx_catalogo')
    .select('tipo, id_olx, id_pai, nome')
    .eq('tipo', 'marca')
  const marcas = (marcasDb ?? []) as ItemCatalogo[]
  const cacheModelos = new Map<string, ItemCatalogo[]>()
  const cacheVersoes = new Map<string, ItemCatalogo[]>()
  const filhos = async (
    tipo: 'modelo' | 'versao',
    pai: string,
    cache: Map<string, ItemCatalogo[]>,
  ) => {
    if (!cache.has(pai)) {
      const { data } = await admin
        .from('olx_catalogo')
        .select('tipo, id_olx, id_pai, nome')
        .eq('tipo', tipo)
        .eq('id_pai', pai)
      cache.set(pai, (data ?? []) as ItemCatalogo[])
    }
    return cache.get(pai)!
  }

  const resultados = []
  for (const v of (veiculos ?? []) as VeiculoOlx[]) {
    const marca = acharMarca(v.marca, marcas)
    const modelos = marca ? await filhos('modelo', marca.id_olx, cacheModelos) : []
    const modelo = modelos.find((m) => normalizar(m.nome) === normalizar(equivalenciaOlx(v).modelo))
    const versoes = modelo
      ? await filhos('versao', `${marca!.id_olx}/${modelo.id_olx}`, cacheVersoes)
      : []

    const r = montarAnuncio(v, {
      idCurto: idCurtoPorVeiculo.get(v.id) ?? null,
      marcas,
      modelos,
      versoes,
    })
    if (checarFotos) {
      const falhas = await conferirFotos(r.anuncio.images as string[])
      if (falhas.length) {
        r.problemas.push(...falhas)
        r.ok = false
      }
    }
    resultados.push({
      veiculo_id: v.id,
      posicao: resultados.length + 1,
      dentro_do_limite: resultados.length + 1 <= LIMITE_PLANO,
      titulo: [v.marca, v.modelo, v.versao, v.ano_modelo].filter(Boolean).join(' '),
      ok: r.ok,
      problemas: r.problemas,
      avisos: r.avisos,
      sugestoes_versao: r.sugestoes_versao,
      anuncio: r.anuncio,
    })
  }
  return { resultados, marcas }
}

// ── Ações que falam com a OLX usando o token: saldo, publicar, status, remover ──────────────
const OLX = 'https://apps.olx.com.br/autoupload'
const UA = 'Mozilla/5.0 (compatible; CarroECiaSync/1.0)'

// id da OLX em plataformas (o painel lê o sync_log por plataforma_id). Guardado por execução.
let idPlataformaOlx: string | null | undefined
async function plataformaOlx(admin: Admin): Promise<string | null> {
  if (idPlataformaOlx !== undefined) return idPlataformaOlx
  const { data } = await admin.from('plataformas').select('id').eq('slug', 'olx').maybeSingle()
  idPlataformaOlx = (data?.id as string | undefined) ?? null
  return idPlataformaOlx
}

// 15/12/2026: além do logs_integracao, anota no sync_log (o registro que o painel inicial e a
// tela Portais leem). Antes a OLX trabalhava e o painel mostrava "parada" desde julho.
const registrar = async (
  admin: Admin,
  veiculo_id: string | null,
  status: 'sucesso' | 'error',
  dados: Record<string, unknown>,
) => {
  await admin
    .from('logs_integracao')
    .insert({ veiculo_id, portal: 'olx_sync', status, payload_erro: dados })
  const plataforma_id = await plataformaOlx(admin)
  if (!plataforma_id) return
  const etapa = String(dados.etapa ?? 'olx')
  const erro = dados.erro ?? dados.statusMessage ?? null
  await admin.from('sync_log').insert({
    plataforma_id,
    veiculo_id,
    acao: etapa,
    status: status === 'sucesso' ? 'success' : 'erro',
    mensagem:
      status === 'sucesso'
        ? `OLX ${etapa}${dados.olx ? `: ${dados.olx}` : ''}`
        : `OLX ${etapa}: ${String(erro ?? 'erro').slice(0, 300)}`,
    metadata: { origem: 'olx-sync', olx: dados.olx ?? null, list_id: dados.list_id ?? null },
  })
}

// Batimento da conferência diária (ver migration 20261215213000). Sem dado de cliente.
async function baterPontoOlx(admin: Admin, ok: boolean, detalhe: string | null) {
  const plataforma_id = await plataformaOlx(admin)
  if (!plataforma_id) return
  await admin.from('integracao_batimentos').upsert({
    plataforma_id,
    ultima_execucao: new Date().toISOString(),
    resultado: ok ? 'ok' : 'erro',
    detalhe: detalhe ? detalhe.slice(0, 300) : null,
    intervalo_esperado_min: 1440,
  })
}

// ── Conferência diária (cron 09:00 de Brasília, autorizada pela Dryka em 15/12/2026) ──
// 1) consulta na OLX o status dos anúncios ainda pendentes/enviados (mesma ação "status");
// 2) conta carros que saíram do estoque e continuam anunciados na OLX. NÃO remove nada: quem
//    retira é a retirada_automatica; o que aparece aqui é o que ela não conseguiu retirar;
// 3) grava um resumo no sync_log e o batimento.
async function conferenciaDiaria(admin: Admin): Promise<Response> {
  // 15/12/2026 (autorizado pela Dryka): a consulta de status só chama a OLX quando há anúncio
  // pendente, então um token vencido passava despercebido. Agora a conferência sempre faz uma
  // leitura simples (saldo do plano, GET /balance) para testar o acesso. Não publica nem remove nada.
  const respSaldo = await acaoOlx(admin, { action: 'saldo' })
  const saldo = (await respSaldo.json().catch(() => ({}))) as {
    reconectar?: boolean
    http?: number
    erro?: string | null
    error?: string
  }
  const acessoVencido = saldo.reconectar === true
  const naoConectada = respSaldo.status === 409
  const acessoInstavel =
    !acessoVencido && !naoConectada && (saldo.http ?? 200) >= 400 ? `HTTP ${saldo.http}` : null

  const respStatus = await acaoOlx(admin, { action: 'status' })
  const st = (await respStatus.json().catch(() => ({}))) as {
    ok?: boolean
    reconectar?: boolean
    error?: string
    veiculos?: unknown[]
  }
  const consultou = respStatus.ok && st.ok === true

  const { data: anunciados } = await admin
    .from('olx_anuncios')
    .select('veiculo_id')
    .or(FILTRO_PODE_ESTAR_NO_AR)
  const ids = (anunciados ?? []).map((a) => a.veiculo_id as string)
  let foraDoEstoque: string[] = []
  if (ids.length) {
    const { data: veics } = await admin
      .from('veiculos')
      .select('id, status')
      .in('id', ids)
      .neq('status', 'disponivel')
    foraDoEstoque = (veics ?? []).map((v) => v.id as string)
  }

  const problema = acessoVencido
    ? 'O acesso à OLX venceu (a OLX recusou o token). Reconecte a OLX em /admin/portais.'
    : naoConectada
      ? 'A OLX não está conectada. Conecte em /admin/portais.'
      : acessoInstavel
        ? `A OLX respondeu com erro ao testar o acesso (${acessoInstavel}).`
        : !consultou
          ? st.reconectar
            ? 'A OLX recusou o token: reconecte a OLX em /admin/portais.'
            : `Não consegui consultar a OLX: ${st.error ?? `HTTP ${respStatus.status}`}`
          : null
  const plataforma_id = await plataformaOlx(admin)
  if (plataforma_id) {
    await admin.from('sync_log').insert({
      plataforma_id,
      veiculo_id: null,
      acao: 'conferencia_diaria',
      status: problema ? 'erro' : foraDoEstoque.length ? 'warning' : 'success',
      mensagem:
        problema ??
        (foraDoEstoque.length
          ? `${foraDoEstoque.length} carro(s) fora do estoque ainda anunciado(s) na OLX. Confira no painel da OLX.`
          : `Conferência diária ok: ${ids.length} anúncio(s) na OLX, todos de carros disponíveis.`),
      metadata: {
        origem: 'olx-sync',
        anuncios: ids.length,
        consultados: st.veiculos?.length ?? 0,
        fora_do_estoque: foraDoEstoque,
        acesso_testado: true,
        acesso_vencido: acessoVencido,
      },
    })
  }
  await baterPontoOlx(admin, !problema, problema)
  return json({
    ok: !problema,
    anuncios: ids.length,
    consultados: st.veiculos?.length ?? 0,
    fora_do_estoque: foraDoEstoque.length,
    acesso_vencido: acessoVencido,
    problema,
  })
}

// Aviso no sync_log no máximo 1 vez por dia (o robô roda a cada 10 min e encheria o registro).
async function avisarUmaVezPorDia(admin: Admin, motivo: string, mensagem: string) {
  const plataforma_id = await plataformaOlx(admin)
  if (!plataforma_id) return
  const acao = `retirada_automatica_${motivo}`
  const { data: recente } = await admin
    .from('sync_log')
    .select('id')
    .eq('plataforma_id', plataforma_id)
    .eq('acao', acao)
    .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    .limit(1)
  if (recente?.length) return
  await admin.from('sync_log').insert({
    plataforma_id,
    veiculo_id: null,
    acao,
    status: 'erro',
    mensagem,
    metadata: { origem: 'olx-sync' },
  })
}

// ── Retirada automática (cron a cada 10 min) ──
// Qualquer falha de leitura interrompe sem retirar nada: a próxima rodada tenta de novo.
async function retiradaAutomatica(admin: Admin): Promise<Response> {
  const lerForaDoEstoque = async (): Promise<LinhaRetirada[]> => {
    const { data: anuncios, error } = await admin
      .from('olx_anuncios')
      .select('veiculo_id, status, import_token_em')
      .or(FILTRO_PODE_ESTAR_NO_AR)
    if (error) throw new Error(`olx_anuncios: ${error.message}`)
    const linhas = (anuncios ?? []) as LinhaRetirada[]
    if (!linhas.length) return []
    const { data: veics, error: erroVeics } = await admin
      .from('veiculos')
      .select('id')
      .in(
        'id',
        linhas.map((l) => l.veiculo_id),
      )
      .in('status', STATUS_FORA_DO_ESTOQUE)
    if (erroVeics) throw new Error(`veiculos: ${erroVeics.message}`)
    const fora = new Set((veics ?? []).map((v) => v.id as string))
    return linhas.filter((l) => fora.has(l.veiculo_id))
  }

  let linhas = await lerForaDoEstoque()
  if (!linhas.length) return json({ ok: true, retirados: 0 })

  // Atualiza o que já foi enviado (retirada da rodada anterior ou publicação ainda em andamento).
  const enviados = linhas.filter((l) => l.status === 'enviado').map((l) => l.veiculo_id)
  if (enviados.length) {
    await acaoOlx(admin, { action: 'status', veiculo_ids: enviados })
    linhas = await lerForaDoEstoque()
    if (!linhas.length) return json({ ok: true, retirados: 0 })
  }

  const { data: envios, error: erroEnvios } = await admin
    .from('sync_log')
    .select('veiculo_id')
    .eq('acao', 'remover')
    .contains('metadata', { origem: 'olx-sync' })
    .in(
      'veiculo_id',
      linhas.map((l) => l.veiculo_id),
    )
    .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
  if (erroEnvios) throw new Error(`sync_log: ${erroEnvios.message}`)
  const tentativas = new Map<string, number>()
  for (const e of envios ?? []) {
    const id = e.veiculo_id as string
    tentativas.set(id, (tentativas.get(id) ?? 0) + 1)
  }

  const d = decidirRetirada(linhas, tentativas, Date.now())
  if (d.freio) {
    await avisarUmaVezPorDia(
      admin,
      'freio',
      `${linhas.length} carros saíram do estoque e seguem na OLX. Mais de ${MAX_RETIRADAS} de uma vez pode ser engano: nada foi retirado. Confira o estoque.`,
    )
    return json({ ok: false, freio: true, fora_do_estoque: linhas.length, retirados: 0 })
  }
  if (d.esgotados.length)
    await avisarUmaVezPorDia(
      admin,
      'esgotada',
      `${d.esgotados.length} anúncio(s) não saíram da OLX depois de ${MAX_TENTATIVAS_24H} tentativas em 24 horas. Retire no painel da OLX.`,
    )
  const resumo = { aguardando: d.aguardando.length, esgotados: d.esgotados.length }
  if (!d.retirar.length) return json({ ok: true, retirados: 0, ...resumo })

  try {
    const resp = await acaoOlx(admin, {
      action: 'remover',
      confirmar: true,
      veiculo_ids: d.retirar,
    })
    const r = (await resp.json().catch(() => ({}))) as { ok?: boolean; reconectar?: boolean }
    if (r.reconectar || resp.status === 409)
      await avisarUmaVezPorDia(
        admin,
        'acesso',
        'A OLX recusou o acesso e a retirada automática parou. Reconecte a OLX em /admin/portais.',
      )
    return json({ ok: r.ok === true, retirados: r.ok === true ? d.retirar.length : 0, ...resumo })
  } catch (e) {
    // Sem resposta da OLX: conta como tentativa, para não insistir sem limite.
    const erro = e instanceof Error ? e.message : 'sem resposta da OLX'
    for (const id of d.retirar) await registrar(admin, id, 'error', { etapa: 'remover', erro })
    return json({ ok: false, retirados: 0, ...resumo })
  }
}

const reconectar = () =>
  json({
    ok: false,
    reconectar: true,
    mensagem:
      'A OLX recusou o token (401). Reconecte a OLX em /admin/portais; a OLX não renova o token sozinha.',
  })

async function acaoOlx(admin: Admin, body: Record<string, unknown>): Promise<Response> {
  const { data: cred } = await admin
    .from('olx_credenciais')
    .select('access_token')
    .eq('id', 1)
    .maybeSingle()
  const token = cred?.access_token as string | undefined
  if (!token) return json({ error: 'OLX não conectada.' }, 409)

  const acao = String(body.action)
  const ids = idsDe(body as { veiculo_ids?: unknown })

  // ── Saldo e plano (leitura) ──
  if (acao === 'saldo') {
    const res = await fetch(`${OLX}/balance`, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': UA },
      signal: AbortSignal.timeout(20000),
    })
    if (res.status === 401) return reconectar()
    const j = await res.json().catch(() => ({}))
    return json({
      http: res.status,
      plano: j?.name ?? null,
      anuncios: j?.ads ?? null,
      destaques: j?.bumps ?? null,
      proxima_renovacao: j?.next_renew_date ?? null,
      erro: res.ok ? null : (j?.message ?? j?.reason ?? 'erro'),
    })
  }

  // ── Situação real de cada veículo (leitura; não grava nada) ──
  if (acao === 'situacao') {
    const ler = (url: string) =>
      fetch(url, {
        headers: { Authorization: `Bearer ${token}`, 'User-Agent': UA },
        signal: AbortSignal.timeout(20000),
      })
    const anuncios: AnuncioOlx[] = []
    let pagina: string | null = null
    // Até 10 páginas de 200. Lista incompleta viraria "não publicado" falso: melhor dar erro.
    for (let n = 0; ; n++) {
      if (n === 10) return json({ error: 'A lista de anúncios da OLX veio grande demais.' }, 502)
      const res = await ler(
        `${OLX}/v1/published${pagina ? `?page_token=${encodeURIComponent(pagina)}` : ''}`,
      )
      if (res.status === 401) return reconectar()
      const j = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(j?.data))
        return json({ error: `A OLX não devolveu a lista de anúncios (HTTP ${res.status}).` }, 502)
      anuncios.push(...j.data)
      pagina = j.next_token ?? null
      if (!pagina) break
    }

    const { data: ligacoes, error: erroLigacoes } = await admin
      .from('olx_anuncios')
      .select('id, veiculo_id, list_id')
    if (erroLigacoes) throw new Error(`olx_anuncios: ${erroLigacoes.message}`)

    // Destaques: até 10 anúncios por consulta. Falha aqui não derruba a situação dos anúncios.
    const noAr = anuncios
      .filter((a) => a.status === 'published' && a.list_id != null)
      .map((a) => String(a.list_id))
    const destaques = new Map<string, DestaqueOlx>()
    const consultados = new Set<string>()
    let destaques_erro: string | null = null
    for (let k = 0; k < noAr.length; k += 10) {
      const lote = noAr.slice(k, k + 10)
      const res = await ler(`${OLX}/v1/bump/ads?list_ids=${lote.join(',')}`)
      const j = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(j)) {
        destaques_erro = `HTTP ${res.status}`
        break
      }
      for (const d of j as DestaqueOlx[]) destaques.set(String(d.id), d)
      for (const id of lote) consultados.add(id)
    }
    return json({
      ok: true,
      publicados: noAr.length,
      destaques_erro,
      // Motivos devolvidos pela OLX por anúncio (sem dado de cliente): ajuda a diagnosticar.
      destaques_motivos: [...new Set([...destaques.values()].map((d) => d.reason).filter(Boolean))],
      ...montarSituacao(anuncios, ligacoes ?? [], destaques, consultados, Date.now()),
    })
  }

  // ── Consulta de status da importação (leitura) → atualiza olx_anuncios ──
  if (acao === 'status') {
    let q = admin
      .from('olx_anuncios')
      .select('id, veiculo_id, status, import_token')
      .not('import_token', 'is', null)
    q = ids.length ? q.in('veiculo_id', ids) : q.in('status', ['pendente', 'enviado'])
    const { data: linhas } = await q.limit(100)
    const porToken = new Map<string, typeof linhas>()
    for (const l of linhas ?? []) {
      const arr = porToken.get(l.import_token as string) ?? []
      arr.push(l)
      porToken.set(l.import_token as string, arr)
    }
    const saida: Record<string, unknown>[] = []
    for (const [tk, grupo] of porToken) {
      const res = await fetch(`${OLX}/import/${tk}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
        body: JSON.stringify({ access_token: token }),
        signal: AbortSignal.timeout(20000),
      })
      if (res.status === 401) return reconectar()
      if (!res.ok) {
        for (const l of grupo ?? [])
          saida.push({
            veiculo_id: l.veiculo_id,
            http: res.status,
            aviso: 'Consulta recusada (token de importação vale 7 dias).',
          })
        continue
      }
      const j = await res.json().catch(() => ({}))
      for (const l of grupo ?? []) {
        const t = traduzirStatusOlx(j?.ads?.[String(l.id)])
        if (!t) {
          saida.push({
            veiculo_id: l.veiculo_id,
            status: l.status,
            aviso: 'OLX ainda não listou este anúncio.',
            olx_bruto: {
              autoupload_status: j?.autoupload_status ?? null,
              ids_listados: Object.keys(j?.ads ?? {}),
            },
          })
          continue
        }
        await admin
          .from('olx_anuncios')
          .update({
            status: t.status,
            // Só sobrescreve o código e a URL quando a OLX devolve; não apaga os que já temos.
            ...(t.list_id ? { list_id: t.list_id } : {}),
            ...(t.url ? { url: t.url } : {}),
            erro: t.erro,
            ultima_sincronizacao: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', l.id)
        await registrar(
          admin,
          l.veiculo_id,
          t.status === 'recusado' || t.status === 'erro' ? 'error' : 'sucesso',
          {
            etapa: 'status',
            olx: t.status,
            list_id: t.list_id,
            erro: t.erro,
          },
        )
        saida.push({
          veiculo_id: l.veiculo_id,
          status: t.status,
          list_id: t.list_id,
          url: t.url,
          erro: t.erro,
          // Resposta bruta da OLX para este anúncio (sem token): mostra pending/queued/accepted e
          // image_errors, que o status traduzido esconde.
          olx_bruto: {
            autoupload_status: j?.autoupload_status ?? null,
            anuncio: j?.ads?.[String(l.id)] ?? null,
          },
        })
      }
    }
    return json({ ok: true, veiculos: saida })
  }

  // ── A partir daqui são ações que MUDAM a OLX: exigem confirmação explícita e IDs explícitos ──
  if (body.confirmar !== true)
    return json({ error: 'Ação que muda a OLX: envie confirmar: true.' }, 400)
  if (!ids.length)
    return json({ error: 'Informe veiculo_ids. O envio em lote ainda não foi liberado.' }, 400)
  if (ids.length > MAX_POR_ENVIO)
    return json({ error: `Fase de teste: no máximo ${MAX_POR_ENVIO} veículos por envio.` }, 400)

  const enviar = async (adList: Record<string, unknown>[]) => {
    const res = await fetch(`${OLX}/import`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'User-Agent': UA },
      body: JSON.stringify({ access_token: token, ad_list: adList }),
      signal: AbortSignal.timeout(60000),
    })
    const j = await res.json().catch(() => ({}))
    return { http: res.status, ...j } as {
      http: number
      token?: string | null
      statusCode?: number
      statusMessage?: string
      errors?: unknown[]
    }
  }

  // ── Remover (delete) ──
  if (acao === 'remover') {
    const { data: linhas } = await admin
      .from('olx_anuncios')
      .select('id, veiculo_id, status')
      .in('veiculo_id', ids)
      .or(FILTRO_PODE_ESTAR_NO_AR)
    if (!linhas?.length)
      return json({ error: 'Nenhum destes veículos está publicado na OLX.' }, 404)
    const r = await enviar(linhas.map((l) => ({ id: String(l.id), operation: 'delete' })))
    if (r.http === 401) return reconectar()
    const okEnvio = r.statusCode === 0 && r.token
    for (const l of linhas) {
      await admin
        .from('olx_anuncios')
        .update(
          okEnvio
            ? {
                import_token: r.token,
                import_token_em: new Date().toISOString(),
                status: 'enviado',
                erro: null,
              }
            : { erro: JSON.stringify(r.errors ?? r.statusMessage ?? r).slice(0, 500) },
        )
        .eq('id', l.id)
      await registrar(admin, l.veiculo_id, okEnvio ? 'sucesso' : 'error', {
        etapa: 'remover',
        statusCode: r.statusCode,
        statusMessage: r.statusMessage,
      })
    }
    return json({
      ok: Boolean(okEnvio),
      statusCode: r.statusCode ?? null,
      statusMessage: r.statusMessage ?? null,
      errors: r.errors ?? [],
      proximo_passo: okEnvio ? 'Consulte a ação status para confirmar a remoção.' : null,
    })
  }

  // ── Publicar ──
  if (acao === 'publicar') {
    // 1) Garante a ligação (id curto) de cada veículo, sem mexer em quem já existe
    await admin.from('olx_anuncios').upsert(
      ids.map((veiculo_id) => ({ veiculo_id })),
      { onConflict: 'veiculo_id', ignoreDuplicates: true },
    )
    // 2) Monta e valida com a MESMA lógica do ensaio (inclui conferir as fotos)
    const { resultados } = await montarLote(admin, ids, true)
    const prontos = resultados.filter((r) => r.ok)
    const barrados = resultados
      .filter((r) => !r.ok)
      .map((r) => ({ veiculo_id: r.veiculo_id, titulo: r.titulo, problemas: r.problemas }))
    if (!prontos.length) return json({ ok: false, enviou_para_olx: false, barrados })

    // 3) Confere as vagas do plano antes de enviar (quem já está publicado é edição e não gasta vaga)
    const { data: jaNaOlx } = await admin
      .from('olx_anuncios')
      .select('veiculo_id')
      .in(
        'veiculo_id',
        prontos.map((r) => r.veiculo_id),
      )
      .in('status', ['aceito', 'enviado'])
    const novos = prontos.length - (jaNaOlx?.length ?? 0)
    const bal = await fetch(`${OLX}/balance`, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': UA },
      signal: AbortSignal.timeout(20000),
    })
    if (bal.status === 401) return reconectar()
    const balJson = await bal.json().catch(() => ({}))
    const disponiveis = Number(balJson?.ads?.available)
    if (bal.ok && Number.isFinite(disponiveis) && novos > disponiveis)
      return json({
        ok: false,
        enviou_para_olx: false,
        erro: `Plano sem vaga: ${novos} novo(s) para ${disponiveis} vaga(s).`,
        plano: balJson?.name ?? null,
      })
    if (!bal.ok && bal.status !== 410)
      return json({
        ok: false,
        enviou_para_olx: false,
        erro: `Não consegui conferir o saldo (HTTP ${bal.status}); nada foi enviado.`,
      })

    // 4) Envia
    const r = await enviar(prontos.map((p) => p.anuncio as Record<string, unknown>))
    if (r.http === 401) return reconectar()
    const okEnvio = r.statusCode === 0 && Boolean(r.token)
    const agora = new Date().toISOString()
    for (const p of prontos) {
      await admin
        .from('olx_anuncios')
        .update(
          okEnvio
            ? {
                status: 'enviado',
                import_token: r.token,
                import_token_em: agora,
                erro: null,
                ultima_sincronizacao: agora,
                updated_at: agora,
              }
            : {
                status: 'erro',
                erro: JSON.stringify(r.errors ?? r.statusMessage ?? r).slice(0, 500),
                ultima_sincronizacao: agora,
                updated_at: agora,
              },
        )
        .eq('veiculo_id', p.veiculo_id)
      await registrar(admin, p.veiculo_id, okEnvio ? 'sucesso' : 'error', {
        etapa: 'publicar',
        statusCode: r.statusCode,
        statusMessage: r.statusMessage,
        errors: r.errors,
      })
    }
    return json({
      ok: okEnvio,
      enviou_para_olx: true,
      statusCode: r.statusCode ?? null,
      statusMessage: r.statusMessage ?? null,
      errors: r.errors ?? [],
      enviados: okEnvio ? prontos.map((p) => ({ veiculo_id: p.veiculo_id, titulo: p.titulo })) : [],
      barrados,
      proximo_passo: okEnvio
        ? 'Aguarde alguns minutos e rode a ação status para ver aceito/recusado e o link do anúncio.'
        : null,
    })
  }

  return json({ error: 'Ação inválida' }, 400)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    // ── Autorização ──
    const interna = isInternalRequestAuthorized(req)
    if (!interna) {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) return json({ error: 'Não autenticado' }, 401)
      const userClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } },
      )
      const {
        data: { user },
        error: authError,
      } = await userClient.auth.getUser()
      if (authError || !user) return json({ error: 'Não autenticado' }, 401)
      const { data: perfil } = await admin
        .from('usuarios')
        .select('nivel')
        .eq('id', user.id)
        .maybeSingle()
      if (!perfil || !NIVEIS_PERMITIDOS.includes(perfil.nivel)) {
        return json({ error: 'Só administrador ou gerente pode usar a OLX.' }, 403)
      }
    }

    const body = await req.json().catch(() => ({}))
    // ── Sonda do catálogo (leitura): 1 chamada à OLX, devolve só um TRECHO da resposta para eu
    // descobrir o formato real. Não grava nada e nunca devolve o token. Caminho opcional:
    // '' = marcas; '<id_marca>' = modelos; '<id_marca>/<id_modelo>' = versões.
    if (body?.action === 'catalogo_sonda') {
      const caminho = String(body.caminho ?? '').replace(/[^0-9A-Za-z/_-]/g, '')
      const { data: cred } = await admin
        .from('olx_credenciais')
        .select('access_token')
        .eq('id', 1)
        .maybeSingle()
      if (!cred?.access_token) return json({ error: 'OLX não conectada.' }, 409)
      const res = await fetch(
        `https://apps.olx.com.br/autoupload/car_info${caminho ? '/' + caminho : ''}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: cred.access_token }),
          signal: AbortSignal.timeout(20000),
        },
      )
      const texto = await res.text()
      return json({
        http: res.status,
        reconectar: res.status === 401,
        tamanho: texto.length,
        trecho: texto.slice(0, Number(body.max) > 0 ? Math.min(Number(body.max), 4000) : 1500),
      })
    }

    // ── Sincronizar o catálogo (leitura na OLX, grava em olx_catalogo): baixa todas as marcas e,
    // só para as marcas e modelos que existem no NOSSO estoque disponível, os modelos e versões.
    // Ligação: modelo.id_pai = id da marca; versão.id_pai = "id_marca/id_modelo".
    if (body?.action === 'catalogo_sincronizar') {
      const { data: cred } = await admin
        .from('olx_credenciais')
        .select('access_token')
        .eq('id', 1)
        .maybeSingle()
      if (!cred?.access_token) return json({ error: 'OLX não conectada.' }, 409)
      const pedir = async (caminho: string): Promise<Record<string, number>> => {
        const res = await fetch(
          `https://apps.olx.com.br/autoupload/car_info${caminho ? '/' + caminho : ''}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ access_token: cred.access_token }),
            signal: AbortSignal.timeout(20000),
          },
        )
        if (res.status === 401) throw new Error('RECONECTAR')
        if (!res.ok) throw new Error(`OLX HTTP ${res.status} em /car_info/${caminho}`)
        const j = await res.json()
        if (j?.status && j.status !== 'ok')
          throw new Error(`OLX status ${j.status} em /car_info/${caminho}`)
        return (j?.data ?? {}) as Record<string, number>
      }
      const gravar = async (tipo: string, pai: string, itens: Record<string, number>) => {
        const linhas = Object.entries(itens).map(([nome, id]) => ({
          tipo,
          id_olx: String(id),
          id_pai: pai,
          nome,
          atualizado_em: new Date().toISOString(),
        }))
        for (let k = 0; k < linhas.length; k += 500) {
          const { error } = await admin
            .from('olx_catalogo')
            .upsert(linhas.slice(k, k + 500), { onConflict: 'tipo,id_olx,id_pai' })
          if (error) throw new Error(`olx_catalogo: ${error.message}`)
        }
        return linhas.length
      }
      try {
        const { data: nossos } = await admin
          .from('veiculos')
          .select('marca, modelo, versao')
          .eq('status', 'disponivel')
        const todasMarcas = await pedir('')
        const listaMarcas = Object.entries(todasMarcas).map(([nome, id]) => ({
          nome,
          id: String(id),
        }))
        const resumo = {
          marcas: await gravar('marca', '', todasMarcas),
          modelos: 0,
          versoes: 0,
          sem_marca: [] as string[],
          sem_modelo: [] as string[],
        }
        const feitos = new Set<string>()
        for (const n of nossos ?? []) {
          const marca = acharMarca(n.marca, listaMarcas)
          if (!marca) {
            if (!resumo.sem_marca.includes(String(n.marca))) resumo.sem_marca.push(String(n.marca))
            continue
          }
          const modelos = await pedir(marca.id)
          if (!feitos.has(marca.id)) {
            resumo.modelos += await gravar('modelo', marca.id, modelos)
            feitos.add(marca.id)
          }
          const modelo = Object.entries(modelos).find(
            ([nome]) => normalizar(nome) === normalizar(equivalenciaOlx(n).modelo),
          )
          if (!modelo) {
            resumo.sem_modelo.push(`${n.marca} ${n.modelo}`)
            continue
          }
          const chave = `${marca.id}/${modelo[1]}`
          if (feitos.has(chave)) continue
          feitos.add(chave)
          resumo.versoes += await gravar('versao', chave, await pedir(chave))
        }
        return json({ ok: true, ...resumo })
      } catch (e) {
        if (e instanceof Error && e.message === 'RECONECTAR')
          return json({ ok: false, reconectar: true }, 200)
        throw e
      }
    }

    if (body?.action === 'conferencia_diaria') return await conferenciaDiaria(admin)

    if (body?.action === 'retirada_automatica') {
      if (!interna) return json({ error: 'Ação só do robô.' }, 403)
      return await retiradaAutomatica(admin)
    }

    if (['saldo', 'situacao', 'publicar', 'status', 'remover'].includes(body?.action))
      return await acaoOlx(admin, body)

    if (body?.action !== 'ensaio') return json({ error: 'Ação inválida' }, 400)

    const ids = idsDe(body)
    const checarFotos = body.checar_fotos === true
    const { resultados, marcas } = await montarLote(admin, ids, checarFotos)

    const prontos = resultados.filter((r) => r.ok).length
    return json({
      modo: 'ensaio',
      enviou_para_olx: false,
      resumo: { total: resultados.length, prontos, com_problemas: resultados.length - prontos },
      catalogo_marcas: marcas.length,
      fotos_conferidas: checarFotos,
      avisos_gerais: AVISOS_GERAIS,
      veiculos: resultados,
    })
  } catch (err) {
    await admin.from('logs_integracao').insert({
      portal: 'olx_sync',
      status: 'error',
      payload_erro: { etapa: 'ensaio', mensagem: err instanceof Error ? err.message : 'erro' },
    })
    return json({ error: 'Erro interno ao montar o ensaio da OLX.' }, 500)
  }
})
