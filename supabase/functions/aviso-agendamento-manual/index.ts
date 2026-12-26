import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isFuncionarioAtivoOuInterno } from '../_shared/funcionario-auth.ts'

// 16/12/2026 (pedido da Adriana): quando um colaborador registra um agendamento pelo painel
// (arrastar o lead para "Agendamentos" no Kanban), a equipe recebe o mesmo aviso que a Clara
// manda em `agendar_visita` (ai-sdr), com o template aprovado `aviso_agendamento_equipe`, para o número
// da loja (Redes Sociais), o celular da Adriana e o aparelho da equipe de vendas, mais o sino do
// painel. Chamada pelo navegador logado (verify_jwt = true) e conferida aqui: só funcionário
// ativo. Recebe só o id do agendamento; os dados vêm do banco, nunca do navegador.
// `{ agendamento_id, dry_run: true }` monta a mensagem e NÃO envia (teste).
//
// 17/12/2026: troca de `aviso_novo_agendamento` (texto "pela Clara!") para
// `aviso_agendamento_equipe`, aprovado pela Meta em 17/12 (id 1095050946886795). Corpo:
// "📅 Novo agendamento registrado no painel por {{1}}. Cliente: {{2}}. Marcou {{3}} para {{4}}.
// Telefone de contato: {{5}}. Confira os detalhes no CRM."

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-secret',
}

const TEMPLATE = 'aviso_agendamento_equipe'
const ADRIANA_PHONE = '5534984080220'
// Manter igual ao WHATSAPP_VENDEDORES_AVISO do ai-sdr.
const WHATSAPP_VENDEDORES_AVISO = [
  '5534997150409', // aparelho da equipe de vendas
  '5534992893615', // Roberto Junior, gerente (pedido da Dryka, 25/12/2026)
]
const LOG_TIPO = 'aviso_agendamento_manual'
// Só avisa agendamento recém-criado: evita reenvio de avisos antigos por chamada repetida.
const JANELA_MS = 15 * 60 * 1000

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function normalizarTelefoneBR(valor: string): string {
  const digitos = (valor || '').replace(/\D/g, '')
  return digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos
}

// Parâmetros de template não aceitam quebra de linha, tab nem 4+ espaços seguidos.
function limpar(valor: string | null | undefined): string {
  return (
    (valor || '')
      .replace(/[\n\r\t]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim()
      .slice(0, 200) || '-'
  )
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!(await isFuncionarioAtivoOuInterno(req))) {
    return json({ success: false, error: 'Não autorizado' }, 401)
  }

  try {
    const { agendamento_id, dry_run } = await req.json()
    if (!agendamento_id) return json({ success: false, error: 'agendamento_id obrigatório' }, 400)

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: ag, error } = await supabase
      .from('agendamentos_visita')
      .select('id, created_at, data_hora, tipo, status, veiculo_id, lead_id, reagendado_de')
      .eq('id', agendamento_id)
      .maybeSingle()
    if (error) throw error
    if (!ag) return json({ success: false, error: 'agendamento não encontrado' }, 404)
    if (!dry_run && Date.now() - new Date(ag.created_at).getTime() > JANELA_MS) {
      return json({ success: true, skipped: 'agendamento_antigo' })
    }

    // Um aviso por agendamento, mesmo se o navegador chamar de novo.
    if (!dry_run) {
      const { count } = await supabase
        .from('marketing_logs')
        .select('id', { count: 'exact', head: true })
        .eq('tipo', LOG_TIPO)
        .eq('detalhes->>agendamento_id', ag.id)
      if ((count || 0) > 0) return json({ success: true, skipped: 'ja_avisado' })
    }

    // Quem registrou: o usuário logado que chamou (sem login = chamada interna).
    let quem = 'equipe'
    const auth = req.headers.get('Authorization') ?? ''
    if (auth.startsWith('Bearer ')) {
      const { data: u } = await supabase.auth.getUser(auth.slice(7))
      if (u?.user?.id) {
        const { data: usuario } = await supabase
          .from('usuarios')
          .select('nome')
          .eq('id', u.user.id)
          .maybeSingle()
        if (usuario?.nome) quem = usuario.nome
      }
    }

    const { data: lead } = await supabase
      .from('leads')
      .select('nome, telefone')
      .eq('id', ag.lead_id)
      .maybeSingle()

    let veiculoTexto = ''
    if (ag.veiculo_id) {
      const { data: v } = await supabase
        .from('veiculos')
        .select('marca, modelo')
        .eq('id', ag.veiculo_id)
        .maybeSingle()
      if (v) veiculoTexto = ` pra ver o ${v.marca} ${v.modelo}`
    }

    const dataFormatada = new Date(ag.data_hora).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    const tipoBase =
      ag.tipo === 'avaliacao' ? 'avaliação' : ag.tipo === 'videochamada' ? 'videochamada' : 'visita'
    // 21/12/2026: reagendamento feito no painel usa o mesmo aviso, dizendo que é remarcação.
    const tipoTexto = ag.reagendado_de ? `${tipoBase} (reagendamento)` : tipoBase
    const parametros = [
      quem,
      lead?.nome || 'Cliente',
      `${tipoTexto}${veiculoTexto}`,
      dataFormatada,
      lead?.telefone || 'não informado',
    ].map(limpar)

    const { data: config } = await supabase
      .from('social_configuracoes')
      .select('whatsapp_number')
      .maybeSingle()
    const destinos = Array.from(
      new Set(
        [config?.whatsapp_number, ADRIANA_PHONE, ...WHATSAPP_VENDEDORES_AVISO]
          .map((n) => normalizarTelefoneBR(n || ''))
          .filter((n) => n.length >= 12),
      ),
    )

    if (dry_run) {
      return json({
        success: true,
        dry_run: true,
        template: TEMPLATE,
        parametros,
        destinos_finais: destinos.map((d) => d.slice(-4)),
      })
    }

    const waToken = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')
    const waPhoneId =
      Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID')
    if (!waToken || !waPhoneId) throw new Error('Credenciais do WhatsApp ausentes')

    const resultados = []
    for (const to of destinos) {
      const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name: TEMPLATE,
            language: { code: 'pt_BR' },
            components: [
              { type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) },
            ],
          },
        }),
      })
      const corpo = await res.text()
      if (!res.ok) console.error(`Meta recusou ${TEMPLATE}:`, res.status, corpo)
      resultados.push({ destino_final: to.slice(-4), ok: res.ok, http: res.status })
    }

    // Só ids e a resposta da Meta no log, nada de nome/telefone do cliente.
    await supabase.from('marketing_logs').insert({
      tipo: LOG_TIPO,
      status: resultados.every((r) => r.ok) ? 'aceito_meta' : 'recusado_meta',
      detalhes: { agendamento_id: ag.id, lead_id: ag.lead_id, resultados },
    })

    // Sino do painel (usuario_id nulo = toda a equipe logada vê), como o aviso da Clara.
    const texto = `📅 Novo agendamento registrado no painel por ${quem}\n\n${lead?.nome || 'Cliente'} marcou ${tipoTexto}${veiculoTexto} para ${dataFormatada}.`
    const { error: erroSino } = await supabase.from('notificacoes').insert({
      usuario_id: null,
      tipo: 'novo_agendamento',
      titulo: '📅 Novo agendamento (painel)',
      mensagem: texto,
    })
    if (erroSino) console.error('Falha ao gravar aviso no sino do painel:', erroSino.message)

    return json({ success: resultados.every((r) => r.ok), resultados })
  } catch (err: any) {
    console.error('aviso-agendamento-manual:', err)
    return json({ success: false, error: err.message }, 500)
  }
})
