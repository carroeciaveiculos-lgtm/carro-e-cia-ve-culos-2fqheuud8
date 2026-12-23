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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import {
  contarAgendadosNoPeriodo,
  type TipoAgendamento,
  criarAgendamentoManual,
  getAgendamentoAtivoDoLead,
  rotuloTipo,
} from '@/services/agendamentos'

const SEM_VEICULO = '__nenhum__'
const LIMITE_POR_PERIODO = 3

interface AgendamentoManualModalProps {
  /** Lead que vai para "Agendamentos"; null = modal fechado. */
  lead: {
    id: string
    nome?: string | null
    telefone?: string | null
    veiculo_id?: string | null
  } | null
  /** Todos os veículos carregados na tela de Leads (id -> veículo). */
  veiculosMap: Record<string, any>
  onCancel: () => void
  /** Chamado depois de gravar: o lead já está em "agendamento" no banco. */
  onConcluido: (agendamento: { data_hora: string; status: string } | null) => void
}

const hojeNaLoja = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

const formatar = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

// Aberto quando o colaborador arrasta um lead para "Agendamentos" no Kanban
// (pedido da Adriana em 16/12/2026): ele registra o que combinou com o cliente.
// Cancelar não move o card. Mesmo padrão do VendaFechadaModal.
export function AgendamentoManualModal({
  lead,
  veiculosMap,
  onCancel,
  onConcluido,
}: AgendamentoManualModalProps) {
  const { toast } = useToast()
  const [dia, setDia] = useState('')
  const [hora, setHora] = useState('')
  const [tipo, setTipo] = useState<TipoAgendamento>('visita')
  const [veiculoId, setVeiculoId] = useState<string>(SEM_VEICULO)
  const [observacoes, setObservacoes] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [ativo, setAtivo] = useState<{ data_hora: string; tipo: string } | null>(null)
  const [ocupacao, setOcupacao] = useState<{ count: number; manha: boolean } | null>(null)

  useEffect(() => {
    if (!lead) return
    setDia('')
    setHora('')
    setTipo('visita')
    setVeiculoId(lead.veiculo_id || SEM_VEICULO)
    setObservacoes('')
    setAtivo(null)
    setOcupacao(null)
    getAgendamentoAtivoDoLead(lead.id).then(({ data }) => setAtivo(data ?? null))
  }, [lead?.id])

  // Quantos já estão marcados no mesmo período do dia escolhido.
  useEffect(() => {
    if (!dia || !/^\d{2}:\d{2}$/.test(hora)) {
      setOcupacao(null)
      return
    }
    let vivo = true
    contarAgendadosNoPeriodo(dia, hora).then(({ count, manha, error }) => {
      if (vivo && !error) setOcupacao({ count, manha })
    })
    return () => {
      vivo = false
    }
  }, [dia, hora])

  const veiculos = useMemo(() => {
    const lista = Object.values(veiculosMap).filter(
      (v: any) => v?.status === 'disponivel' || v?.id === lead?.veiculo_id,
    )
    return lista.sort((a: any, b: any) =>
      `${a.marca} ${a.modelo}`.localeCompare(`${b.marca} ${b.modelo}`, 'pt-BR'),
    )
  }, [veiculosMap, lead?.veiculo_id])

  const dataHoraIso = dia && hora ? new Date(`${dia}T${hora}:00-03:00`) : null
  const noPassado = !!dataHoraIso && dataHoraIso.getTime() < Date.now()
  const podeSalvar = !!dataHoraIso && !isNaN(dataHoraIso.getTime()) && !noPassado && !salvando

  const salvar = async () => {
    if (!lead || !dataHoraIso) return
    setSalvando(true)
    const dataHora = `${dia}T${hora}:00-03:00`
    const { error } = await criarAgendamentoManual({
      leadId: lead.id,
      dataHora,
      tipo,
      veiculoId: veiculoId === SEM_VEICULO ? null : veiculoId,
      observacoes: observacoes.trim() || null,
    })
    setSalvando(false)
    if (error) {
      toast({ title: mensagemErroAmigavel(error), variant: 'destructive' })
      return
    }
    toast({ title: `Agendamento registrado para ${formatar(dataHoraIso.toISOString())}` })
    onConcluido({ data_hora: dataHoraIso.toISOString(), status: 'agendado' })
  }

  const soMover = async () => {
    if (!lead) return
    onConcluido(null)
  }

  return (
    <Dialog open={!!lead} onOpenChange={(v) => !v && !salvando && onCancel()}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Dados do agendamento</DialogTitle>
          <DialogDescription>
            Registre o que foi combinado com {lead?.nome || 'o cliente'}. O card só vai para
            "Agendamentos" depois de salvar.
          </DialogDescription>
        </DialogHeader>

        {ativo && (
          <p className="text-xs rounded-md bg-blue-50 text-blue-800 border border-blue-200 px-3 py-2 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-900">
            Este lead já tem uma {rotuloTipo(ativo.tipo).toLowerCase()} marcada para{' '}
            {formatar(ativo.data_hora)}. Salvar aqui cria outro agendamento. Para trocar o horário,
            use "Reagendar" na tela Agendamentos; para só mudar a etapa, use "Só mover o card".
          </p>
        )}

        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ag-dia">Data *</Label>
              <Input
                id="ag-dia"
                type="date"
                min={hojeNaLoja()}
                value={dia}
                onChange={(e) => setDia(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ag-hora">Horário *</Label>
              <Input
                id="ag-hora"
                type="time"
                step={900}
                value={hora}
                onChange={(e) => setHora(e.target.value)}
              />
            </div>
          </div>
          {noPassado && (
            <p className="text-xs text-red-600">Esse horário já passou. Escolha uma data futura.</p>
          )}
          {ocupacao && ocupacao.count >= LIMITE_POR_PERIODO && !noPassado && (
            <p className="text-xs rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-3 py-2">
              Já há {ocupacao.count} agendamentos na {ocupacao.manha ? 'manhã' : 'tarde'} desse dia.
              A capacidade da loja é de {LIMITE_POR_PERIODO} por período. Você ainda pode salvar se
              isso foi combinado com a equipe.
            </p>
          )}

          <div className="grid gap-1.5">
            <Label>Tipo *</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as TipoAgendamento)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="visita">Visita (ver/testar um carro)</SelectItem>
                <SelectItem value="avaliacao">Avaliação (carro do cliente na troca)</SelectItem>
                <SelectItem value="videochamada">
                  Videochamada (o consultor liga para o cliente)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label>Veículo de interesse</Label>
            <Select value={veiculoId} onValueChange={setVeiculoId}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha o carro" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value={SEM_VEICULO}>Nenhum carro específico</SelectItem>
                {veiculos.map((v: any) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.marca} {v.modelo} {[v.versao, v.ano_modelo].filter(Boolean).join(' · ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="ag-obs">Observações</Label>
            <Textarea
              id="ag-obs"
              rows={3}
              placeholder="Ex.: vem com a esposa, quer fazer test drive, vai trazer o carro da troca"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Nome e telefone vêm do cadastro do lead
            {lead?.telefone ? '' : ' (este lead está sem telefone, então não recebe o lembrete)'}. O
            cliente recebe o lembrete automático no WhatsApp de 1 a 3 horas antes do horário.
          </p>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onCancel} disabled={salvando}>
            Cancelar
          </Button>
          {ativo && (
            <Button variant="ghost" onClick={soMover} disabled={salvando}>
              Só mover o card
            </Button>
          )}
          <Button onClick={salvar} disabled={!podeSalvar}>
            {salvando ? 'Salvando...' : 'Salvar agendamento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
