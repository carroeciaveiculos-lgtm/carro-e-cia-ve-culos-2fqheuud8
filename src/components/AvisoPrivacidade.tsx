import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** Aviso curto, ao lado do botão de envio dos formulários públicos. */
export function AvisoPrivacidade({ className }: { className?: string }) {
  return (
    <p className={cn('text-xs text-muted-foreground text-center leading-relaxed', className)}>
      Usamos seus dados para responder ao seu pedido. Veja a{' '}
      <Link to="/politica-de-privacidade" target="_blank" className="underline">
        Política de Privacidade
      </Link>
      .
    </p>
  )
}
