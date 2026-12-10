import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { usePermissoes } from '@/hooks/use-permissoes'
import { supabase } from '@/lib/supabase/client'
import { ETAPAS_LEAD } from '@/lib/lead-etapas'
import { adicionarTagAoLead } from '@/services/tags'
import type { Tag } from '@/lib/lead-tags'

// Ações em lote do "Selecionar" (como no Skalo). De propósito NÃO move para "Fechado" nem
// "Perdido": Fechado dispara a conversão de compra para a Meta e Perdido exige o motivo.
// Esses dois continuam sendo feitos um a um.
const ETAPAS_EM_LOTE = ETAPAS_LEAD.filter((e) => e.id !== 'fechado' && e.id !== 'perdido')

interface Props {
  ids: string[]
  vendedores: { id: string; nome: string }[]
  tags: Tag[]
  onConcluido: () => void
  onCancelar: () => void
}

export function BarraSelecao({ ids, vendedores, tags, onConcluido, onCancelar }: Props) {
  const { toast } = useToast()
  const { podeAtribuir } = usePermissoes()
  const [etapa, setEtapa] = useState('')
  const [vendedor, setVendedor] = useState('')
  const [tag, setTag] = useState('')
  const [aplicando, setAplicando] = useState(false)

  const aplicar = async () => {
    const mudancas = [etapa && 'etapa', vendedor && 'responsável', tag && 'tag'].filter(Boolean)
    if (ids.length === 0 || mudancas.length === 0) return
    if (
      !window.confirm(
        `Aplicar (${mudancas.join(', ')}) em ${ids.length} lead${ids.length > 1 ? 's' : ''}?`,
      )
    )
      return
    setAplicando(true)
    try {
      const campos: Record<string, any> = {}
      if (etapa) campos.status = etapa
      if (vendedor && podeAtribuir) campos.responsavel_id = vendedor === 'nenhum' ? null : vendedor
      if (Object.keys(campos).length > 0) {
        const { error } = await supabase.from('leads').update(campos).in('id', ids)
        if (error) throw error
      }
      if (tag) {
        for (const id of ids) {
          const { error } = await adicionarTagAoLead(id, tag)
          if (error) throw error
        }
      }
      toast({
        title: `${ids.length} lead${ids.length > 1 ? 's' : ''} atualizado${ids.length > 1 ? 's' : ''}.`,
      })
      onConcluido()
    } catch {
      toast({
        title: 'Não foi possível aplicar em todos. Atualize o quadro e confira.',
        variant: 'destructive',
      })
    } finally {
      setAplicando(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b bg-muted/60 text-sm">
      <span className="font-medium">
        {ids.length} selecionado{ids.length === 1 ? '' : 's'}
      </span>
      <Select value={etapa} onValueChange={setEtapa}>
        <SelectTrigger className="h-8 w-40 text-xs">
          <SelectValue placeholder="Mover para etapa" />
        </SelectTrigger>
        <SelectContent>
          {ETAPAS_EM_LOTE.map((e) => (
            <SelectItem key={e.id} value={e.id}>
              {e.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {podeAtribuir && (
        <Select value={vendedor} onValueChange={setVendedor}>
          <SelectTrigger className="h-8 w-40 text-xs">
            <SelectValue placeholder="Atribuir a" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nenhum">Sem dono</SelectItem>
            {vendedores.map((v) => (
              <SelectItem key={v.id} value={v.id}>
                {v.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {tags.length > 0 && (
        <Select value={tag} onValueChange={setTag}>
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue placeholder="Aplicar tag" />
          </SelectTrigger>
          <SelectContent>
            {tags.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Button
        size="sm"
        className="h-8"
        onClick={aplicar}
        disabled={aplicando || ids.length === 0 || (!etapa && !vendedor && !tag)}
      >
        Aplicar
      </Button>
      <Button size="sm" variant="ghost" className="h-8" onClick={onCancelar}>
        Cancelar
      </Button>
    </div>
  )
}
