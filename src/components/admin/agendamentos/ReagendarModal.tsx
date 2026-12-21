import { useEffect, useState } from 'react'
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
import { useToast } from '@/hooks/use-toast'
import {
  contarAgendadosNoPeriodo,
  diaDoAgendamento,
  reagendarAgendamento,
} from '@/services/agendamentos'

const LIMITE_POR_PERIODO = 3

export type AgendamentoParaReagendar = {
  id: string
  data_hora: string
  status: string
  tipo: string
  observacoes: string | null
  nomeCliente?: string | null
}

type Props = {
  /** Agendamento que vai mudar de horário; `null` = janela fechada. */
  agendamento: AgendamentoParaReagendar | null
  onFechar: () => void
  onConcluido: () => void
}

const formatar = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

// 21/12/2026 (pedido da Adriana): troca o dia/horário de uma visita ou avaliação.
export function ReagendarModal({ agendamento, onFechar, onConcluido }: Props) {
  const { toast } = useToast()
  const [dia, setDia] = useState('')
  const [hora, setHora] = useState('')
  const [observacoes, setObservacoes] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [ocupacao, setOcupacao] = useState<{ count: number; manha: boolean } | null>(null)
  const id = agendamento?.id

  useEffect(() => {
    if (!id) return
    setDia('')
    setHora('')
    setObservacoes(agendamento?.observacoes ?? '')
    setOcupacao(null)
    // Só ao abrir para outro agendamento: não apagar o que a pessoa está digitando.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    setOcupacao(null)
    if (!id || !dia || !/^\d{2}:\d{2}$/.test(hora)) return
    let vivo = true
    contarAgendadosNoPeriodo(dia, hora, id).then(({ count, manha, error }) => {
      if (vivo && !error) setOcupacao({ count, manha })
    })
    return () => {
      vivo = false
    }
  }, [id, dia, hora])

  const novaData = dia && hora ? new Date(`${dia}T${hora}:00-03:00`) : null
  const valida = !!novaData && !isNaN(novaData.getTime())
  const noPassado = valida && novaData.getTime() <= Date.now()
  const mesmoHorario =
    valida && !!agendamento && novaData.getTime() === new Date(agendamento.data_hora).getTime()

  const salvar = async () => {
    if (!agendamento || !novaData) return
    setSalvando(true)
    const { error } = await reagendarAgendamento(
      agendamento.id,
      novaData.toISOString(),
      observacoes.trim(),
    )
    setSalvando(false)
    if (error) {
      toast({ title: 'Não foi possível reagendar', description: error, variant: 'destructive' })
      return
    }
    toast({ title: `Reagendado para ${formatar(novaData.toISOString())}` })
    onConcluido()
  }

  return (
    <Dialog open={!!agendamento} onOpenChange={(v) => !v && !salvando && onFechar()}>
      <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Reagendar {agendamento?.tipo === 'avaliacao' ? 'avaliação' : 'visita'}
          </DialogTitle>
          <DialogDescription>
            {agendamento?.nomeCliente || 'Cliente'}: horário atual{' '}
            {agendamento ? formatar(agendamento.data_hora) : ''}.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="reag-dia">Nova data *</Label>
              <Input
                id="reag-dia"
                type="date"
                min={diaDoAgendamento(new Date().toISOString())}
                value={dia}
                onChange={(e) => setDia(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="reag-hora">Novo horário *</Label>
              <Input
                id="reag-hora"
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
          {mesmoHorario && !noPassado && (
            <p className="text-xs text-red-600">Esse já é o horário atual.</p>
          )}
          {ocupacao && ocupacao.count >= LIMITE_POR_PERIODO && !noPassado && (
            <p className="text-xs rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-3 py-2">
              Já há {ocupacao.count} agendamentos na {ocupacao.manha ? 'manhã' : 'tarde'} desse dia.
              A capacidade da loja é de {LIMITE_POR_PERIODO} por período. Você ainda pode salvar se
              isso foi combinado com a equipe.
            </p>
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="reag-obs">Observações</Label>
            <Textarea
              id="reag-obs"
              rows={3}
              placeholder="Ex.: cliente pediu para vir no sábado"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            {agendamento?.status === 'nao_compareceu'
              ? 'A falta continua registrada no dia antigo.'
              : 'O horário antigo sai da agenda como reagendado.'}{' '}
            O cliente não recebe mensagem agora: combine o novo horário com ele. O lembrete vai pelo
            WhatsApp às 7h do novo dia (se for para hoje, de 1 a 3 horas antes).
          </p>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onFechar} disabled={salvando}>
            Voltar
          </Button>
          <Button onClick={salvar} disabled={!valida || noPassado || mesmoHorario || salvando}>
            {salvando ? 'Salvando...' : 'Reagendar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
