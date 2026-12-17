import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'

// Avisos de lead novo por push no celular (app do painel na Tela de Início, iOS 16.4+) e no
// computador (Chrome, Edge, Firefox, Safari) — 13/12/2026, pedido da Adriana.
//
// Dois jeitos de chamar (por isso verify_jwt = false no config.toml e a checagem é feita aqui):
//  1. Regra do banco ao criar lead, com `x-internal-secret`: { lead_id, dry_run? }
//     → manda o aviso para admin_master/gerente ativos + o responsável do lead.
//     Rotina de retornos (16/12/2026), com `x-internal-secret`: { followup_id, dry_run? }
//     → manda "Retorno agendado para agora" só para o responsável do retorno.
//  2. Painel logado (Authorization: Bearer <sessão do usuário>):
//     { acao: 'chave' } → devolve a chave PÚBLICA VAPID (o navegador precisa dela para se inscrever)
//     { acao: 'teste' } → manda um aviso de teste só para os aparelhos da própria pessoa.
//
// LGPD: o aviso leva só a ORIGEM do lead, o HORÁRIO e o link /admin/leads (que pede login).
// Nunca nome, telefone, CPF ou veículo. O conteúdo vai criptografado até o aparelho (RFC 8291):
// o serviço de push da Apple/Google/Mozilla não consegue ler.
//
// Segredos (Supabase → Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e,
// opcional, VAPID_SUBJECT (padrão: endereço do site). Sem as chaves a função responde 503 e não
// envia nada — é assim que ela fica DESLIGADA até a Adriana autorizar.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const LOG_TIPO = 'push_lead_novo'
const LOG_TIPO_FOLLOWUP = 'push_followup'
const NIVEIS_QUE_RECEBEM = ['admin_master', 'gerente']

const ORIGENS: Record<string, string> = {
  facebook_ads: 'Facebook Ads',
  instagram_ads: 'Instagram Ads',
  whatsapp_organico: 'WhatsApp',
  site_whatsapp: 'Site (WhatsApp)',
  site_compartilhamento: 'Site (link compartilhado)',
  site_formulario: 'Site (formulário)',
  site_consignacao: 'Site (consignação)',
  site_simulador: 'Site (simulador)',
  clara: 'Clara (WhatsApp)',
  mercadolivre: 'Mercado Livre',
  napista: 'NaPista',
  webmotors: 'Webmotors',
  olx: 'OLX',
}

type Inscricao = { id: string; endpoint: string; p256dh: string; auth: string }
type Aviso = { titulo: string; corpo: string; url: string }

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function nomeDaOrigem(origem: string | null | undefined): string {
  const bruta = (origem || '').trim()
  if (!bruta) return 'origem não informada'
  return (ORIGENS[bruta] || bruta.replace(/[_-]+/g, ' ')).slice(0, 40)
}

function horaDeBrasilia(iso: string | null | undefined): string {
  const data = iso ? new Date(iso) : new Date()
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(data)
}

function configurado(): boolean {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!pub || !priv) return false
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') || 'https://www.carroeciamotors.com.br',
    pub,
    priv,
  )
  return true
}

