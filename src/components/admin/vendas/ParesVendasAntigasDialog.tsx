import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useToast } from '@/hooks/use-toast'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { sugerirPares, type SugestaoPar } from '@/lib/vendas-pares'
import { confirmarParVenda, getDadosParesVendas } from '@/services/vendas-lead'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
}

const dataBr = (v: string | null) => {
  if (!v) return 'sem data'
  const s = v.trim().replace(' ', 'T')
  const d = new Date(/([zZ]|[+-]\d{2}(:?\d{2})?)$/.test(s) ? s : `${s}Z`)
  return Number.isNaN(d.getTime()) ? 'sem data' : d.toLocaleDateString('pt-BR')
}

// Vendas feitas antes de o CRM pedir o carro ao fechar o lead (15/12/2026):
// a tela sugere pares pelo modelo citado no "veículo de interesse" e uma pessoa
// confirma cada um. Nada é ligado sozinho. "Não é este" só esconde a sugestão
// nesta abertura da janela; não grava nada.
export function ParesVendasAntigasDialog({ open, onOpenChange }: Props) {
  const { toast } = useToast()
  const [pares, setPares] = useState<SugestaoPar[]>([])
  const [carregando, setCarregando] = useState(false)
  const [descartados, setDescartados] = useState<Set<string>>(new Set())
  const [salvando, setSalvando] = useState<string | null>(null)

  const carregar = async () => {
    setCarregando(true)
    const { data, error } = await getDadosParesVendas()
    if (error) toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
    setPares(data ? sugerirPares(data.leads, data.veiculos) : [])
    setCarregando(false)
  }

  useEffect(() => {
    if (open) {
      setDescartados(new Set())
      carregar()
    }
  }, [open])

  const chave = (p: SugestaoPar) => `${p.lead.id}:${p.veiculo.id}`
  const visiveis = pares.filter((p) => !descartados.has(chave(p)))

  const confirmar = async (p: SugestaoPar) => {
    setSalvando(chave(p))
    const { error } = await confirmarParVenda(p.lead.id, p.veiculo.id)
    setSalvando(null)
    if (error) {
      toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
      return
    }
    toast({ title: 'Venda ligada ao lead' })
    carregar()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Ligar vendas antigas aos leads</DialogTitle>
          <DialogDescription>
            Sugestões pelo modelo do carro citado no lead fechado. Confira cada par antes de
            confirmar. Ao confirmar, o carro fica registrado no lead; nada mais muda.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="flex-1 max-h-[60vh] pr-2">
          {carregando ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Buscando sugestões...</p>
          ) : visiveis.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhuma sugestão pendente.
            </p>
          ) : (
            <div className="space-y-2">
              {visiveis.map((p) => (
                <div
                  key={chave(p)}
                  className="border rounded-md p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="flex-1 min-w-0 text-sm">
                    <p className="font-medium">
                      {p.veiculo.marca} {p.veiculo.modelo}
                      {p.veiculo.placa ? ` · ${p.veiculo.placa}` : ''}
                      <span className="text-muted-foreground font-normal">
                        {' '}
                        · vendido em {dataBr(p.veiculo.data_venda)}
                      </span>
                    </p>
                    <p className="text-muted-foreground truncate">
                      Lead: {p.lead.nome || 'sem nome'} · interesse: {p.lead.veiculo_interesse} ·
                      atualizado em {dataBr(p.lead.updated_at)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.unico ? 'Único lead candidato para este carro' : 'Há outros candidatos'}
                      {p.dias !== null ? ` · ${p.dias} dias de diferença` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDescartados((prev) => new Set(prev).add(chave(p)))}
                    >
                      Não é este
                    </Button>
                    <Button size="sm" onClick={() => confirmar(p)} disabled={salvando === chave(p)}>
                      {salvando === chave(p) ? 'Salvando...' : 'Confirmar'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
