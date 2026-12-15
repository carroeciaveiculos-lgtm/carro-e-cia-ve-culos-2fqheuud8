import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useToast } from '@/hooks/use-toast'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import {
  getVeiculosParaVenda,
  registrarVendaDoLead,
  type VeiculoParaVenda,
} from '@/services/vendas-lead'

interface VendaFechadaModalProps {
  /** Lead que vai para "Venda fechada"; null = modal fechado. */
  leadId: string | null
  /** Carro já ligado ao lead (interesse), vem marcado. */
  veiculoSugeridoId?: string | null
  onCancel: () => void
  /** Chamado depois de gravar: o lead já está fechado no banco. */
  onConcluido: (veiculoId: string | null) => void
}

// Aberto sempre que um lead vai para "Venda fechada" (botão, etapa ou Kanban),
// pedido da Adriana em 15/12/2026: ligar o lead ao carro vendido na hora, para
// o painel saber quais contatos viraram quais vendas. Cancelar não muda nada.
export function VendaFechadaModal({
  leadId,
  veiculoSugeridoId,
  onCancel,
  onConcluido,
}: VendaFechadaModalProps) {
  const { toast } = useToast()
  const [veiculos, setVeiculos] = useState<VeiculoParaVenda[]>([])
  const [carregando, setCarregando] = useState(false)
  const [busca, setBusca] = useState('')
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!leadId) return
    setBusca('')
    setEscolhido(veiculoSugeridoId || null)
    setCarregando(true)
    getVeiculosParaVenda().then(({ data, error }) => {
      if (error) toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
      setVeiculos(data || [])
      setCarregando(false)
    })
  }, [leadId, veiculoSugeridoId])

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    if (!termo) return veiculos
    return veiculos.filter((v) =>
      [v.marca, v.modelo, v.versao, v.placa, v.ano_modelo]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(termo),
    )
  }, [veiculos, busca])

  const carro = veiculos.find((v) => v.id === escolhido) || null

  const salvar = async (comCarro: boolean) => {
    if (!leadId) return
    setSalvando(true)
    const alvo = comCarro ? carro : null
    const { error } = await registrarVendaDoLead(leadId, alvo)
    setSalvando(false)
    if (error) {
      toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
      return
    }
    toast({
      title: alvo
        ? alvo.status === 'disponivel'
          ? 'Venda registrada e carro marcado como vendido'
          : 'Venda registrada e ligada ao carro'
        : 'Venda registrada sem carro do estoque',
    })
    onConcluido(alvo?.id ?? null)
  }

  const grupos: { titulo: string; itens: VeiculoParaVenda[] }[] = [
    { titulo: 'No estoque', itens: filtrados.filter((v) => v.status === 'disponivel') },
    {
      titulo: 'Já marcados como vendidos (últimos 60 dias)',
      itens: filtrados.filter((v) => v.status === 'vendido'),
    },
  ]

  return (
    <Dialog open={!!leadId} onOpenChange={(v) => !v && !salvando && onCancel()}>
      <DialogContent className="sm:max-w-[560px] max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Qual carro foi vendido?</DialogTitle>
          <DialogDescription>
            Escolha o carro para ligar esta venda ao lead. Se o carro ainda estiver no estoque, ele
            será marcado como vendido.
          </DialogDescription>
        </DialogHeader>
        <Input
          placeholder="Buscar por marca, modelo, ano ou placa..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <ScrollArea className="flex-1 min-h-[180px] max-h-[45vh] pr-2">
          {carregando ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Carregando carros...</p>
          ) : filtrados.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhum carro encontrado.
            </p>
          ) : (
            grupos
              .filter((g) => g.itens.length > 0)
              .map((g) => (
                <div key={g.titulo} className="mb-3">
                  <p className="text-xs font-semibold text-muted-foreground mb-1">{g.titulo}</p>
                  <div className="space-y-1">
                    {g.itens.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setEscolhido(v.id)}
                        className={`w-full text-left border rounded-md px-3 py-2 text-sm hover:bg-muted ${
                          escolhido === v.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40' : ''
                        }`}
                      >
                        <span className="font-medium">
                          {v.marca} {v.modelo}
                        </span>{' '}
                        <span className="text-muted-foreground">
                          {[v.versao, v.ano_modelo, v.placa].filter(Boolean).join(' · ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
          )}
        </ScrollArea>
        {carro?.status === 'disponivel' && (
          <p className="text-xs rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-3 py-2">
            Ao confirmar, este carro sai da vitrine do site e dos portais, igual ao botão "Vender"
            do Estoque. Se o cliente desistir, use "Desfazer venda" no Estoque.
          </p>
        )}
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onCancel} disabled={salvando}>
            Cancelar
          </Button>
          <Button variant="ghost" onClick={() => salvar(false)} disabled={salvando}>
            Fechar sem carro do estoque
          </Button>
          <Button onClick={() => salvar(true)} disabled={salvando || !carro}>
            {salvando ? 'Salvando...' : 'Confirmar venda'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
