import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'
import {
  AVISOS_GERAIS,
  acharMarca,
  montarAnuncio,
  normalizar,
  type ItemCatalogo,
  type VeiculoOlx,
} from './montar.ts'

// Sincronização do estoque com a OLX (Autos). Ver docs/olx-integracao.md.
//
// ETAPA ATUAL (09/12/2026): SÓ O MODO DE ENSAIO. Monta e valida o anúncio de cada veículo
// exatamente como seria enviado, mas NÃO envia nada à OLX, NÃO lê o token e NÃO grava em
// nenhuma tabela. Serve para a Adriana ver, antes de publicar, o que está pronto e o que falta.
//
// Ações:
//   { action: 'ensaio', veiculo_ids?: string[], checar_fotos?: boolean }
//
// Autenticação (verify_jwt = false no config.toml, validado aqui dentro, padrão do projeto):
//   • chamada interna: header x-internal-secret; ou
//   • painel: sessão de usuário com nível admin_master ou gerente.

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
  const problemas: string[] = []
  for (const url of urls.slice(0, 20)) {
    try {
      const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) })
      if (!res.ok) {
        problemas.push(`Foto inacessível (HTTP ${res.status}): ${url}`)
        continue
      }
      const tipo = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      const bytes = Number(res.headers.get('content-length') ?? '0')
      if (tipo && !TIPOS_FOTO.includes(tipo))
        problemas.push(`Foto em formato não aceito (${tipo}): ${url}`)
      if (bytes > LIMITE_FOTO_BYTES)
        problemas.push(`Foto acima de 5 MB (${(bytes / 1048576).toFixed(1)} MB): ${url}`)
    } catch {
      problemas.push(`Foto não respondeu a tempo: ${url}`)
    }
  }
  return problemas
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
    if (!isInternalRequestAuthorized(req)) {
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
          .select('marca, modelo')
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
            ([nome]) => normalizar(nome) === normalizar(n.modelo),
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

    if (body?.action !== 'ensaio') return json({ error: 'Ação inválida' }, 400)

    const ids: string[] = Array.isArray(body.veiculo_ids)
      ? body.veiculo_ids.filter((x: unknown) => typeof x === 'string' && UUID.test(x)).slice(0, 50)
      : []
    const checarFotos = body.checar_fotos === true

    // ── Veículos: os informados, ou todos os disponíveis ──
    let consulta = admin
      .from('veiculos')
      .select(COLUNAS_VEICULO)
      .order('created_at', { ascending: true })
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
      const modelo = modelos.find((m) => normalizar(m.nome) === normalizar(v.modelo))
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
        titulo: [v.marca, v.modelo, v.versao, v.ano_modelo].filter(Boolean).join(' '),
        ok: r.ok,
        problemas: r.problemas,
        avisos: r.avisos,
        sugestoes_versao: r.sugestoes_versao,
        anuncio: r.anuncio,
      })
    }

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
