import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import {
  emReais,
  lerValorReais,
  motivoCompleto,
  rotuloMotivo,
  rotuloPagamento,
} from '@/lib/negociacao'
import { candidatosDaVenda, type LeadCandidato } from '@/lib/vendas-pares'
import {
  conciliarVenda,
  getDadosConciliacao,
  getLeadsPorId,
  type VeiculoParaVenda,
  type Venda,
} from '@/services/vendas-lead'
import { CamposVenda, valorInvalido, type ValoresVenda } from './CamposVenda'
import { EscolherLead, type EscolhaLead } from './EscolherLead'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
}

const FUSO = 'America/Sao_Paulo'
/** Dia em Brasília no formato do campo de data (AAAA-MM-DD). */
const diaBrasilia = (v: string | Date | null) =>
  v ? new Date(v).toLocaleDateString('en-CA', { timeZone: FUSO }) : ''
const diaBr = (dia: string) => (dia ? dia.split('-').reverse().join('/') : 'sem data')
const nomeCarro = (v: VeiculoParaVenda) =>
  [v.marca, v.modelo, v.ano_modelo, v.placa].filter(Boolean).join(' · ')

// Conciliação das vendas (21/12/2026, só gestão): cada carro vendido precisa de um lead confirmado
// por uma pessoa ou de um motivo de "venda sem lead". As sugestões nunca são gravadas sozinhas.
// A gravação usa a data real da venda e não avisa a Meta (regra no banco, conciliar_venda).
export function ConciliarVendasDialog({ open, onOpenChange }: Props) {
  const { toast } = useToast()
  const [veiculos, setVeiculos] = useState<VeiculoParaVenda[]>([])
  const [vendas, setVendas] = useState<Venda[]>([])
  const [leads, setLeads] = useState<LeadCandidato[]>([])
  const [carregando, setCarregando] = useState(false)
  const [aba, setAba] = useState<'pendentes' | 'feitas'>('pendentes')
  const [aberto, setAberto] = useState<string | null>(null)

  const carregar = async () => {
    setCarregando(true)
    const { data, error } = await getDadosConciliacao()
    if (error || !data) {
      toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
      setCarregando(false)
      return
    }
    // Lead escolhido pela busca pode não ter carro no cadastro: completa a lista.
    const conhecidos = new Set(data.leads.map((l) => l.id))
    const faltam = data.vendas
      .map((v) => v.lead_id)
      .filter((id): id is string => !!id && !conhecidos.has(id))
    const extras = await getLeadsPorId(faltam)
    setVeiculos(data.veiculos)
    setVendas(data.vendas)
    setLeads([...data.leads, ...(extras.data || [])])
    setCarregando(false)
  }

  useEffect(() => {
    if (!open) return
    setAberto(null)
    setAba('pendentes')
    carregar()
  }, [open])

  const vendaPorCarro = useMemo(
    () => new Map(vendas.filter((v) => v.veiculo_id).map((v) => [v.veiculo_id as string, v])),
    [vendas],
  )
  const leadsComVenda = useMemo(
    () => new Set(vendas.map((v) => v.lead_id).filter((id): id is string => !!id)),
    [vendas],
  )
  // Venda cujo lead foi excluído volta a ficar pendente: não tem lead nem motivo.
  const concluida = (v: VeiculoParaVenda) => {
    const venda = vendaPorCarro.get(v.id)
    return !!venda && !!(venda.lead_id || venda.motivo_sem_lead)
  }
  const pendentes = veiculos.filter((v) => !concluida(v))
  const feitas = veiculos.filter(concluida)
  const lista = aba === 'pendentes' ? pendentes : feitas

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Conciliar vendas</DialogTitle>
          <DialogDescription>
            Diga qual lead comprou cada carro vendido, ou de onde veio o cliente. A data usada é a
            da venda, e a Meta não é avisada.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={aba === 'pendentes' ? 'default' : 'outline'}
            onClick={() => setAba('pendentes')}
          >
            Pendentes ({pendentes.length})
          </Button>
          <Button
            size="sm"
            variant={aba === 'feitas' ? 'default' : 'outline'}
            onClick={() => setAba('feitas')}
          >
            Conciliadas ({feitas.length})
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {carregando && veiculos.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Carregando vendas...</p>
          ) : lista.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {aba === 'pendentes' ? 'Todas as vendas estão conciliadas.' : 'Nenhuma ainda.'}
            </p>
          ) : (
            lista.map((v) => {
              const venda = vendaPorCarro.get(v.id)
              const dia = venda?.data_venda || diaBrasilia(v.data_venda)
              const leadAtual =
                leads.find((l) => l.id === venda?.lead_id) ||
                // Ligação feita antes de existir o registro de vendas.
                (venda
                  ? undefined
                  : leads.find((l) => l.status === 'fechado' && l.veiculo_id === v.id)) ||
                null
              return (
                <div key={v.id} className="border rounded-md p-3">
                  <button
                    type="button"
                    aria-expanded={aberto === v.id}
                    className="w-full text-left text-sm"
                    onClick={() => setAberto(aberto === v.id ? null : v.id)}
                  >
                    <span className="font-medium">{nomeCarro(v)}</span>
                    <span className="text-muted-foreground"> · vendido em {diaBr(dia)}</span>
                    {venda && (
                      <span className="block text-xs text-muted-foreground">
                        {[
                          leadAtual?.nome ||
                            rotuloMotivo(venda.motivo_sem_lead, venda.motivo_texto),
                          emReais(venda.valor_negociado) || 'sem valor',
                          rotuloPagamento(venda.forma_pagamento),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </button>
                  {aberto === v.id && (
                    <FormConciliar
                      veiculo={v}
                      venda={venda}
                      dia={dia}
                      leadAtual={leadAtual}
                      sugestoes={candidatosDaVenda(
                        {
                          veiculoId: v.id,
                          modelo: v.modelo,
                          dataVenda: venda?.data_venda || v.data_venda,
                        },
                        leads,
                        leadsComVenda,
                      ).slice(0, 6)}
                      onSalvo={() => {
                        setAberto(null)
                        carregar()
                      }}
                    />
                  )}
                </div>
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface FormProps {
  veiculo: VeiculoParaVenda
  venda?: Venda
  dia: string
  leadAtual: LeadCandidato | null
  sugestoes: LeadCandidato[]
  onSalvo: () => void
}

const valorCampo = (n: number | null | undefined) =>
  n == null ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 0 })

function FormConciliar({ veiculo, venda, dia, leadAtual, sugestoes, onSalvo }: FormProps) {
  const { toast } = useToast()
  const [data, setData] = useState(dia)
  const [escolha, setEscolha] = useState<EscolhaLead>({
    lead: leadAtual,
    motivoSemLead: venda?.motivo_sem_lead || '',
    motivoTexto: venda?.motivo_texto || '',
  })
  const [valores, setValores] = useState<ValoresVenda>({
    valor: valorCampo(venda?.valor_negociado),
    formaPagamento: venda?.forma_pagamento || '',
    trocaDescricao: venda?.troca_descricao || '',
    trocaValor: valorCampo(venda?.troca_valor),
  })
  const [salvando, setSalvando] = useState(false)

  const podeSalvar =
    !!data &&
    (!!escolha.lead || motivoCompleto(escolha.motivoSemLead, escolha.motivoTexto)) &&
    !valorInvalido(valores.valor) &&
    !valorInvalido(valores.trocaValor)

  const salvar = async () => {
    setSalvando(true)
    const { error } = await conciliarVenda({
      veiculoId: veiculo.id,
      dataVenda: data,
      leadId: escolha.lead?.id ?? null,
      motivoSemLead: escolha.lead ? null : escolha.motivoSemLead,
      motivoTexto: escolha.lead ? null : escolha.motivoTexto.trim() || null,
      valor: lerValorReais(valores.valor),
      formaPagamento: valores.formaPagamento || null,
      trocaDescricao: valores.trocaDescricao.trim() || null,
      trocaValor: lerValorReais(valores.trocaValor),
    })
    setSalvando(false)
    if (error) {
      toast({ title: error, variant: 'destructive' })
      return
    }
    toast({ title: 'Venda conciliada' })
    onSalvo()
  }

  return (
    <div className="mt-3 pt-3 border-t space-y-3">
      <EscolherLead escolha={escolha} onChange={setEscolha} sugestoes={sugestoes} />
      <div>
        <Label htmlFor="venda-data" className="text-xs">
          Data da venda
        </Label>
        <Input
          id="venda-data"
          type="date"
          max={diaBrasilia(new Date())}
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
      </div>
      <CamposVenda valores={valores} onChange={setValores} precoAnunciado={veiculo.preco_venda} />
      {!valores.valor.trim() && (
        <p className="text-xs text-muted-foreground">
          Se não souber o valor agora, salve assim mesmo e complete depois em "Conciliadas".
        </p>
      )}
      <Button size="sm" onClick={salvar} disabled={!podeSalvar || salvando}>
        {salvando ? 'Salvando...' : 'Salvar conciliação'}
      </Button>
    </div>
  )
}
