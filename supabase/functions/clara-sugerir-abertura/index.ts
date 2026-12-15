import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { GeminiClient } from '../_shared/gemini-client.ts'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'
import {
  dentroDaJanela,
  escolherCaso,
  limparTexto,
  mensagemReserva,
  montarInstrucao,
  primeiroNome,
  temPreco,
  type Fatos,
} from '../_shared/abertura-conversa.ts'

// "Iniciar com IA" (09/12/2026, autorizado pela Adriana): a Clara SUGERE a primeira mensagem de um
// lead, já sabendo o interesse dele. Esta function só GERA O TEXTO: não envia nada, não grava nada
// e não executa ferramenta da Clara (agendar, mudar etapa etc.). Quem envia é o painel, depois que
// um atendente ler e confirmar, pelo send-whatsapp (que já valida o usuário).
//
// Body: { lead_id: string }
// Resposta: { texto, caso, dentro_da_janela, horas_sem_resposta, template, usados, fonte }

const gemini = new GeminiClient()

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// Mesmo critério do send-whatsapp: usuário do painel que existe em `usuarios` e não está bloqueado,
// ou chamada interna (x-internal-secret). A chave pública (anon) não é usuário.
async function chamadaAutorizada(req: Request, admin: ReturnType<typeof createClient>) {
  if (isInternalRequestAuthorized(req)) return true
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return false
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data?.user) return false
  const { data: usuario } = await admin
    .from('usuarios')
    .select('nivel')
    .eq('id', data.user.id)
    .maybeSingle()
  return !!usuario && usuario.nivel !== 'bloqueado'
}

const soDigitos = (s: string | null | undefined) => (s || '').replace(/\D/g, '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  if (!(await chamadaAutorizada(req, admin))) return json({ error: 'Não autorizado.' }, 401)

  try {
    const body = await req.json().catch(() => ({}))
    const leadId = typeof body.lead_id === 'string' ? body.lead_id : ''
    if (!leadId) return json({ error: 'lead_id é obrigatório.' }, 400)

    const { data: lead } = await admin.from('leads').select('*').eq('id', leadId).maybeSingle()
    if (!lead) return json({ error: 'Lead não localizado.' }, 404)

    // Histórico recente (sem notas internas) e última fala do CLIENTE (define a janela de 24 h).
    const { data: msgs } = await admin
      .from('conversation_history')
      .select('sender, message_text, created_at')
      .eq('lead_id', leadId)
      .neq('sender', 'internal_note')
      .order('created_at', { ascending: false })
      .limit(8)
    const recentes = (msgs || []).slice().reverse()
    const ultimaDoCliente = (msgs || []).find((m: any) => m.sender === 'client')
    const horasSemResposta = ultimaDoCliente
      ? Math.floor((Date.now() - new Date(ultimaDoCliente.created_at).getTime()) / 3_600_000)
      : null

    // Disponibilidade só é afirmada quando o estoque confirma (regra: nunca inventar).
    let veiculoDisponivel: boolean | null = null
    let veiculoTexto: string | null = lead.veiculo_interesse || null
    if (lead.veiculo_id) {
      const { data: v } = await admin
        .from('veiculos')
        .select('marca, modelo, ano, status')
        .eq('id', lead.veiculo_id)
        .maybeSingle()
      if (v) {
        veiculoDisponivel = v.status === 'disponivel'
        veiculoTexto = veiculoTexto || [v.marca, v.modelo, v.ano].filter(Boolean).join(' ')
      }
    }

    // Simulação de financiamento: a tabela não tem lead_id, o vínculo é pelo telefone.
    let simulacao: Fatos['simulacao'] = null
    const fone = soDigitos(lead.telefone).slice(-9)
    if (fone.length >= 8) {
      const { data: sim } = await admin
        .from('simulacoes')
        .select('prazo_meses, entrada_percentual')
        .ilike('cliente_telefone', `%${fone}%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (sim)
        simulacao = { prazoMeses: sim.prazo_meses, entradaPercentual: sim.entrada_percentual }
    }

    let agendamento: string | null = null
    const { data: ag } = await admin
      .from('agendamentos_visita')
      .select('data_hora, tipo')
      .eq('lead_id', leadId)
      .gte('data_hora', new Date().toISOString())
      .order('data_hora', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (ag) {
      agendamento = `${ag.tipo || 'visita'} em ${new Date(ag.data_hora).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
    }

    const fatos: Fatos = {
      nome: lead.nome,
      veiculo: veiculoTexto,
      veiculoDisponivel,
      anuncioTitulo: lead.anuncio_titulo,
      anuncioTexto: lead.anuncio_texto,
      formaPagamento: lead.forma_pagamento,
      carroDoCliente: [lead.carro_marca, lead.carro_modelo, lead.carro_ano]
        .filter(Boolean)
        .join(' '),
      resumo: lead.ai_summary,
      observacoes: lead.observacoes,
      temperatura: lead.temperatura,
      origem: lead.origem,
      simulacao,
      agendamento,
      ultimasMensagens: recentes.map((m: any) => ({
        quem: m.sender === 'client' ? 'cliente' : m.sender === 'human' ? 'atendente' : 'clara',
        texto: m.message_text || '',
      })),
    }

    const caso = escolherCaso(fatos)
    const { instrucao, usados } = montarInstrucao(fatos)

    // Tom e regras da Clara vêm do prompt oficial (só leitura; nada aqui altera ai_prompts_config).
    const { data: promptConfig } = await admin
      .from('ai_prompts_config')
      .select('prompt_text')
      .eq('slug', 'sdr_whatsapp')
      .maybeSingle()
    const systemPrompt =
      (promptConfig?.prompt_text || 'Você é a Adriana, SDR digital da Carro e Cia Veículos.') +
      '\n\nNesta tarefa você NÃO usa ferramentas: apenas escreve o texto da mensagem.'

    let texto = ''
    let fonte: 'ia' | 'reserva' = 'ia'
    try {
      const r = await gemini.generate(instrucao, { systemPrompt, thinkingLevel: 'minimal' })
      texto = limparTexto(r.text)
    } catch (err: any) {
      console.error('Falha ao gerar abertura:', err?.message)
    }
    // Proteções: vazio, com preço ou longo demais → texto de reserva simples e seguro.
    if (!texto || temPreco(texto)) {
      texto = mensagemReserva(fatos)
      fonte = 'reserva'
    }

    const dentro = dentroDaJanela(ultimaDoCliente?.created_at)
    return json({
      texto,
      caso,
      dentro_da_janela: dentro,
      horas_sem_resposta: horasSemResposta,
      // Fora da janela de 24 h só template aprovado passa (a Meta recusa texto livre).
      template: { nome: 'retomar_conversa', parametros: [primeiroNome(lead.nome)] },
      usados,
      fonte,
    })
  } catch (err: any) {
    console.error('Erro em clara-sugerir-abertura:', err?.message)
    return json({ error: 'Não foi possível sugerir a mensagem agora.' }, 500)
  }
})
