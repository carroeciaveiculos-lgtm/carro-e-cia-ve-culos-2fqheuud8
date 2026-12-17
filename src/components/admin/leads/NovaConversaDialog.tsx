import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/use-auth'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { normalizarTelefoneBr } from '@/lib/telefone-br'
import { buscarLeadAtivoPorTelefone, criarLeadDaConversa } from '@/services/nova-conversa'

// "Iniciar nova conversa" (16/12/2026, como no Skalo). Procura o número entre os leads ativos
// (com e sem o 9) para não duplicar; se não existir, cria o lead com quem abriu como
// responsável. NÃO manda mensagem: a conversa abre e a primeira mensagem sai pelo
// "Enviar Template" (o WhatsApp só deixa falar com quem nunca escreveu por modelo aprovado).
export function NovaConversaDialog({
  open,
  onOpenChange,
  onAbrir,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onAbrir: (leadId: string) => void
}) {
  const { toast } = useToast()
  const { user } = useAuth()
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [veiculo, setVeiculo] = useState('')
  const [salvando, setSalvando] = useState(false)

  const limpar = () => {
    setNome('')
    setTelefone('')
    setVeiculo('')
  }

  const continuar = async () => {
    const tel = normalizarTelefoneBr(telefone)
    if (!nome.trim()) {
      toast({ title: 'Informe o nome do cliente.', variant: 'destructive' })
      return
    }
    if (!tel) {
      toast({
        title: 'Telefone inválido',
        description: 'Digite o DDD e o número, ex.: 34 99999-8888.',
        variant: 'destructive',
      })
      return
    }
    if (!user?.id) return
    setSalvando(true)
    try {
      const existente = await buscarLeadAtivoPorTelefone(tel)
      if (existente.error) throw existente.error
      if (existente.data) {
        if (!existente.data.possoAbrir) {
          toast({
            title: 'Esse número já é lead de outro vendedor',
            description: 'Peça ao gerente para transferir o lead, se for o caso.',
            variant: 'destructive',
          })
          return
        }
        toast({ title: 'Esse número já é um lead ativo. Abrindo a conversa dele.' })
        onAbrir(existente.data.leadId)
        onOpenChange(false)
        limpar()
        return
      }
      const { data, error } = await criarLeadDaConversa({
        nome: nome.trim(),
        telefone: tel,
        veiculo: veiculo.trim() || null,
        responsavelId: user.id,
      })
      if (error || !data) throw error
      toast({
        title: 'Conversa criada',
        description: 'Para a primeira mensagem, use "Enviar Template".',
      })
      onAbrir(data.id)
      onOpenChange(false)
      limpar()
    } catch (e) {
      toast({
        title: 'Não foi possível iniciar a conversa',
        description: mensagemErroAmigavel(e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Iniciar nova conversa</DialogTitle>
          <DialogDescription>
            Se o número já for um lead ativo, a conversa dele é aberta. Nenhuma mensagem é enviada
            agora: a primeira sai pelo "Enviar Template".
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="nc-nome">Nome do cliente</Label>
            <Input id="nc-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="nc-tel">WhatsApp (com DDD)</Label>
            <Input
              id="nc-tel"
              inputMode="tel"
              placeholder="34 99999-8888"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="nc-veic">Veículo de interesse (opcional)</Label>
            <Input id="nc-veic" value={veiculo} onChange={(e) => setVeiculo(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={continuar} disabled={salvando}>
            {salvando ? 'Procurando...' : 'Abrir conversa'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
