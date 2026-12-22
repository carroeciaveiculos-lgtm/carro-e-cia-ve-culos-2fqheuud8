import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/types'
import { buscarLeadAtivoPorTelefone } from '@/services/nova-conversa'

// Cadastro manual de lead (22/12/2026). Nada aqui manda mensagem ao cliente: a gravação só dispara
// os avisos normais de lead novo para a equipe (gatilhos do banco).

export type LeadGravado = Database['public']['Tables']['leads']['Row']

/** Lead que já usa o telefone. `ativo` = ainda em atendimento, então não se cadastra outro. */
export interface LeadComTelefone {
  leadId: string
  ativo: boolean
  /** false = é de outro vendedor e quem cadastra não pode abrir. */
  possoAbrir: boolean
  status: string | null
}

/** O mesmo número com e sem o 9 (o WhatsApp às vezes manda sem). Recebe 55 + DDD + número. */
export function variantesDoTelefone(tel: string): string[] {
  if (tel.length === 13) return [tel, tel.slice(0, 4) + tel.slice(5)]
  if (tel.length === 12) return [tel, `${tel.slice(0, 4)}9${tel.slice(4)}`]
  return [tel]
}

export const procurarLeadPorTelefone = async (tel: string) => {
  const ativo = await buscarLeadAtivoPorTelefone(tel)
  if (ativo.error) return { data: null, error: ativo.error }
  if (ativo.data) {
    const achado: LeadComTelefone = { ...ativo.data, ativo: true, status: null }
    return { data: achado, error: null }
  }
  // Vendido ou perdido: a função do banco não devolve, então procura entre os que a pessoa vê.
  const { data, error } = await supabase
    .from('leads')
    .select('id, status')
    .in('telefone', variantesDoTelefone(tel))
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const achado: LeadComTelefone | null = data
    ? { leadId: data.id, ativo: false, possoAbrir: true, status: data.status }
    : null
  return { data: achado, error }
}

// Valores que o filtro "Tipo" da tela de Leads reconhece.
const TIPO_DA_INTENCAO: Record<string, string> = {
  compra: 'compra',
  troca: 'troca',
  venda: 'vendedor',
  consignacao: 'consignacao',
}

// Nestas etapas o lead entra em "Lead" e a tela pede os dados (visita, venda ou motivo). Gravar
// direto como "fechado" avisaria a Meta de uma compra sem carro nem valor.
const ETAPAS_QUE_PEDEM_DADOS = ['agendamento', 'fechado', 'perdido']

export interface NovoLeadManual {
  nome: string
  telefone: string
  origem: string
  intencao: string
  etapa: string
  claraAtende: boolean
  /** null: sem dono (gestão). Lead criado por operador fica com ele, regra do banco. */
  responsavelId: string | null
  telefoneSecundario: string | null
  email: string | null
  instagram: string | null
  cidade: string | null
  /** Carro do estoque que interessa ao cliente. */
  veiculoId: string | null
  veiculoInteresse: string | null
  faixaOrcamento: string | null
  formaPagamento: string | null
  carroTroca: string | null
  /** Carro do próprio cliente, quando ele quer vender ou consignar. */
  carroMarca: string | null
  carroModelo: string | null
  carroAno: string | null
  carroKm: string | null
  observacoes: string | null
}

export const criarLeadManual = async (l: NovoLeadManual) => {
  const { data, error } = await supabase
    .from('leads')
    .insert([
      {
        nome: l.nome,
        telefone: l.telefone,
        origem: l.origem,
        source: 'cadastro_manual',
        tipo: TIPO_DA_INTENCAO[l.intencao] ?? 'compra',
        intencao: l.intencao,
        status: ETAPAS_QUE_PEDEM_DADOS.includes(l.etapa) ? 'novo' : l.etapa,
        ai_enabled: l.claraAtende,
        responsavel_id: l.responsavelId,
        telefone_secundario: l.telefoneSecundario,
        email: l.email,
        instagram: l.instagram,
        cidade: l.cidade,
        veiculo_id: l.veiculoId,
        veiculo_interesse: l.veiculoInteresse,
        faixa_orcamento: l.faixaOrcamento,
        forma_pagamento: l.formaPagamento,
        trade_in_car: l.carroTroca,
        carro_marca: l.carroMarca,
        carro_modelo: l.carroModelo,
        carro_ano: l.carroAno,
        carro_km: l.carroKm,
        observacoes: l.observacoes,
      } as any,
    ])
    .select('*')
    .single()
  return { data: data as LeadGravado | null, error }
}
