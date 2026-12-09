import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Tag } from '@/lib/lead-tags'
import { listarTags, listarLigacoesTags, tagsIndisponiveis } from '@/services/tags'

// Carrega as tags e as ligações lead ↔ tag de uma vez (09/12/2026).
// `disponivel` fica falso se a migration ainda não foi aplicada: as telas escondem o recurso.
export function useLeadTags() {
  const [tags, setTags] = useState<Tag[]>([])
  const [ligacoes, setLigacoes] = useState<{ lead_id: string; tag_id: string }[]>([])
  const [disponivel, setDisponivel] = useState(true)

  const recarregar = useCallback(async () => {
    const [t, l] = await Promise.all([listarTags(), listarLigacoesTags()])
    if (t.error || l.error) {
      if (tagsIndisponiveis(t.error) || tagsIndisponiveis(l.error)) setDisponivel(false)
      return
    }
    setDisponivel(true)
    setTags(t.data ?? [])
    setLigacoes(l.data ?? [])
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  const tagsPorLead = useMemo(() => {
    const porId = new Map(tags.map((t) => [t.id, t]))
    const mapa: Record<string, Tag[]> = {}
    for (const lig of ligacoes) {
      const tag = porId.get(lig.tag_id)
      if (!tag) continue
      ;(mapa[lig.lead_id] ||= []).push(tag)
    }
    for (const k of Object.keys(mapa)) mapa[k].sort((a, b) => a.nome.localeCompare(b.nome))
    return mapa
  }, [tags, ligacoes])

  return { tags, tagsPorLead, disponivel, recarregar }
}
