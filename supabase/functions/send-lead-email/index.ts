import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || ''
const TO_EMAIL = 'contato@carroeciamotors.com.br'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const body = await req.json()
  // Bloco C (16/12/2026): o formulário é público; o texto do visitante não pode virar
  // HTML (link ou botão falso) dentro do e-mail que a equipe recebe.
  const esc = (v: unknown) =>
    String(v ?? '')
      .slice(0, 2000)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  const nome = esc(body.nome ?? '')
  const telefone = esc(body.telefone ?? '')
  const email = esc(body.email ?? 'Nao informado')
  const mensagem = esc(body.mensagem ?? 'Sem mensagem')
  const origem = esc(body.origem ?? '')
  const veiculo = esc(body.veiculo ?? 'Nao informado')

  const htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">' +
    '<div style="background:#C0392B;padding:20px;text-align:center">' +
    '<h1 style="color:white;margin:0">Carro e Cia Veiculos</h1>' +
    '<p style="color:#fff;margin:5px 0">Novo contato pelo site!</p>' +
    '</div>' +
    '<div style="padding:30px;background:#f9f9f9">' +
    '<h2 style="color:#C0392B">Dados do Lead</h2>' +
    '<p><b>Nome:</b> ' +
    nome +
    '</p>' +
    '<p><b>Telefone:</b> ' +
    telefone +
    '</p>' +
    '<p><b>E-mail:</b> ' +
    email +
    '</p>' +
    '<p><b>Veiculo:</b> ' +
    veiculo +
    '</p>' +
    '<p><b>Mensagem:</b> ' +
    mensagem +
    '</p>' +
    '<p><b>Origem:</b> ' +
    origem +
    '</p>' +
    '</div>' +
    '<div style="background:#1A1A1A;padding:15px;text-align:center">' +
    '<p style="color:#888;font-size:12px;margin:0">Carro e Cia Veiculos - Uberaba, MG</p>' +
    '</div>' +
    '</div>'

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + RESEND_API_KEY,
    },
    body: JSON.stringify({
      from: 'Carro e Cia Veículos <contato@carroeciamotors.com.br>',
      to: TO_EMAIL,
      subject: 'Novo Lead - ' + origem + ' | Carro e Cia',
      html: htmlBody,
    }),
  })

  const data = await res.json()

  return new Response(JSON.stringify({ success: true, data }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
