import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

// Botão "Fazer backup agora" (17/12/2026). Só administrador e gerente.
// Não faz a cópia aqui: o Supabase não roda pg_dump. Registra o pedido em
// backups_execucoes e dispara o robô do GitHub (.github/workflows/backup-diario.yml),
// que gera a cópia criptografada, guarda no R2 e chama a backup-aviso.
// Ver docs/backup-diario.md.

const REPO = 'carroeciaveiculos-lgtm/carro-e-cia-ve-culos-2fqheuud8'
const WORKFLOW = 'backup-diario.yml'
const INTERVALO_MINIMO_MIN = 30

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ ok: false, erro: 'Método não permitido.' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const auth = req.headers.get('Authorization') ?? ''
    if (!auth.startsWith('Bearer ')) return json({ ok: false, erro: 'Faça login no painel.' }, 401)

    const usuario = createClient(url, anonKey, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const {
      data: { user },
    } = await usuario.auth.getUser()
    if (!user) return json({ ok: false, erro: 'Faça login no painel.' }, 401)

    const { data: podeFazer, error: erroNivel } = await usuario.rpc('usuario_tem_nivel', {
      niveis: ['admin_master', 'gerente'],
    })
    if (erroNivel || podeFazer !== true) {
      return json({ ok: false, erro: 'Só administrador ou gerente pode fazer backup.' }, 403)
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    // Evita dois backups ao mesmo tempo (duplo clique, duas pessoas).
    const desde = new Date(Date.now() - INTERVALO_MINIMO_MIN * 60_000).toISOString()
    const { data: emAndamento } = await admin
      .from('backups_execucoes')
      .select('id')
      .in('status', ['solicitado', 'rodando'])
      .gte('criado_em', desde)
      .limit(1)
    if (emAndamento && emAndamento.length > 0) {
      return json(
        { ok: false, erro: 'Já existe um backup em andamento. Aguarde alguns minutos.' },
        409,
      )
    }

    const token = Deno.env.get('GITHUB_BACKUP_TOKEN')
    if (!token) {
      return json(
        { ok: false, erro: 'Backup ainda não configurado (falta a chave do GitHub).' },
        503,
      )
    }

    const { data: linha, error: erroInsert } = await admin
      .from('backups_execucoes')
      .insert({ origem: 'botao', status: 'solicitado', solicitado_por: user.id })
      .select('id')
      .single()
    if (erroInsert || !linha) {
      console.error('backup-agora: falha ao registrar', erroInsert?.message)
      return json({ ok: false, erro: 'Não foi possível registrar o pedido de backup.' }, 500)
    }

    const resp = await fetch(
      `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main', inputs: { execucao_id: linha.id } }),
      },
    )
    if (!resp.ok) {
      const texto = (await resp.text()).slice(0, 300)
      console.error('backup-agora: GitHub recusou', resp.status, texto)
      await admin
        .from('backups_execucoes')
        .update({ status: 'erro', erro: `GitHub recusou o disparo (HTTP ${resp.status})` })
        .eq('id', linha.id)
      return json({ ok: false, erro: 'Não foi possível iniciar o backup. Tente de novo.' }, 502)
    }

    return json({ ok: true, execucao_id: linha.id })
  } catch (err) {
    console.error('backup-agora:', (err as Error).message)
    return json({ ok: false, erro: 'Erro inesperado ao pedir o backup.' }, 500)
  }
})
