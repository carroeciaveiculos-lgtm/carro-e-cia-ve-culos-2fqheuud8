import { supabase } from '@/lib/supabase/client'

// "Iniciar nova conversa" do Conversador (16/12/2026). Nada aqui manda mensagem ao cliente:
// só procura/cria o lead. A primeira mensagem sai pelo "Enviar Template" da conversa
// (o WhatsApp exige modelo aprovado para falar com quem ainda não escreveu).

const db = supabase as any

// Lead ATIVO com esse telefone (com e sem o 9º dígito), mesmo que seja de outro vendedor.
// Função do banco lead_ativo_por_telefone (migration 20261216210000).
export const buscarLeadAtivoPorTelefone = async (telefone: string) => {
  const { data, error } = await db.rpc('lead_ativo_por_telefone', { p_telefone: telefone })
  const linha = Array.isArray(data) ? data[0] : null
  return {
    data: linha ? { leadId: linha.lead_id as string, possoAbrir: !!linha.posso_abrir } : null,
    error,
  }
}

export const criarLeadDaConversa = async ({
  nome,
  telefone,
  veiculo,
  responsavelId,
}: {
  nome: string
  telefone: string
  veiculo: string | null
  responsavelId: string
}) => {
  const { data, error } = await supabase
    .from('leads')
    .insert([
      {
        nome,
        telefone,
        veiculo_interesse: veiculo,
        origem: 'manual',
        // `tipo` é obrigatório no banco e não tem valor padrão.
        tipo: 'compra',
        status: 'novo',
        // O operador só enxerga os leads dele: quem abre a conversa vira o responsável.
        responsavel_id: responsavelId,
      } as any,
    ])
    .select('*')
    .single()
  return { data, error }
}

export const buscarLeadPorId = async (id: string) => {
  const { data, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle()
  return { data, error }
}
