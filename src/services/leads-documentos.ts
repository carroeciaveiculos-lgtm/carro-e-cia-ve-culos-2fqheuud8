import { supabase } from '@/lib/supabase/client'
import { lerMarcadorArquivo, type ArquivoDoLead } from '@/lib/lead-arquivo'

// Link temporário (5 minutos) de um arquivo do bucket privado `leads-documentos`. A regra de
// acesso está no banco (policy em storage.objects): só quem enxerga o lead consegue gerar o link.
export const getUrlDocumentoLead = async (caminho: string, baixarComo?: string) => {
  const { data, error } = await supabase.storage
    .from('leads-documentos')
    .createSignedUrl(caminho, 300, baixarComo ? { download: baixarComo } : undefined)
  return { data, error }
}

export type DocumentoDoLead = ArquivoDoLead & { id: string; enviadoEm: string }

// Arquivos que o cliente mandou pelo WhatsApp: saem do marcador gravado na conversa
// (conversation_history). Só o que o cliente enviou; o filtro por lead é o da própria RLS.
export const listarDocumentosDoLead = async (leadId: string) => {
  const { data, error } = await supabase
    .from('conversation_history')
    .select('id, message_text, created_at')
    .eq('lead_id', leadId)
    .eq('sender', 'client')
    .like('message_text', '[ARQUIVO]%')
    .order('created_at', { ascending: false })
    .limit(100)

  const documentos: DocumentoDoLead[] = []
  for (const linha of data ?? []) {
    const arquivo = lerMarcadorArquivo(linha.message_text)
    // Só aceita arquivo cujo caminho começa pelo id deste lead.
    if (arquivo && arquivo.caminho.startsWith(`${leadId}/`)) {
      documentos.push({ ...arquivo, id: String(linha.id), enviadoEm: linha.created_at })
    }
  }
  return { data: documentos, error }
}

// "Gerar resumo com IA" (função resumir-lead, gasta IA só no clique). Devolve texto ou motivo.
export const gerarResumoDoLead = async (leadId: string) => {
  const { data, error } = await supabase.functions.invoke('resumir-lead', {
    body: { lead_id: leadId },
  })
  if (error) {
    let motivo = 'Não foi possível gerar o resumo agora.'
    try {
      const corpo = await (error as any).context?.json?.()
      if (corpo?.error) motivo = corpo.error
    } catch {
      /* mantém a mensagem padrão */
    }
    return { resumo: null as string | null, erro: motivo }
  }
  return { resumo: (data?.summary ?? null) as string | null, erro: null as string | null }
}
