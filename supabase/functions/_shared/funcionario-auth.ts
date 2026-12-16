import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized } from './internal-auth.ts'

/**
 * Bloco C (16/12/2026): libera a função só para funcionário ATIVO logado no painel
 * (confere no banco com eh_funcionario_ativo, usando o login de quem chamou)
 * ou para chamada interna com x-internal-secret.
 * Visitante sem login (chave pública) não passa: o papel anon não executa eh_funcionario_ativo.
 */
export async function isFuncionarioAtivoOuInterno(req: Request): Promise<boolean> {
  if (isInternalRequestAuthorized(req)) return true
  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return false
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) return false
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.rpc('eh_funcionario_ativo')
  return !error && data === true
}
