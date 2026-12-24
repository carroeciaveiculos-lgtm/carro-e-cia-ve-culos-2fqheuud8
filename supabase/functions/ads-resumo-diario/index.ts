import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import {
  caberNoLimite,
  montarResumo,
  recomendar,
  textoCompleto,
  type LinhaAnuncio,
  type SaldoResumo,
  type VeiculoEstoque,
} from './regras.ts'

// 24/12/2026 (Dryka: "Autorizo. Mande pra ele e para mim como combinado antes"): resumo diário dos
// anúncios do dia anterior, no WhatsApp, às 8h de Brasília, para o Fernando e para a Dryka.
// Lê só o que o CRM já guardou (ads_desempenho_diario, coletado às 6h20 pela ads-monitoramento-sync)
// e o saldo pela ads-saldo. Não mexe em nenhuma campanha. Nenhum dado de cliente entra no texto.
//
// Só chamada interna (x-internal-secret): o cron diário ou um ensaio.
// Corpo: { dry_run?: boolean, forcar?: boolean }. dry_run monta o texto e não envia nada.
// forcar ignora a trava de um envio por dia (só para teste pedido pela Dryka).
// O WhatsApp só sai com o modelo `resumo_anuncios_diario` APROVADO pela Meta.

const META_API_BASE = 'https://graph.facebook.com/v20.0'
// v2 (24/12) traz a linha "O que fazer hoje"; enquanto não for aprovado, vai o v1 (9 parâmetros).
// 24/12: a Meta classificou v1 e v2 como MARKETING e barrou o da Dryka (131049, limite por pessoa
// de mensagens de marketing). O `relatorio_conta_anuncios` (mesmos 10 parâmetros, texto de relatório
// interno) foi pedido como UTILITY: quando aprovado E classificado como UTILITY, é o preferido.
const TEMPLATE_UTILIDADE = 'relatorio_conta_anuncios'
const TEMPLATE_V2 = 'resumo_anuncios_diario_v2'
const TEMPLATE_V1 = 'resumo_anuncios_diario'
// Os mesmos destinos do aviso de saldo: a Dryka e o Fernando.
const DESTINOS = ['5534984080220', '5534984080000']
const LOG_TIPO = 'resumo_anuncios_diario'
const FUSO = 'America/Sao_Paulo'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** Data AAAA-MM-DD de Brasília, `dias` atrás. */
function dataBrasilia(diasAtras: number) {
  const d = new Date(Date.now() - diasAtras * 86_400_000)
  return d.toLocaleDateString('en-CA', { timeZone: FUSO })
}

