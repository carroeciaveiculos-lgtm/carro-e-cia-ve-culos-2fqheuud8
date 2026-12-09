import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { CORES_TAG, type CorTag, type Tag } from '@/lib/lead-tags'
import { atualizarTag, criarTag, excluirTag, mensagemErroTag } from '@/services/tags'
import { cn } from '@/lib/utils'
import { TagChip } from './TagChip'

function SeletorCor({ valor, onChange }: { valor: CorTag; onChange: (c: CorTag) => void }) {
  return (
    <div className="flex gap-1">
      {CORES_TAG.map((c) => (
        <button
          key={c.chave}
          type="button"
          title={c.rotulo}
          aria-label={c.rotulo}
          onClick={() => onChange(c.chave)}
          className={cn(
            'w-5 h-5 rounded-full border-2',
            c.ponto,
            valor === c.chave ? 'border-foreground' : 'border-transparent',
          )}
        />
      ))}
    </div>
  )
}

interface Props {
  aberto: boolean
  onClose: () => void
  tags: Tag[]
  onChanged: () => void
}

export function GerenciarTagsDialog({ aberto, onClose, tags, onChanged }: Props) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [cor, setCor] = useState<CorTag>('azul')
  const [salvando, setSalvando] = useState(false)

  const avisar = (error: any) => toast({ title: mensagemErroTag(error), variant: 'destructive' })

  const criar = async () => {
    if (!nome.trim()) return
    setSalvando(true)
    const { error } = await criarTag(nome, cor)
    setSalvando(false)
    if (error) return avisar(error)
    setNome('')
    onChanged()
  }

  const mudarCor = async (t: Tag, nova: CorTag) => {
    const { error } = await atualizarTag(t.id, { cor: nova })
    if (error) return avisar(error)
    onChanged()
  }

  const renomear = async (t: Tag, novoNome: string) => {
    if (!novoNome.trim() || novoNome.trim() === t.nome) return
    const { error } = await atualizarTag(t.id, { nome: novoNome })
    if (error) avisar(error)
    onChanged()
  }

  const apagar = async (t: Tag) => {
    // Apagar a tag tira ela de todos os leads, então confirma antes (não apaga lead nenhum).
    if (
      !window.confirm(`Apagar a tag "${t.nome}"? Ela sai de todos os leads (os leads continuam).`)
    )
      return
    const { error } = await excluirTag(t.id)
    if (error) return avisar(error)
    onChanged()
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Gerenciar Tags</DialogTitle>
          <DialogDescription>
            Crie etiquetas coloridas para marcar os leads. Para marcar um lead, abra a ficha dele.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 border rounded-lg p-3">
          <Input
            placeholder="Nome da nova tag"
            maxLength={40}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && criar()}
          />
          <div className="flex items-center justify-between gap-2">
            <SeletorCor valor={cor} onChange={setCor} />
            <Button size="sm" onClick={criar} disabled={salvando || !nome.trim()}>
              Criar tag
            </Button>
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-2">
          {tags.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-4">Nenhuma tag ainda.</p>
          )}
          {tags.map((t) => (
            <div key={t.id} className="flex items-center gap-2 border rounded-lg p-2">
              <div className="flex-1 min-w-0 space-y-1.5">
                <Input
                  key={t.nome}
                  defaultValue={t.nome}
                  maxLength={40}
                  className="h-7 text-sm"
                  onBlur={(e) => renomear(t, e.target.value)}
                />
                <SeletorCor valor={t.cor} onChange={(c) => mudarCor(t, c)} />
              </div>
              <TagChip tag={t} />
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-red-600"
                title="Apagar tag"
                onClick={() => apagar(t)}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
