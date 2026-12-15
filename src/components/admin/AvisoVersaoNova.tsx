import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useVersaoNova } from '@/hooks/use-versao-nova'
import { recarregarVersaoNova } from '@/lib/recarregar-versao-nova'

/** Botão ao lado do sino: aparece só quando saiu uma versão nova do sistema. */
export function AvisoVersaoNova() {
  const novaVersao = useVersaoNova()
  if (!novaVersao) return null

  return (
    <Button
      type="button"
      size="sm"
      onClick={recarregarVersaoNova}
      className="h-8 gap-1.5 bg-amber-500 px-2.5 text-white hover:bg-amber-600 animate-pulse"
      title="Saiu uma versão nova do sistema. Clique para atualizar."
      aria-label="Nova versão disponível. Atualizar o sistema"
    >
      <RefreshCw className="h-4 w-4" />
      <span className="hidden sm:inline">Nova versão · Atualizar</span>
      <span className="sm:hidden">Atualizar</span>
    </Button>
  )
}
