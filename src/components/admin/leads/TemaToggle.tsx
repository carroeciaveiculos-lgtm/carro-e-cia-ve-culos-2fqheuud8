import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TemaCrm } from '@/hooks/use-crm-theme'

// Botão sol/lua do canto superior direito (como no Skalo).
export function TemaToggle({ tema, onAlternar }: { tema: TemaCrm; onAlternar: () => void }) {
  const escuro = tema === 'escuro'
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-8 w-8 shrink-0"
      onClick={onAlternar}
      title={escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'}
      aria-label={escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'}
    >
      {escuro ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  )
}
