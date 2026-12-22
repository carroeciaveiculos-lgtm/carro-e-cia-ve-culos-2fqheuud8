import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { GeminiClient } from '../_shared/gemini-client.ts'
import { isFuncionarioAtivoOuInterno } from '../_shared/funcionario-auth.ts'

// "Resumo com IA" do lead (08/12/2026, paridade com o Skalo: botão no cabeçalho do Conversador).
// A coluna leads.ai_summary existia e nenhuma function escrevia nela.
//
// Chamada pelo painel (usuário logado, verify_jwt = true) ao clicar no botão. Gasta tokens do
// Gemini só no clique. Manda ao modelo SÓ o texto da conversa: sem telefone, e-mail ou CPF.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const ROTULO: Record<string, string> = { client: 'Cliente', bot: 'Clara', human: 'Vendedor' }
const MAX_MENSAGENS = 80
const MAX_CHARS_MENSAGEM = 500

const INSTRUCAO = `Você resume atendimentos de uma revenda de veículos para o vendedor que vai assumir o lead.
Escreva em português do Brasil, em no máximo 6 linhas curtas, neste formato:
- Interesse: veículo(s) e o que o cliente busca
- Pagamento: à vista, financiamento ou troca (e o carro da troca, se citado)
- Situação: em que ponto a conversa está (visita marcada, esperando resposta, etc.)
- Objeções ou dúvidas do cliente
- Próximo passo recomendado
Use SOMENTE o que está na conversa. Se algo não foi dito, escreva "não informado". Não invente preço, prazo ou disponibilidade.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  // verify_jwt aceita a chave pública do site; aqui só passa quem é da equipe (22/12/2026).
  if (!(await isFuncionarioAtivoOuInterno(req))) return json({ error: 'Não autorizado' }, 401)

  const corpo = await req.json().catch(() => ({}))
  const leadId = String(corpo?.lead_id ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(leadId)) return json({ error: 'lead_id inválido' }, 400)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  const { data: msgs, error } = await supabase
    .from('conversation_history')
    .select('sender, message_text, created_at')
    .eq('lead_id', leadId)
    .in('sender', ['client', 'bot', 'human'])
    .order('created_at', { ascending: false })
    .limit(MAX_MENSAGENS)
  if (error) return json({ error: error.message }, 500)
  if (!msgs || msgs.length === 0) {
    return json({ error: 'Este lead ainda não tem conversa para resumir.' }, 400)
  }

  const conversa = [...msgs]
    .reverse()
    .map(
      (m: { sender: string; message_text: string | null }) =>
        `${ROTULO[m.sender] ?? m.sender}: ${(m.message_text ?? '').slice(0, MAX_CHARS_MENSAGEM)}`,
    )
    .join('\n')

  let resumo: string
  try {
    const gemini = new GeminiClient()
    const r = await gemini.generate(`Conversa:\n${conversa}`, {
      systemPrompt: INSTRUCAO,
      thinkingLevel: 'minimal',
      temperature: 0.2,
    })
    resumo = (r.text || '').trim()
  } catch (e) {
    console.error('[resumir-lead] falha na IA:', e)
    return json(
      { error: 'A IA não conseguiu gerar o resumo agora. Tente de novo em instantes.' },
      502,
    )
  }
  if (!resumo) return json({ error: 'A IA devolveu um resumo vazio. Tente de novo.' }, 502)

  const { error: erroGravar } = await supabase
    .from('leads')
    .update({ ai_summary: resumo })
    .eq('id', leadId)
  if (erroGravar) return json({ error: erroGravar.message }, 500)

  await supabase
    .from('lead_eventos')
    .insert({
      lead_id: leadId,
      tipo: 'resumo',
      descricao: 'Resumo com IA gerado',
      feito_por: 'Resumo com IA',
    })
    .then(({ error: e }: { error: { message: string } | null }) => {
      if (e) console.error('[resumir-lead] não registrou evento:', e.message)
    })

  return json({ ok: true, summary: resumo })
})
