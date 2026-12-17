import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'

// 25/11/2026 (pedido da Adriana, Bloco B): resumo de leads às 8h (Brasília) para o Pedro
// Cardoso, com o template aprovado `resumo_diario_leads`. Chamada pelo cron diário às 11:00 UTC
// com `x-internal-secret`. `{ dry_run: true }` calcula os números e NÃO envia (teste).
// Grava a resposta REAL da Meta em marketing_logs (o daily-report-cron antigo não fazia isso).
//
// 16/12/2026 (Dryka escolheu "Mudar para 10h e incluir alertas"): o resumo passa a sair às 10h
// (cron 13:00 UTC) e ganha dois alertas: leads sem atendimento da Clara agora
// (`leads_sem_clara_verificar()`, a mesma conta do vigia de 30 min) e robôs dos portais parados ou
// com erro (`integracao_batimentos`, mesma regra do painel: parado = sem rodar há 3 intervalos,
// no mínimo 1 h). Usa o modelo novo `resumo_diario_equipe` assim que ele estiver APROVADO na tabela
// whatsapp_templates; até lá segue o modelo antigo, com os 5 números de sempre.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const TEMPLATE = 'resumo_diario_leads'
const TEMPLATE_NOVO = 'resumo_diario_equipe' // 7 variáveis; usado só quando APPROVED
const RODADAS_PERDIDAS = 3
const MIN_ATRASO_RODADA_MS = 60 * 60 * 1000
const DESTINOS = ['5534997150409'] // Pedro Cardoso
const LOG_TIPO = 'resumo_leads_pedro'
const FUSO = 'America/Sao_Paulo' // sem horário de verão desde 2019: sempre UTC-3

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse(corsHeaders)

  try {
    const corpoReq = await req.json().catch(() => ({}))
    const dryRun = corpoReq?.dry_run === true

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const agora = new Date()
    const ha24h = new Date(agora.getTime() - 24 * 60 * 60 * 1000).toISOString()
    // "Hoje" no horário de Brasília: data AAAA-MM-DD e os limites do dia em UTC-3.
    const hojeBR = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(agora)
    const inicioDia = new Date(`${hojeBR}T00:00:00-03:00`).toISOString()
    const fimDia = new Date(new Date(inicioDia).getTime() + 24 * 60 * 60 * 1000).toISOString()
    const rotuloDia = new Intl.DateTimeFormat('pt-BR', {
      timeZone: FUSO,
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
    }).format(agora)

    const contar = async (q: any) => {
      const { count, error } = await q
      if (error) throw error
      return count || 0
    }

    const [novos24h, emConversa, visitasHoje, paradosNovo] = await Promise.all([
      contar(
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', ha24h)
          // Carga única do Skalo (07/12/2026) não é lead que chegou. `.or`: `.neq` tiraria source vazio.
          .or('source.is.null,source.not.in.(skalo_import,importacao_planilha)'),
      ),
      contar(
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'em_contato'),
      ),
      contar(
        supabase
          .from('agendamentos_visita')
          .select('id', { count: 'exact', head: true })
          .gte('data_hora', inicioDia)
          .lt('data_hora', fimDia)
          // neq sozinho também tiraria os sem status (NULL); só cancelado sai da conta.
          .or('status.is.null,status.neq.cancelado'),
      ),
      contar(
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'novo')
          .lt('created_at', ha24h),
      ),
    ])

    // Alerta 1: leads sem atendimento da Clara agora (só a contagem, sem dado de cliente).
    const { data: verificacao, error: erroClara } = await supabase.rpc('leads_sem_clara_verificar')
    if (erroClara) throw new Error(`Falha ao verificar leads sem a Clara: ${erroClara.message}`)
    const semClara: number = Array.isArray(verificacao?.leads) ? verificacao.leads.length : 0

    // Alerta 2: robôs dos portais ativos parados ou com erro na última rodada.
    const [{ data: plataformas, error: erroPlat }, { data: batimentos, error: erroBat }] =
      await Promise.all([
        supabase.from('plataformas').select('id, nome').eq('ativo', true),
        supabase
          .from('integracao_batimentos')
          .select('plataforma_id, ultima_execucao, resultado, intervalo_esperado_min'),
      ])
    if (erroPlat || erroBat) {
      throw new Error(`Falha ao ler os robôs: ${(erroPlat || erroBat)!.message}`)
    }
    const nomes = new Map((plataformas ?? []).map((p: any) => [p.id, p.nome as string]))
    const parados: string[] = []
    const comErro: string[] = []
    for (const b of batimentos ?? []) {
      const nome = nomes.get(b.plataforma_id)
      if (!nome) continue // portal desligado (ex.: iCarros) não entra
      const intervaloMs = Math.max(1, b.intervalo_esperado_min ?? 10) * 60 * 1000
      const limite = Math.max(RODADAS_PERDIDAS * intervaloMs, MIN_ATRASO_RODADA_MS)
      if (agora.getTime() - new Date(b.ultima_execucao).getTime() > limite) parados.push(nome)
      else if (b.resultado === 'erro') comErro.push(nome)
    }
    const partes: string[] = []
    if (parados.length) partes.push(`parado: ${parados.sort().join(', ')}`)
    if (comErro.length) partes.push(`com erro: ${comErro.sort().join(', ')}`)
    const robos = partes.length ? partes.join('; ') : 'todos rodando'

    const { data: tplNovo } = await supabase
      .from('whatsapp_templates')
      .select('status')
      .eq('nome', TEMPLATE_NOVO)
      .maybeSingle()
    const usarNovo = tplNovo?.status === 'APPROVED'
    const modelo = usarNovo ? TEMPLATE_NOVO : TEMPLATE
    const base = [rotuloDia, novos24h, emConversa, visitasHoje, paradosNovo]
    const parametros = (usarNovo ? [...base, semClara, robos] : base).map(String)
    if (dryRun) {
      return json({ success: true, dry_run: true, template: modelo, parametros, semClara, robos })
    }

    const waToken = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')
    const waPhoneId =
      Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')
    if (!waToken || !waPhoneId) throw new Error('Credenciais do WhatsApp ausentes')

    const resultados = []
    for (const to of DESTINOS) {
      const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name: modelo,
            language: { code: 'pt_BR' },
            components: [
              { type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) },
            ],
          },
        }),
      })
      const corpo = await res.text()
      if (!res.ok) console.error(`Meta recusou ${modelo}:`, res.status, corpo)
      await supabase.from('marketing_logs').insert({
        tipo: LOG_TIPO,
        status: res.ok ? 'aceito_meta' : 'recusado_meta',
        detalhes: {
          destino_final: to.slice(-4),
          http: res.status,
          modelo,
          numeros: { novos24h, emConversa, visitasHoje, paradosNovo, semClara, robos },
          resposta: res.ok ? null : corpo.slice(0, 500),
        },
      })
      resultados.push({ destino_final: to.slice(-4), ok: res.ok, http: res.status })
    }

    return json({ success: resultados.every((r) => r.ok), resultados, parametros })
  } catch (err: any) {
    console.error('resumo-leads-cron:', err)
    return json({ success: false, error: err.message }, 500)
  }
})
