// Importar leads de planilha (17/12/2026). Só administrador e gerente usam (a tela esconde o botão
// dos outros cargos; o banco já limita o que cada um grava). O lead importado entra com
// source = 'importacao_planilha' e a Clara desligada: nenhuma mensagem sai para o cliente,
// nenhum aviso de lead novo vai para a equipe (ver migration 20261217160200).

import { supabase } from '@/lib/supabase/client'
import {
  SOURCE_IMPORTACAO,
  variantesDoTelefone,
  type LeadParaImportar,
  type VendedorPlanilha,
} from '@/lib/planilha-leads'

export const listarVendedoresAtivos = async () => {
  const { data, error } = await supabase
    .from('usuarios')
    .select('id, nome')
    .eq('ativo', true)
    .order('nome')
  return { data: (data || []) as VendedorPlanilha[], error }
}

/** Números da planilha que já estão em algum lead do CRM (qualquer etapa). */
export const telefonesJaNoCrm = async (telefones: string[]) => {
  const existentes = new Set<string>()
  const todos = telefones.flatMap(variantesDoTelefone)
  for (let i = 0; i < todos.length; i += 150) {
    const { data, error } = await supabase
      .from('leads')
      .select('telefone')
      .in('telefone', todos.slice(i, i + 150))
    if (error) return { data: existentes, error }
    for (const l of data || []) if (l.telefone) existentes.add(l.telefone)
  }
  // Devolve os números da planilha (na forma normalizada) que bateram com alguma variante.
  const repetidos = new Set(
    telefones.filter((t) => variantesDoTelefone(t).some((v) => existentes.has(v))),
  )
  return { data: repetidos, error: null }
}

/** Grava em lotes de 100. Para no primeiro erro e diz quantos já entraram. */
export const gravarLeadsImportados = async (
  leads: LeadParaImportar[],
  aoAvancar?: (gravados: number) => void,
) => {
  let gravados = 0
  for (let i = 0; i < leads.length; i += 100) {
    const lote = leads.slice(i, i + 100).map((l) => ({
      nome: l.nome,
      telefone: l.telefone,
      email: l.email,
      status: l.status,
      origem: l.origem,
      responsavel_id: l.responsavel_id,
      veiculo_interesse: l.veiculo_interesse,
      temperatura: l.temperatura,
      motivo_perda: l.motivo_perda,
      observacoes: l.observacoes,
      ...(l.created_at ? { created_at: l.created_at } : {}),
      tipo: 'compra',
      source: SOURCE_IMPORTACAO,
      ai_enabled: false,
    }))
    const { error } = await supabase.from('leads').insert(lote)
    if (error) return { data: gravados, error }
    gravados += lote.length
    aoAvancar?.(gravados)
  }
  return { data: gravados, error: null }
}
