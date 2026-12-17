import { supabase } from '@/lib/supabase/client'

// Backup diário (17/12/2026). Tabela `backups_execucoes` (migration
// 20261217160000_backups_execucoes.sql), ainda fora de types.ts, por isso o cast.
// Só admin_master e gerente leem (RLS). O botão chama a function backup-agora,
// que dispara o robô do GitHub. Ver docs/backup-diario.md.

const db = supabase as any

export type BackupExecucao = {
  id: string
  criado_em: string
  concluido_em: string | null
  origem: 'agendado' | 'botao' | 'manual'
  ensaio: boolean
  status: 'solicitado' | 'rodando' | 'ok' | 'erro'
  tamanho_bytes: number | null
  arquivos_storage: number | null
  email_status: string | null
  erro: string | null
}

export const listarBackups = async (limite = 15) => {
  const { data, error } = await db
    .from('backups_execucoes')
    .select(
      'id, criado_em, concluido_em, origem, ensaio, status, tamanho_bytes, arquivos_storage, email_status, erro',
    )
    .order('criado_em', { ascending: false })
    .limit(limite)
  return { data: (data as BackupExecucao[] | null) ?? [], error }
}

export const pedirBackupAgora = async () => {
  const { data, error } = await supabase.functions.invoke('backup-agora', { body: {} })
  if (error) {
    // A function devolve { erro } em português; tenta mostrar essa mensagem.
    let mensagem = 'Não foi possível iniciar o backup.'
    try {
      const corpo = await (error as any).context?.json?.()
      if (corpo?.erro) mensagem = corpo.erro
    } catch {
      // mantém a mensagem padrão
    }
    return { data: null, error: { message: mensagem } }
  }
  return { data: data as { ok: boolean; execucao_id: string }, error: null }
}
