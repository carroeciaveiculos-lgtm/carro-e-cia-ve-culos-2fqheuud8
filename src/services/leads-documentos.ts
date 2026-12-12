import { supabase } from '@/lib/supabase/client'

// Link temporário (5 minutos) de um arquivo do bucket privado `leads-documentos`. A regra de
// acesso está no banco (policy em storage.objects): só quem enxerga o lead consegue gerar o link.
export const getUrlDocumentoLead = async (caminho: string, baixarComo?: string) => {
  const { data, error } = await supabase.storage
    .from('leads-documentos')
    .createSignedUrl(caminho, 300, baixarComo ? { download: baixarComo } : undefined)
  return { data, error }
}
