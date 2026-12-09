import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

const NIVEIS_VALIDOS = ['admin_master', 'gerente', 'operador', 'bloqueado']

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// A Auth e o Postgres devolvem mensagem em inglês — traduz os casos comuns
// pra quem está usando o painel não ver um erro em código (achado 17/08/2026).
function traduzErro(msg: string | undefined): string {
  if (!msg) return 'Falha ao criar usuário. Tente novamente.'
  const m = msg.toLowerCase()
  if (m.includes('already been registered') || m.includes('already registered')) {
    return 'Já existe um usuário cadastrado com esse e-mail.'
  }
  if (m.includes('usuarios_email_key') || m.includes('duplicate key')) {
    return 'Já existe um usuário cadastrado com esse e-mail.'
  }
  if (m.includes('password should be at least') || m.includes('password is too short')) {
    return 'Senha muito curta — use pelo menos 8 caracteres.'
  }
  // 07/12/2026: a Auth exige minúscula + maiúscula + número + símbolo; a mensagem vinha em inglês.
  if (m.includes('password should contain')) {
    return 'Senha fraca: use no mínimo 8 caracteres com letra minúscula, maiúscula, número e símbolo (ex.: !@#$%).'
  }
  if (
    m.includes('unable to validate email') ||
    m.includes('invalid email') ||
    m.includes('invalid format')
  ) {
    return 'E-mail em formato inválido.'
  }
  if (m.includes('rate limit')) {
    return 'Muitas tentativas em pouco tempo — aguarde um minuto e tente de novo.'
  }
  return msg
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const authHeader = req.headers.get('Authorization') ?? ''

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
    } = await callerClient.auth.getUser()

    if (!caller) return jsonResponse({ error: 'Não autenticado' }, 401)

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: callerRow } = await adminClient
      .from('usuarios')
      .select('nivel')
      .eq('id', caller.id)
      .single()

    if (callerRow?.nivel !== 'admin_master') {
      return jsonResponse({ error: 'Apenas administradores master podem criar usuários' }, 403)
    }

    const { nome, email, senha, nivel, setorIds, whatsapp, endereco } = await req.json()

    if (!nome || !email || !senha) {
      return jsonResponse({ error: 'Nome, e-mail e senha são obrigatórios' }, 400)
    }
    // Nível vem do navegador: só aceita os que o painel conhece (antes qualquer texto era gravado).
    if (nivel && !NIVEIS_VALIDOS.includes(nivel)) {
      return jsonResponse({ error: 'Nível de acesso inválido' }, 400)
    }
    const whatsappLimpo = typeof whatsapp === 'string' ? whatsapp.replace(/\D/g, '') : ''
    if (whatsappLimpo && !/^\d{10,15}$/.test(whatsappLimpo)) {
      return jsonResponse({ error: 'WhatsApp em formato inválido' }, 400)
    }
    if (senha.length < 8) {
      return jsonResponse({ error: 'Senha precisa ter no mínimo 8 caracteres' }, 400)
    }
    // Mesma regra da Auth (07/12/2026): minúscula, maiúscula, número e 1 símbolo da lista dela.
    // Barra invertida (92) e acento grave (96) por código, para não depender de escape.
    const SIMBOLOS =
      "!@#$%^&*()_+-=[]{};'" + String.fromCharCode(92) + ':"|<>?,./' + String.fromCharCode(96) + '~'
    const senhaTexto = String(senha)
    const foraDaLista = [...senhaTexto].some(
      (ch) => !/[A-Za-z0-9]/.test(ch) && !SIMBOLOS.includes(ch),
    )
    if (
      foraDaLista ||
      !/[a-z]/.test(senhaTexto) ||
      !/[A-Z]/.test(senhaTexto) ||
      !/[0-9]/.test(senhaTexto) ||
      ![...senhaTexto].some((ch) => SIMBOLOS.includes(ch))
    ) {
      return jsonResponse(
        {
          error: `Senha fraca: use no mínimo 8 caracteres com letra minúscula, maiúscula, número e um símbolo desta lista: ${[...SIMBOLOS].join(' ')} (sem espaço, acento ou ç).`,
        },
        400,
      )
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { nome },
    })

    if (createErr || !created.user) {
      return jsonResponse({ error: traduzErro(createErr?.message) }, 400)
    }

    const { error: insertErr } = await adminClient.from('usuarios').insert({
      id: created.user.id,
      nome,
      email,
      nivel: nivel || 'operador',
    })

    if (insertErr) {
      await adminClient.auth.admin.deleteUser(created.user.id)
      return jsonResponse({ error: traduzErro(insertErr.message) }, 400)
    }

    const enderecoLimpo = typeof endereco === 'string' ? endereco.trim() : ''
    if (whatsappLimpo || enderecoLimpo) {
      const { error: dadosErr } = await adminClient.from('usuarios_dados_pessoais').insert({
        usuario_id: created.user.id,
        whatsapp: whatsappLimpo || null,
        endereco: enderecoLimpo || null,
      })
      if (dadosErr) {
        // Usuário já existe; só avisa — o admin preenche WhatsApp/endereço depois em Editar.
        console.error('[criar-usuario-admin] falha ao salvar WhatsApp/endereço:', dadosErr.message)
        return jsonResponse({
          success: true,
          id: created.user.id,
          warning:
            'O usuário foi criado, mas não foi possível salvar o WhatsApp e o endereço. Preencha depois em Editar.',
        })
      }
    }

    if (Array.isArray(setorIds) && setorIds.length > 0) {
      const { error: setorErr } = await adminClient
        .from('usuario_setores')
        .insert(setorIds.map((setor_id: string) => ({ usuario_id: created.user.id, setor_id })))
      if (setorErr) {
        // Usuário e permissões básicas já foram criados — não desfaz tudo por
        // causa só do vínculo de setor, só avisa pra corrigir manualmente.
        console.error('[criar-usuario-admin] falha ao vincular setores:', setorErr.message)
        return jsonResponse({
          success: true,
          id: created.user.id,
          warning:
            'O usuário foi criado, mas não foi possível vincular os setores. Vincule depois em Editar.',
        })
      }
    }

    return jsonResponse({ success: true, id: created.user.id })
  } catch (e) {
    return jsonResponse({ error: traduzErro(e instanceof Error ? e.message : String(e)) }, 500)
  }
})
