import { supabase } from '@/lib/supabase/client'
import type { LeadFechadoPar, VeiculoVendidoPar } from '@/lib/vendas-pares'

// Vínculo "lead fechado ↔ veículo vendido" (15/12/2026). O vínculo usa o campo
// que já existe, leads.veiculo_id: no lead fechado ele passa a ser o carro
// comprado. Nenhuma tabela nova.

export interface VeiculoParaVenda {
  id: string
  marca: string | null
  modelo: string | null
  versao: string | null
  ano_modelo: number | null
  placa: string | null
  status: string | null
  data_venda: string | null
}

/** Carros que podem ser a venda: os do estoque e os vendidos nos últimos 60 dias. */
export const getVeiculosParaVenda = async () => {
  const desde = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('veiculos')
    .select('id, marca, modelo, versao, ano_modelo, placa, status, data_venda')
    .or(`status.eq.disponivel,and(status.eq.vendido,data_venda.gte.${desde})`)
    .order('marca')
  return { data: (data as VeiculoParaVenda[] | null) ?? null, error }
}

/**
 * Fecha o lead e liga ao carro. Se o carro ainda está no estoque, ele é marcado
 * como vendido (o mesmo que o botão "Vender" do Estoque: sai da vitrine e dos
 * portais, e o banco grava a data da venda). Sem carro, só fecha o lead.
 */
export const registrarVendaDoLead = async (
  leadId: string,
  veiculo: Pick<VeiculoParaVenda, 'id' | 'status'> | null,
) => {
  if (veiculo && veiculo.status === 'disponivel') {
    const { error } = await supabase
      .from('veiculos')
      .update({ status: 'vendido' })
      .eq('id', veiculo.id)
    if (error) return { error }
  }
  const campos: { status: string; veiculo_id?: string } = { status: 'fechado' }
  if (veiculo) campos.veiculo_id = veiculo.id
  const { error } = await supabase.from('leads').update(campos).eq('id', leadId)
  return { error }
}

/** Dados para sugerir pares nas vendas antigas (só leads fechados e carros vendidos). */
export const getDadosParesVendas = async () => {
  const [leads, veiculos] = await Promise.all([
    supabase
      .from('leads')
      .select('id, nome, veiculo_interesse, updated_at, veiculo_id')
      .eq('status', 'fechado'),
    supabase
      .from('veiculos')
      .select('id, marca, modelo, placa, data_venda')
      .eq('status', 'vendido'),
  ])
  const error = leads.error || veiculos.error
  return {
    data: error
      ? null
      : {
          leads: (leads.data as LeadFechadoPar[]) || [],
          veiculos: (veiculos.data as VeiculoVendidoPar[]) || [],
        },
    error,
  }
}

/** Confirmação humana de um par antigo: grava o carro no lead (o carro já está vendido). */
export const confirmarParVenda = async (leadId: string, veiculoId: string) => {
  const { error } = await supabase
    .from('leads')
    .update({ veiculo_id: veiculoId })
    .eq('id', leadId)
    .eq('status', 'fechado')
  return { error }
}
