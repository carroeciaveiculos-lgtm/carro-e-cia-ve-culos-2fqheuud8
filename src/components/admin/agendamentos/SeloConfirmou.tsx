import { CheckCircle2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { type Agendamento, presencaConfirmada } from '@/services/agendamentos'

// 23/12/2026 (pedido da Adriana): aparece quando o cliente responde que vem.
export function SeloConfirmou({
  agendamento,
}: {
  agendamento: Pick<Agendamento, 'status' | 'confirmado_em'>
}) {
  if (!presencaConfirmada(agendamento)) return null
  return (
    <Badge variant="outline" className="gap-1 bg-green-100 text-green-700 border-green-200">
      <CheckCircle2 className="w-3 h-3" /> Confirmou
    </Badge>
  )
}
