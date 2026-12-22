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
import { getVeiculosParaVenda, registrarVenda, type VeiculoParaVenda } from '@/services/vendas-lead'
import { lerValorReais, motivoCompleto } from '@/lib/negociacao'
import {
  CamposVenda,
  VALORES_VAZIOS,
  valorInvalido,
  type ValoresVenda,
} from '@/components/admin/vendas/CamposVenda'
import {
  ESCOLHA_VAZIA,
  EscolherLead,
  type EscolhaLead,
} from '@/components/admin/vendas/EscolherLead'

interface VendaFechadaModalProps {
  /** Lead que vai para "Venda fechada". Sem lead e sem carro = modal fechado. */
  leadId?: string | null
  /** Aberto pelo Estoque: o carro já está escolhido e falta dizer o lead. */
  veiculoId?: string | null
  /** Carro já ligado ao lead (interesse), vem marcado. */
  veiculoSugeridoId?: string | null
  onCancel: () => void
  /** Chamado depois de gravar: o lead já está fechado no banco. */
  onConcluido: (veiculoId: string | null) => void
}

// Aberto sempre que um lead vai para "Venda fechada" (botão, etapa ou Kanban) e, desde
// 21/12/2026, também pelo botão "Vender" do Estoque. Liga o lead ao carro e guarda o valor
// negociado e o pagamento (pedidos da Adriana de 15 e 21/12/2026). Cancelar não muda nada.
export function VendaFechadaModal({
  leadId = null,
  veiculoId = null,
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
  // Carro que nunca esteve no estoque (ex.: 0 km intermediado).
  const [foraDoEstoque, setForaDoEstoque] = useState(false)
  const [descricao, setDescricao] = useState('')
  const [valores, setValores] = useState<ValoresVenda>(VALORES_VAZIOS)
  const [escolhaLead, setEscolhaLead] = useState<EscolhaLead>(ESCOLHA_VAZIA)
  const aberto = !!(leadId || veiculoId)

  useEffect(() => {
    if (!aberto) return
    setBusca('')
    setForaDoEstoque(false)
    setDescricao('')
    setValores(VALORES_VAZIOS)
    setEscolhaLead(ESCOLHA_VAZIA)
    setEscolhido(veiculoId || veiculoSugeridoId || null)
    setCarregando(true)
    getVeiculosParaVenda().then(({ data, error }) => {
      if (error) toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
      setVeiculos(data || [])
      setCarregando(false)
    })
  }, [aberto, leadId, veiculoId, veiculoSugeridoId])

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

  const carro = foraDoEstoque ? null : veiculos.find((v) => v.id === escolhido) || null
  const lead = leadId ?? escolhaLead.lead?.id ?? null
  const valor = lerValorReais(valores.valor)

  const falta = !(carro || (foraDoEstoque && descricao.trim()))
    ? 'Escolha o carro vendido.'
    : !lead && !escolhaLead.motivoSemLead
      ? 'Escolha o lead ou o motivo da venda sem lead.'
      : !lead && !motivoCompleto(escolhaLead.motivoSemLead, escolhaLead.motivoTexto)
        ? 'Escreva qual foi o outro motivo.'
        : !valor
          ? 'Informe o valor negociado.'
          : !valores.formaPagamento
            ? 'Escolha a forma de pagamento.'
            : valorInvalido(valores.trocaValor)
              ? 'Confira o valor do carro da troca.'
              : ''

  const salvar = async () => {
    if (falta) return
    setSalvando(true)
    const { error } = await registrarVenda({
      veiculoId: carro?.id ?? null,
      veiculoDescricao: foraDoEstoque ? descricao.trim() : null,
      leadId: lead,
      motivoSemLead: lead ? null : escolhaLead.motivoSemLead,
      motivoTexto: lead ? null : escolhaLead.motivoTexto.trim() || null,
      valor,
      formaPagamento: valores.formaPagamento,
      trocaDescricao: valores.trocaDescricao.trim() || null,
      trocaValor: lerValorReais(valores.trocaValor),
    })
    setSalvando(false)
    if (error) {
      toast({ title: error, variant: 'destructive' })
      return
    }
    toast({
      title:
        carro?.status === 'disponivel'
          ? 'Venda registrada e carro marcado como vendido'
          : 'Venda registrada',
    })
    onConcluido(carro?.id ?? null)
  }

  const grupos: { titulo: string; itens: VeiculoParaVenda[] }[] = [
    { titulo: 'No estoque', itens: filtrados.filter((v) => v.status === 'disponivel') },
    {
      titulo: 'Já marcados como vendidos (últimos 60 dias)',
      itens: filtrados.filter((v) => v.status === 'vendido'),
    },
  ]

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && !salvando && onCancel()}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar venda</DialogTitle>
          <DialogDescription>
            {veiculoId
              ? 'Diga qual lead comprou este carro, o valor negociado e a forma de pagamento.'
              : 'Escolha o carro, o valor negociado e a forma de pagamento.'}
          </DialogDescription>
        </DialogHeader>
        {veiculoId ? (
          <p className="border rounded-md px-3 py-2 text-sm font-medium">
            {carro
              ? [carro.marca, carro.modelo, carro.versao, carro.ano_modelo, carro.placa]
                  .filter(Boolean)
                  .join(' · ')
              : 'Carregando carro...'}
          </p>
        ) : (
          <div className="space-y-2">
            {foraDoEstoque ? (
              <Input
                aria-label="Carro fora do estoque"
                placeholder="Qual carro? Ex.: Fiat Strada 0 km 2027"
                maxLength={200}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            ) : (
              <>
                <Input
                  placeholder="Buscar por marca, modelo, ano ou placa..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
                <ScrollArea className="h-[200px] pr-2">
                  {carregando ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                      Carregando carros...
                    </p>
                  ) : filtrados.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                      Nenhum carro encontrado.
                    </p>
                  ) : (
                    grupos
                      .filter((g) => g.itens.length > 0)
                      .map((g) => (
                        <div key={g.titulo} className="mb-3">
                          <p className="text-xs font-semibold text-muted-foreground mb-1">
                            {g.titulo}
                          </p>
                          <div className="space-y-1">
                            {g.itens.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => setEscolhido(v.id)}
                                className={`w-full text-left border rounded-md px-3 py-2 text-sm hover:bg-muted ${
                                  escolhido === v.id
                                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40'
                                    : ''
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
              </>
            )}
            <button
              type="button"
              className="text-xs text-blue-600 hover:underline"
              onClick={() => setForaDoEstoque((v) => !v)}
            >
              {foraDoEstoque ? 'Escolher um carro do estoque' : 'O carro não é do nosso estoque'}
            </button>
          </div>
        )}
        {!leadId && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Quem comprou?</p>
            <EscolherLead escolha={escolhaLead} onChange={setEscolhaLead} />
          </div>
        )}
        <CamposVenda
          valores={valores}
          onChange={setValores}
          precoAnunciado={carro?.preco_venda ?? null}
        />
        {carro?.status === 'disponivel' && (
          <p className="text-xs rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-3 py-2">
            Ao confirmar, este carro sai da vitrine do site e dos portais, e o anúncio é encerrado.
            Se o cliente desistir, use "Desfazer venda" no Estoque.
          </p>
        )}
        {falta && !carregando && <p className="text-xs text-muted-foreground">{falta}</p>}
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onCancel} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando || !!falta}>
            {salvando ? 'Salvando...' : 'Confirmar venda'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
