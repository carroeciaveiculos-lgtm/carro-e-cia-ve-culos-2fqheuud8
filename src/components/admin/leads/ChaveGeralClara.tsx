import { useEffect, useState } from 'react'
import { Bot, BotOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { usePermissoes } from '@/hooks/use-permissoes'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { cn } from '@/lib/utils'
import { lerClaraControle, mudarClaraControle, type ClaraControle } from '@/services/clara-controle'

// Chave geral da Clara no Conversador (16/12/2026, como o "Parar IA / Liberar IA" do Skalo).
// Todos veem o estado; só admin_master e gerente mudam. Sempre pede confirmação.
export function ChaveGeralClara({ onMudou }: { onMudou?: (c: ClaraControle) => void }) {
  const { toast } = useToast()
  const { podeAtribuir } = usePermissoes()
  const [estado, setEstado] = useState<ClaraControle | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    lerClaraControle().then(({ data }) => {
      if (data) {
        setEstado(data)
        onMudou?.(data)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!estado) return null
  const ativa = estado.ativa

  const confirmar = async () => {
    setSalvando(true)
    const { data, error } = await mudarClaraControle(!ativa, ativa ? motivo.trim() || null : null)
    setSalvando(false)
    setConfirmando(false)
    setMotivo('')
    if (error || !data) {
      toast({
        title: 'Não foi possível mudar a chave da IA',
        description: mensagemErroAmigavel(error),
        variant: 'destructive',
      })
      return
    }
    setEstado(data)
    onMudou?.(data)
    toast({
      title: data.ativa
        ? 'IA liberada: a Clara voltou a atender.'
        : 'IA parada para todos os leads.',
    })
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={cn(
          'h-8 gap-1.5',
          ativa
            ? 'text-green-700 border-green-300 dark:text-green-400'
            : 'text-red-700 border-red-300 bg-red-50 dark:bg-red-950/40 dark:text-red-400',
        )}
        disabled={!podeAtribuir}
        onClick={() => setConfirmando(true)}
        title={
          podeAtribuir
            ? ativa
              ? 'Parar a Clara para todos os leads'
              : 'Liberar a Clara para todos os leads'
            : 'Só administrador ou gerente muda a chave geral da IA'
        }
      >
        {ativa ? <Bot className="w-4 h-4" /> : <BotOff className="w-4 h-4" />}
        <span className="hidden sm:inline">{ativa ? 'IA Liberada' : 'IA Parada'}</span>
      </Button>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {ativa ? 'Parar a IA para todos?' : 'Liberar a IA?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {ativa
                ? 'Com a IA parada, a Clara não responde nenhum cliente, não manda saudação e não faz follow-up até alguém liberar de novo. As mensagens que chegarem nesse tempo ficam para a equipe responder.'
                : 'A Clara volta a responder os leads que estão com a IA ativa. Mensagens que chegaram enquanto ela estava parada não são respondidas automaticamente.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {ativa && (
            <Textarea
              placeholder="Motivo (opcional), ex.: manutenção, feriado"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={200}
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={salvando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                confirmar()
              }}
              disabled={salvando}
              className={ativa ? 'bg-red-600 hover:bg-red-700' : undefined}
            >
              {salvando ? 'Salvando...' : ativa ? 'Parar IA' : 'Liberar IA'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
