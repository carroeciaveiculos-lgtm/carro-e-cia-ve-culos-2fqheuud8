import { supabase } from '@/lib/supabase/client'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import type { LeadCandidato } from '@/lib/vendas-pares'
import { buscarTodasAsPaginas } from '@/services/leads'

// Registro de vendas (21/12/2026). A tabela `vendas` guarda carro, valor negociado, data,
// pagamento e o lead de origem; leads.veiculo_id continua sendo o carro comprado quando o lead
// está fechado (usado por outras telas). Gravação sempre pelas funções do banco, tudo ou nada.

export interface VeiculoParaVenda {
  id: string
  marca: string | null
  modelo: string | null
  versao: string | null
  ano_modelo: number | null
  placa: string | null
  status: string | null
  data_venda: string | null
  preco_venda: number | null
}

export interface DadosVenda {
  veiculoId: string | null
  veiculoDescricao?: string | null
  leadId: string | null
  motivoSemLead: string | null
  motivoTexto: string | null
  valor: number | null
  formaPagamento: string | null
  trocaDescricao: string | null
  trocaValor: number | null
}

export interface Venda {
  id: string
  veiculo_id: string | null
  lead_id: string | null
  motivo_sem_lead: string | null
  motivo_texto: string | null
  data_venda: string
  valor_negociado: number | null
  forma_pagamento: string | null
  troca_descricao: string | null
  troca_valor: number | null
}

const CAMPOS_VEICULO =
  'id, marca, modelo, versao, ano_modelo, placa, status, data_venda, preco_venda'
const CAMPOS_LEAD =
  'id, nome, telefone, veiculo_interesse, status, created_at, updated_at, veiculo_id'

// P0001 = recusa escrita em português na própria função do banco.
const textoErro = (error: { code?: string; message: string }) =>
  error.code === 'P0001' ? error.message : mensagemErroAmigavel(error)

/** Carros que podem ser a venda: os do estoque e os vendidos nos últimos 60 dias. */
export const getVeiculosParaVenda = async () => {
  const desde = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('veiculos')
    .select(CAMPOS_VEICULO)
    .or(`status.eq.disponivel,and(status.eq.vendido,data_venda.gte.${desde})`)
    .order('marca')
  return { data: (data as VeiculoParaVenda[] | null) ?? null, error }
}

/**
 * Registra a venda de agora: o carro do estoque vira "vendido" (sai da vitrine e dos portais), o
 * lead vai para "Vendas" e o valor fica guardado. Se algo falhar, nada é gravado.
 */
export const registrarVenda = async (v: DadosVenda): Promise<{ error: string | null }> => {
  const { error } = await supabase.rpc('registrar_venda', {
    p_veiculo_id: v.veiculoId as string,
    p_lead_id: v.leadId as string,
    p_valor: v.valor as number,
    p_forma_pagamento: v.formaPagamento as string,
    p_motivo_sem_lead: v.motivoSemLead ?? undefined,
    p_motivo_texto: v.motivoTexto ?? undefined,
    p_veiculo_descricao: v.veiculoDescricao ?? undefined,
    p_troca_descricao: v.trocaDescricao ?? undefined,
    p_troca_valor: v.trocaValor ?? undefined,
  })
  return { error: error ? textoErro(error) : null }
}

/** Venda antiga (só gestão): liga ao lead com a data real, sem avisar a Meta. */
export const conciliarVenda = async (
  v: Omit<DadosVenda, 'veiculoId' | 'veiculoDescricao'> & { veiculoId: string; dataVenda: string },
): Promise<{ error: string | null }> => {
  const { error } = await supabase.rpc('conciliar_venda', {
    p_veiculo_id: v.veiculoId,
    p_data_venda: v.dataVenda,
    p_lead_id: v.leadId ?? undefined,
    p_motivo_sem_lead: v.motivoSemLead ?? undefined,
    p_motivo_texto: v.motivoTexto ?? undefined,
    p_valor: v.valor ?? undefined,
    p_forma_pagamento: v.formaPagamento ?? undefined,
    p_troca_descricao: v.trocaDescricao ?? undefined,
    p_troca_valor: v.trocaValor ?? undefined,
  })
  return { error: error ? textoErro(error) : null }
}

/** Carros vendidos, vendas registradas e leads que citaram algum carro, para a conciliação. */
export const getDadosConciliacao = async () => {
  const [veiculos, vendas, leads] = await Promise.all([
    supabase
      .from('veiculos')
      .select(CAMPOS_VEICULO)
      .eq('status', 'vendido')
      .order('data_venda', { ascending: false, nullsFirst: false }),
    supabase
      .from('vendas')
      .select(
        'id, veiculo_id, lead_id, motivo_sem_lead, motivo_texto, data_venda, valor_negociado, forma_pagamento, troca_descricao, troca_valor',
      )
      .is('cancelada_em', null),
    buscarTodasAsPaginas<LeadCandidato>(() =>
      supabase
        .from('leads')
        .select(CAMPOS_LEAD)
        .or('veiculo_interesse.not.is.null,veiculo_id.not.is.null')
        .order('id'),
    ),
  ])
  const error = veiculos.error || vendas.error || leads.error
  return {
    data: error
      ? null
      : {
          veiculos: (veiculos.data as VeiculoParaVenda[]) || [],
          vendas: (vendas.data as Venda[]) || [],
          leads: leads.data || [],
        },
    error,
  }
}

export const getLeadsPorId = async (ids: string[]) => {
  if (ids.length === 0) return { data: [] as LeadCandidato[], error: null }
  const { data, error } = await supabase.from('leads').select(CAMPOS_LEAD).in('id', ids)
  return { data: (data as LeadCandidato[] | null) ?? null, error }
}

/** Busca lead por nome, telefone ou carro. Cada um só encontra os leads que já pode ver. */
export const buscarLeadsParaVenda = async (termo: string) => {
  // Vírgula, parêntese, aspas, % e afins têm significado no filtro: saem do texto.
  const texto = termo.replace(/[^\p{L}\p{N}@.-]+/gu, ' ').trim()
  if (texto.length < 2) return { data: [] as LeadCandidato[], error: null }
  const filtros = [`nome.ilike."%${texto}%"`, `veiculo_interesse.ilike."%${texto}%"`]
  const digitos = termo.replace(/\D/g, '')
  if (digitos.length >= 4) filtros.push(`telefone.ilike."%${digitos}%"`)
  const { data, error } = await supabase
    .from('leads')
    .select(CAMPOS_LEAD)
    .or(filtros.join(','))
    .order('created_at', { ascending: false })
    .limit(20)
  return { data: (data as LeadCandidato[] | null) ?? null, error }
}
