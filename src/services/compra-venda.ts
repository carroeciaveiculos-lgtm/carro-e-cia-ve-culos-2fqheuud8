import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/types'
import type { CarroEstoque, Ficha, Lado, SituacaoPar } from '@/lib/compra-venda'

type FichaUpdate = Database['public']['Tables']['compra_venda_fichas']['Update']

export interface Andamento {
  id: number
  comprador_id: string
  vendedor_id: string
  situacao: SituacaoPar
  observacao: string | null
  registrado_em: string
  usuarios: { nome: string } | null
}

export interface DadosFicha {
  lado: Lado
  marca: string
  modelo: string
  versao: string | null
  ano: number | null
  km: number | null
  valor: number | null
  comissao_pct: number | null
  disponibilidade: string | null
  pendencias: string | null
}

export type NovaFicha = DadosFicha & { autorizado: boolean; autorizacao_forma: string | null }

export interface NovoLead {
  nome: string
  telefone: string
  origem: string
  tipo: string
  intencao: string
  ai_enabled: boolean
  responsavel_id: string | null
  veiculo_interesse: string | null
  forma_pagamento: string | null
  trade_in_car: string | null
  carro_marca: string | null
  carro_modelo: string | null
  carro_ano: string | null
  carro_km: string | null
}

export const getQuadro = async () => {
  const { data, error } = await supabase.rpc('compra_venda_quadro')
  return { data: (data ?? []) as Ficha[], error }
}

/** Do mais novo para o mais antigo: o primeiro de cada par é a situação atual. */
export const getAndamentos = async () => {
  const { data, error } = await supabase
    .from('compra_venda_andamentos')
    .select('id, comprador_id, vendedor_id, situacao, observacao, registrado_em, usuarios(nome)')
    .order('id', { ascending: false })
  return { data: (data ?? []) as unknown as Andamento[], error }
}

export const getEstoqueParaPares = async () => {
  const { data, error } = await supabase
    .from('veiculos')
    .select('id, marca, modelo, versao, ano_modelo, quilometragem, preco_venda')
    .eq('status', 'disponivel')
  return { data: (data ?? []) as CarroEstoque[], error }
}

export const getResponsaveis = async () => {
  const { data, error } = await supabase
    .from('usuarios')
    .select('id, nome')
    .eq('ativo', true)
    .neq('nivel', 'bloqueado')
    .order('nome')
  return { data: data ?? [], error }
}

export const getMarcas = async () => {
  const { data, error } = await supabase
    .from('wm_marcas')
    .select('nome_crm, codigo_wm')
    .order('nome_crm')
  return { data: data ?? [], error }
}

export const getModelos = async (codigoMarca: string) => {
  const { data, error } = await supabase
    .from('wm_modelos')
    .select('nome_crm')
    .eq('codigo_marca_wm', codigoMarca)
    .order('nome_crm')
  return { data: [...new Set((data ?? []).map((m) => m.nome_crm))], error }
}

/** Grava lead e fichas de uma vez. Com `leadId`, usa o lead que já existe, sem mudar nada nele. */
export const criarFichas = async (
  fichas: NovaFicha[],
  destino: { lead: NovoLead } | { leadId: string },
) => {
  const { data, error } = await supabase.rpc('compra_venda_criar', {
    p_lead: ('lead' in destino ? destino.lead : {}) as any,
    p_fichas: fichas as any,
    ...('leadId' in destino && { p_lead_id: destino.leadId }),
  })
  return { data, error }
}

const atualizar = async (id: string, dados: FichaUpdate) => {
  // Sem .select() a RLS devolveria sucesso mesmo sem alterar nada.
  const { error } = await supabase
    .from('compra_venda_fichas')
    .update(dados)
    .eq('id', id)
    .select('id')
    .single()
  return { error }
}

export const atualizarFicha = (id: string, dados: Omit<DadosFicha, 'lado'>) => atualizar(id, dados)

/** O banco carimba quem, quando e o prazo de 90 dias. */
export const autorizarFicha = (id: string, forma: string) =>
  atualizar(id, { autorizado: true, autorizacao_forma: forma })

export const cancelarAutorizacao = (id: string) =>
  atualizar(id, { autorizado: false, autorizacao_forma: null })

export const mudarSituacaoFicha = (id: string, situacao: 'ativa' | 'encerrada') =>
  atualizar(id, { situacao })

export const registrarAndamento = async (
  compradorId: string,
  vendedorId: string,
  situacao: SituacaoPar,
  observacao: string | null,
) => {
  const { error } = await supabase
    .from('compra_venda_andamentos')
    .insert({ comprador_id: compradorId, vendedor_id: vendedorId, situacao, observacao })
  return { error }
}