async function lerSaldo(): Promise<SaldoResumo | null> {
  try {
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/ads-saldo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': Deno.env.get('INTERNAL_SERVICE_SECRET') ?? '',
      },
      body: '{}',
    })
    const corpo = await res.json().catch(() => null)
    if (!res.ok || !corpo?.saldo) return null
    return {
      disponivel: corpo.saldo.disponivel ?? null,
      dias_restantes: corpo.saldo.dias_restantes ?? null,
    }
  } catch {
    return null
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const corpo = await req.json().catch(() => ({}))
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const ontem = dataBrasilia(1)
    const anteontem = dataBrasilia(2)

    const [{ data: desempenho, error: e1 }, { data: criativos, error: e2 }, { data: veiculos }] =
      await Promise.all([
        supabase
          .from('ads_desempenho_diario')
          .select('plataforma, anuncio_id, data, gasto, cliques, conversas')
          .gte('data', dataBrasilia(7))
          .lte('data', ontem),
        supabase.from('ads_criativos').select('plataforma, anuncio_id, nome, conjunto_nome'),
        supabase.from('veiculos').select('modelo, ano_modelo').eq('status', 'disponivel'),
      ])
    if (e1 || e2) throw new Error(`Leitura dos anúncios: ${(e1 ?? e2)?.message}`)

    const nomes = new Map((criativos ?? []).map((c: any) => [`${c.plataforma}:${c.anuncio_id}`, c]))
    const paraLinha = (d: any): LinhaAnuncio => {
      const c: any = nomes.get(`${d.plataforma}:${d.anuncio_id}`)
      return {
        plataforma: d.plataforma,
        nome: c?.nome ?? `anúncio ${d.anuncio_id}`,
        conjunto: c?.conjunto_nome ?? null,
        gasto: Number(d.gasto) || 0,
        cliques: Number(d.cliques) || 0,
        conversas: Number(d.conversas) || 0,
      }
    }
    const linhasOntem = (desempenho ?? []).filter((d: any) => d.data === ontem).map(paraLinha)
    const linhasAnteontem = (desempenho ?? [])
      .filter((d: any) => d.data === anteontem)
      .map(paraLinha)
    const estoque: VeiculoEstoque[] = (veiculos ?? [])
      .filter((v: any) => v.modelo && v.ano_modelo)
      .map((v: any) => ({ modelo: v.modelo, ano: Number(v.ano_modelo) }))

    const saldo = await lerSaldo()
    const parametros = montarResumo({
      ontem,
      anteontem,
      linhasOntem,
      linhasAnteontem,
      estoque,
      saldo,
    })
    const linhas7dias = (desempenho ?? []).map(paraLinha)
    parametros.push(recomendar(linhas7dias, estoque))
    // Dois cortes: com a linha de recomendação (v2) e sem ela (v1).
    const paraV2 = caberNoLimite(parametros)
    const paraV1 = caberNoLimite(parametros.slice(0, 9))
    const texto = textoCompleto(paraV2)

    if (corpo?.dry_run)
      return json({
        ok: true,
        dry_run: true,
        ontem,
        parametros: paraV2,
        texto,
        tamanho: texto.length,
      })

    // Sem números de ontem (coleta falhou): não manda um resumo vazio.
    if (linhasOntem.length === 0) {
      await supabase
        .from('marketing_logs')
        .insert({ tipo: LOG_TIPO, status: 'sem_dados', detalhes: { ontem } })
      return json({ ok: true, ontem, envio: 'sem_dados' })
    }

    if (!corpo?.forcar) {
      const hoje = dataBrasilia(0)
      const { data: jaEnviou } = await supabase
        .from('marketing_logs')
        .select('id')
        .eq('tipo', LOG_TIPO)
        .in('status', ['aceito_meta', 'parcial_ou_erro'])
        .gte('created_at', `${hoje}T03:00:00Z`)
        .limit(1)
      if (jaEnviou?.length) return json({ ok: true, ontem, envio: 'ja_enviado_hoje' })
    }

    // Teste para um destino só: { forcar: true, so_final: '0220' } (últimos 4 dígitos de um DESTINO).
    const destinos = corpo?.so_final
      ? DESTINOS.filter((d) => d.endsWith(String(corpo.so_final)))
      : DESTINOS
    const whatsapp = await enviarWhatsApp(supabase, paraV2, paraV1, destinos)
    await supabase.from('marketing_logs').insert({
      tipo: LOG_TIPO,
      status: whatsapp.status,
      detalhes: { ontem, teste: !!corpo?.forcar, ...whatsapp.detalhes },
    })
    return json({ ok: true, ontem, envio: whatsapp.status, ...whatsapp.detalhes })
  } catch (err: any) {
    console.error('ads-resumo-diario:', err)
    return json({ ok: false, error: String(err?.message ?? err).slice(0, 300) }, 500)
  }
})

async function enviarWhatsApp(
  supabase: any,
  paraV2: string[],
  paraV1: string[],
  destinos: string[],
) {
  const { data: modelos } = await supabase
    .from('whatsapp_templates')
    .select('nome, status, categoria')
    .in('nome', [TEMPLATE_UTILIDADE, TEMPLATE_V2, TEMPLATE_V1])
  const aprovado = (nome: string) =>
    (modelos ?? []).some((m: any) => m.nome === nome && m.status === 'APPROVED')
  const utilidadeOk = (modelos ?? []).some(
    (m: any) =>
      m.nome === TEMPLATE_UTILIDADE && m.status === 'APPROVED' && m.categoria === 'UTILITY',
  )
  const template = utilidadeOk
    ? TEMPLATE_UTILIDADE
    : aprovado(TEMPLATE_V2)
      ? TEMPLATE_V2
      : aprovado(TEMPLATE_V1)
        ? TEMPLATE_V1
        : null
  if (!template) return { status: 'aguardando_modelo', detalhes: {} }
  const usados = template === TEMPLATE_V1 ? paraV1 : paraV2

  const token = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')
  const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')
  if (!token || !phoneId) return { status: 'erro_envio', detalhes: { erro: 'sem credenciais' } }

  const envios: Record<string, string> = {}
  for (const destino of destinos) {
    try {
      const res = await fetch(`${META_API_BASE}/${phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: destino,
          type: 'template',
          template: {
            name: template,
            language: { code: 'pt_BR' },
            components: [
              { type: 'body', parameters: usados.map((text) => ({ type: 'text', text })) },
            ],
          },
        }),
      })
      let motivo = ''
      if (!res.ok) {
        const erro = await res.json().catch(() => null)
        motivo = erro?.error?.code ? `_${erro.error.code}` : ''
      }
      // Guarda só o final do número no registro.
      envios[`…${destino.slice(-4)}`] = res.ok
        ? 'aceito_meta'
        : `recusado_meta_${res.status}${motivo}`
    } catch {
      envios[`…${destino.slice(-4)}`] = 'erro_envio'
    }
  }
  const todos = Object.values(envios)
  const status = todos.every((s) => s === 'aceito_meta') ? 'aceito_meta' : 'parcial_ou_erro'
  return { status, detalhes: { modelo: template, envios } }
}