// Envia para cada aparelho; apaga inscrição que o serviço de push diz que não existe mais
// (404/410 = aparelho desinstalou o app, revogou a permissão ou trocou de navegador).
async function enviar(
  admin: ReturnType<typeof createClient>,
  inscricoes: Inscricao[],
  aviso: Aviso,
) {
  let enviados = 0
  let removidos = 0
  const falhas: number[] = []
  for (const s of inscricoes) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(aviso),
        { TTL: 6 * 60 * 60, urgency: 'high' },
      )
      enviados++
      await admin
        .from('push_inscricoes')
        .update({ ultimo_envio_ok: new Date().toISOString() })
        .eq('id', s.id)
    } catch (e) {
      const status = (e as { statusCode?: number })?.statusCode ?? 0
      if (status === 404 || status === 410) {
        await admin.from('push_inscricoes').delete().eq('id', s.id)
        removidos++
      } else {
        falhas.push(status)
      }
    }
  }
  return { enviados, removidos, falhas }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const body = await req.json().catch(() => ({}))

  try {
    // ── 1. Chamada interna (regra do banco ao criar lead) ──
    if (isInternalRequestAuthorized(req)) {
      // 16/12/2026: retorno (follow-up) que chegou na hora. Vem da rotina
      // avisar_followups_vencidos(); vai só para o responsável (ou para os gestores, se o
      // retorno não tiver responsável). Leva só o código curto do lead.
      if (body?.followup_id) {
        const { data: fu, error: fuErro } = await admin
          .from('followups')
          .select('id, lead_id, responsavel_id')
          .eq('id', body.followup_id)
          .maybeSingle()
        if (fuErro) throw fuErro
        if (!fu) return json({ success: false, error: 'retorno não encontrado' }, 404)

        const aviso: Aviso = {
          titulo: 'Retorno agendado para agora',
          corpo: `Lead #${String(fu.lead_id || '').slice(0, 8)}: hora do retorno combinado. Toque para abrir a conversa.`,
          url: fu.lead_id ? `/admin/conversas?lead_id=${fu.lead_id}` : '/admin/conversas',
        }

        let destinatarios: string[] = []
        if (fu.responsavel_id) {
          destinatarios = [fu.responsavel_id as string]
        } else {
          const { data: gestores } = await admin
            .from('usuarios')
            .select('id, ativo')
            .in('nivel', NIVEIS_QUE_RECEBEM)
          destinatarios = (gestores || []).filter((u) => u.ativo !== false).map((u) => u.id)
        }
        const { data: inscricoes } = destinatarios.length
          ? await admin
              .from('push_inscricoes')
              .select('id, endpoint, p256dh, auth')
              .in('usuario_id', destinatarios)
          : { data: [] as Inscricao[] }

        if (body?.dry_run) {
          return json({ success: true, dry_run: true, aviso, aparelhos: (inscricoes || []).length })
        }
        if (!configurado())
          return json({ success: false, error: 'push desligado (sem chaves VAPID)' }, 503)

        const { count } = await admin
          .from('marketing_logs')
          .select('id', { count: 'exact', head: true })
          .eq('tipo', LOG_TIPO_FOLLOWUP)
          .eq('detalhes->>followup_id', fu.id)
        if ((count || 0) > 0) return json({ success: true, skipped: 'ja_avisado' })

        const resultado = await enviar(admin, (inscricoes || []) as Inscricao[], aviso)
        await admin.from('marketing_logs').insert({
          tipo: LOG_TIPO_FOLLOWUP,
          status: resultado.falhas.length ? 'parcial' : 'enviado',
          detalhes: { followup_id: fu.id, ...resultado },
        })
        return json({ success: true, ...resultado })
      }

      const leadId = body?.lead_id
      if (!leadId) return json({ success: false, error: 'lead_id obrigatório' }, 400)

      const { data: lead, error } = await admin
        .from('leads')
        .select('id, origem, source, created_at, responsavel_id')
        .eq('id', leadId)
        .maybeSingle()
      if (error) throw error
      if (!lead) return json({ success: false, error: 'lead não encontrado' }, 404)

      const aviso: Aviso = {
        titulo: `Novo lead: ${nomeDaOrigem(lead.origem || lead.source)}`,
        corpo: `Chegou às ${horaDeBrasilia(lead.created_at)} (horário de Brasília). Toque para abrir o painel.`,
        url: '/admin/leads',
      }

      const { data: gestores } = await admin
        .from('usuarios')
        .select('id, ativo')
        .in('nivel', NIVEIS_QUE_RECEBEM)
      const destinatarios = new Set<string>(
        (gestores || []).filter((u) => u.ativo !== false).map((u) => u.id as string),
      )
      if (lead.responsavel_id) destinatarios.add(lead.responsavel_id)

      const { data: inscricoes } = destinatarios.size
        ? await admin
            .from('push_inscricoes')
            .select('id, endpoint, p256dh, auth')
            .in('usuario_id', [...destinatarios])
        : { data: [] as Inscricao[] }

      if (body?.dry_run) {
        // Ensaio: mostra o texto que iria e quantos aparelhos receberiam. Não envia nada.
        return json({ success: true, dry_run: true, aviso, aparelhos: (inscricoes || []).length })
      }

      if (!configurado())
        return json({ success: false, error: 'push desligado (sem chaves VAPID)' }, 503)

      // Um aviso por lead, mesmo que a regra do banco dispare de novo.
      const { count } = await admin
        .from('marketing_logs')
        .select('id', { count: 'exact', head: true })
        .eq('tipo', LOG_TIPO)
        .eq('detalhes->>lead_id', lead.id)
      if ((count || 0) > 0) return json({ success: true, skipped: 'ja_avisado' })

      const resultado = await enviar(admin, (inscricoes || []) as Inscricao[], aviso)
      // Log sem dado de cliente: só o id do lead e contagens.
      await admin.from('marketing_logs').insert({
        tipo: LOG_TIPO,
        status: resultado.falhas.length ? 'parcial' : 'enviado',
        detalhes: { lead_id: lead.id, ...resultado },
      })
      return json({ success: true, ...resultado })
    }

    // ── 2. Chamada do painel (pessoa logada) ──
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

    if (body?.acao === 'chave') {
      const chave = Deno.env.get('VAPID_PUBLIC_KEY')
      if (!chave) return json({ error: 'Avisos por push ainda não foram ligados.' }, 503)
      return json({ chave_publica: chave })
    }

    if (body?.acao === 'teste') {
      if (!configurado()) return json({ error: 'Avisos por push ainda não foram ligados.' }, 503)
      const { data: inscricoes } = await admin
        .from('push_inscricoes')
        .select('id, endpoint, p256dh, auth')
        .eq('usuario_id', user.id)
      const resultado = await enviar(admin, (inscricoes || []) as Inscricao[], {
        titulo: 'Teste de aviso',
        corpo: 'Se você está vendo isto, os avisos de lead novo vão chegar neste aparelho.',
        url: '/admin/leads',
      })
      return json({ success: true, ...resultado })
    }

    return json({ error: 'Ação desconhecida' }, 400)
  } catch (e) {
    console.error('push-avisos:', (e as Error)?.message)
    return json({ success: false, error: 'Falha ao processar o aviso' }, 500)
  }
})
