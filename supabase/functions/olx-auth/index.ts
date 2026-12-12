import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

// Conexão OAuth 2.0 com a OLX (08/12/2026). Ver docs/olx-integracao.md.
//
// Dois usos na MESMA function, porque a OLX só aceita o endereço cadastrado no registro do
// aplicativo (…/functions/v1/olx-auth):
//   • GET ?code=…&state=…  → retorno do login da OLX (vem do navegador, SEM JWT). Confere o
//     `state` guardado, troca o código pelo token e guarda o token no banco.
//   • POST (painel, COM sessão de admin) → { action: 'status' | 'get_auth_url' }.
//
// verify_jwt = false (o retorno da OLX não leva JWT); o POST valida a sessão aqui dentro e
// só aceita admin_master ou gerente. O token nunca volta para o navegador.
//
// Segredos (cadastrados pela Adriana no Supabase, nunca no código): OLX_CLIENT_ID,
// OLX_CLIENT_SECRET. Opcional: OLX_SCOPE (padrão "autoupload"; separar por espaço).
// A OLX NÃO documenta renovação nem validade do token — só devolve access_token.

const OLX_AUTH = 'https://auth.olx.com.br/oauth'
const OLX_TOKEN = 'https://auth.olx.com.br/oauth/token'
const NIVEIS_PERMITIDOS = ['admin_master', 'gerente']
const STATE_VALIDADE_MS = 10 * 60 * 1000

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const pagina = (titulo: string, texto: string, ok: boolean) =>
  new Response(
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:40px">
<h2 style="color:${ok ? '#2E7D32' : '#C62828'}">${titulo}</h2><p>${texto}</p></body></html>`,
    { status: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const clientId = Deno.env.get('OLX_CLIENT_ID')
  const clientSecret = Deno.env.get('OLX_CLIENT_SECRET')
  const redirectUri = `${supabaseUrl}/functions/v1/olx-auth`

  try {
    // ── Retorno do login da OLX ────────────────────────────────────────────
    if (req.method === 'GET') {
      const url = new URL(req.url)
      const code = url.searchParams.get('code')
      const state = url.searchParams.get('state')
      const erro = url.searchParams.get('error')

      if (erro) {
        return pagina(
          'Conexão com a OLX não concluída',
          'A autorização foi negada ou cancelada. Feche esta janela e tente conectar de novo pelo painel.',
          false,
        )
      }
      if (!code || !state) {
        return pagina(
          'Endereço de retorno da OLX',
          'Esta página recebe o retorno do login da OLX. Para conectar, use o botão “Conectar OLX” no painel.',
          false,
        )
      }
      if (!clientId || !clientSecret) {
        return pagina(
          'OLX ainda não configurada',
          'As credenciais da OLX não foram cadastradas no sistema.',
          false,
        )
      }

      // Confere o `state` (impede que alguém de fora conecte uma conta por este endereço).
      const { data: cred } = await admin
        .from('olx_credenciais')
        .select('oauth_state, oauth_state_expira')
        .eq('id', 1)
        .maybeSingle()
      const valido =
        cred?.oauth_state &&
        cred.oauth_state === state &&
        cred.oauth_state_expira &&
        new Date(cred.oauth_state_expira).getTime() > Date.now()
      if (!valido) {
        return pagina(
          'Pedido de conexão expirado',
          'Este pedido de conexão não é mais válido. Volte ao painel e clique em “Conectar OLX” de novo.',
          false,
        )
      }

      const tokenRes = await fetch(OLX_TOKEN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      })
      const tokenData = await tokenRes.json().catch(() => ({}))
      if (!tokenRes.ok || !tokenData?.access_token) {
        await admin.from('logs_integracao').insert({
          portal: 'olx_auth',
          status: 'error',
          // Só o código de erro da OLX — nunca o corpo inteiro nem segredo.
          payload_erro: { etapa: 'troca_de_token', http: tokenRes.status, erro: tokenData?.error },
        })
        return pagina(
          'Não foi possível conectar a OLX',
          'A OLX recusou a troca de código. Tente conectar de novo; se repetir, avise o suporte.',
          false,
        )
      }

      // Guarda o token e invalida o `state` (uso único).
      await admin.from('olx_credenciais').upsert({
        id: 1,
        access_token: tokenData.access_token,
        conectado_em: new Date().toISOString(),
        oauth_state: null,
        oauth_state_expira: null,
        updated_at: new Date().toISOString(),
      })
      await admin.from('logs_integracao').insert({
        portal: 'olx_auth',
        status: 'success',
        payload_erro: { acao: 'oauth_exchange' },
      })
      return pagina(
        'OLX conectada com sucesso!',
        'Você já pode fechar esta janela e voltar ao painel.',
        true,
      )
    }

    // ── Chamadas do painel (exigem sessão de admin) ────────────────────────
    if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Não autenticado' }, 401)
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    })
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
      return json({ error: 'Só administrador ou gerente pode conectar a OLX.' }, 403)
    }

    const body = await req.json().catch(() => ({}))
    const configurado = Boolean(clientId && clientSecret)

    if (body?.action === 'status') {
      const { data: cred } = await admin
        .from('olx_credenciais')
        .select('access_token, conectado_em')
        .eq('id', 1)
        .maybeSingle()
      return json({
        configurado,
        conectado: Boolean(cred?.access_token),
        conectado_em: cred?.conectado_em ?? null,
      })
    }

    if (body?.action === 'get_auth_url') {
      if (!configurado) {
        return json(
          {
            error:
              'A OLX ainda não entregou o client_id e a chave de segurança, ou eles ainda não foram cadastrados no sistema.',
          },
          409,
        )
      }
      const state = crypto.randomUUID()
      await admin.from('olx_credenciais').upsert({
        id: 1,
        oauth_state: state,
        oauth_state_expira: new Date(Date.now() + STATE_VALIDADE_MS).toISOString(),
        updated_at: new Date().toISOString(),
      })
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId!,
        redirect_uri: redirectUri,
        scope: Deno.env.get('OLX_SCOPE') || 'autoupload',
        state,
      })
      return json({ auth_url: `${OLX_AUTH}?${params.toString()}` })
    }

    // 12/12/2026: cadastra na OLX o webhook que entrega as mensagens do CHAT (nome, e-mail e telefone do
    // comprador) à função olx-chat-webhook. Fonte: developers.olx.com.br/chat/receive_message.html.
    // MUDA O ESTADO NA OLX, por isso exige `confirmar: true`. A URL leva o segredo (?k=); o corpo
    // aceito pela OLX é { webhook } com no máximo 100 caracteres. Segredo e token nunca voltam ao
    // navegador nem entram no log.
    if (body?.action === 'registrar_chat') {
      if (body?.confirmar !== true) {
        return json({ error: 'Confirmação obrigatória: envie confirmar:true.' }, 400)
      }
      const segredo = Deno.env.get('OLX_CHAT_WEBHOOK_SECRET')
      if (!segredo) {
        return json(
          { error: 'O segredo OLX_CHAT_WEBHOOK_SECRET não está cadastrado no Supabase.' },
          409,
        )
      }
      const webhook = `${supabaseUrl}/functions/v1/olx-chat-webhook?k=${encodeURIComponent(segredo)}`
      if (webhook.length > 100) {
        return json(
          {
            error: `A URL do webhook tem ${webhook.length} caracteres; a OLX aceita no máximo 100.`,
          },
          409,
        )
      }
      const { data: cred } = await admin
        .from('olx_credenciais')
        .select('access_token')
        .eq('id', 1)
        .maybeSingle()
      if (!cred?.access_token) return json({ error: 'A conta OLX ainda não está conectada.' }, 409)

      const res = await fetch('https://apps.olx.com.br/autoservice/v1/chat', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cred.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ webhook }),
        signal: AbortSignal.timeout(15_000),
      })
      // 201 = cadastro novo; 200 = atualizado; 401 = token sem o escopo `chat` (ou inválido).
      const ok = res.status === 200 || res.status === 201
      await admin.from('logs_integracao').insert({
        portal: 'olx_auth',
        status: ok ? 'success' : 'error',
        payload_erro: { acao: 'registrar_chat', http: res.status },
      })
      return json(
        {
          ok,
          http: res.status,
          mensagem: ok
            ? res.status === 201
              ? 'Webhook de chat cadastrado na OLX.'
              : 'Webhook de chat atualizado na OLX.'
            : res.status === 401
              ? 'A OLX recusou o token (401). Provavelmente falta o escopo chat: reconecte a OLX.'
              : `A OLX respondeu ${res.status}.`,
        },
        ok ? 200 : 502,
      )
    }

    return json({ error: 'Ação inválida' }, 400)
  } catch (err) {
    await admin.from('logs_integracao').insert({
      portal: 'olx_auth',
      status: 'error',
      payload_erro: { etapa: 'geral', mensagem: err instanceof Error ? err.message : 'erro' },
    })
    return json({ error: 'Erro interno ao falar com a OLX.' }, 500)
  }
})
