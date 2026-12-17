import { supabase } from '@/lib/supabase/client'

// Editar, excluir e corrigir mensagens do chat de Conversas (17/12/2026).
// As regras de quem pode o quê ficam no banco (gatilho conversation_history_trava_edicao):
// aqui só se pede a mudança. Excluir NÃO apaga a linha, só a esconde (excluida_em).

export const editarNotaInterna = async (id: string, texto: string) => {
  const { data, error } = await supabase
    .from('conversation_history')
    .update({ message_text: texto } as never)
    .eq('id', id)
    .select('id')
  return { data, error }
}

export const excluirNotaInterna = async (id: string) => {
  const { data, error } = await supabase
    .from('conversation_history')
    .update({ excluida_em: new Date().toISOString() } as never)
    .eq('id', id)
    .select('id')
  return { data, error }
}

export const marcarMensagemCorrigida = async (id: string) => {
  const { data, error } = await supabase
    .from('conversation_history')
    .update({ corrigida_em: new Date().toISOString() } as never)
    .eq('id', id)
    .select('id')
  return { data, error }
}
