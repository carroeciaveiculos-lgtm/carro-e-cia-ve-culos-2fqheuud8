import { supabase } from '@/lib/supabase/client'
import type { Tag, CorTag } from '@/lib/lead-tags'
import { buscarTodasAsPaginas } from '@/services/leads'

// Tags de leads (09/12/2026). As tabelas `tags` e `lead_tags` vêm da migration
// 20261209140000_tags_de_leads.sql e ainda não estão em types.ts, por isso o cast.
// Como no resto dos services: nada lança exceção, quem chama trata o `error`.

const db = supabase as any

// Postgres devolve 42P01 quando a tabela ainda não existe (migration não aplicada).
export const tagsIndisponiveis = (error: any) =>
  !!error && (error.code === '42P01' || /does not exist|schema cache/i.test(error.message ?? ''))

export const mensagemErroTag = (error: any): string => {
  if (tagsIndisponiveis(error)) return 'O recurso de tags ainda não foi ativado no banco.'
  if (error?.code === '23505') return 'Já existe uma tag com esse nome.'
  if (error?.code === '23514') return 'Nome da tag deve ter de 1 a 40 caracteres.'
  return 'Não foi possível salvar a tag. Tente de novo.'
}

export const listarTags = async () => {
  const { data, error } = await db.from('tags').select('id, nome, cor').order('nome')
  return { data: (data as Tag[] | null) ?? null, error }
}

// Todas as ligações lead ↔ tag, para montar o card de cada lead de uma vez.
export const listarLigacoesTags = async () => {
  const { data, error } = await buscarTodasAsPaginas<{ lead_id: string; tag_id: string }>(() =>
    db.from('lead_tags').select('lead_id, tag_id').order('lead_id').order('tag_id'),
  )
  return { data, error }
}

export const criarTag = async (nome: string, cor: CorTag) => {
  const { data, error } = await db
    .from('tags')
    .insert({ nome: nome.trim(), cor })
    .select('id, nome, cor')
    .single()
  return { data: (data as Tag | null) ?? null, error }
}

export const atualizarTag = async (id: string, campos: { nome?: string; cor?: CorTag }) => {
  const mudanca = { ...campos, ...(campos.nome !== undefined ? { nome: campos.nome.trim() } : {}) }
  const { error } = await db.from('tags').update(mudanca).eq('id', id)
  return { error }
}

// Apagar a tag tira ela de todos os leads (on delete cascade); os leads não são mexidos.
export const excluirTag = async (id: string) => {
  const { error } = await db.from('tags').delete().eq('id', id)
  return { error }
}

export const adicionarTagAoLead = async (leadId: string, tagId: string) => {
  const { error } = await db.from('lead_tags').insert({ lead_id: leadId, tag_id: tagId })
  // 23505 = já estava marcada: tratar como sucesso
  return { error: error?.code === '23505' ? null : error }
}

export const removerTagDoLead = async (leadId: string, tagId: string) => {
  const { error } = await db.from('lead_tags').delete().eq('lead_id', leadId).eq('tag_id', tagId)
  return { error }
}
