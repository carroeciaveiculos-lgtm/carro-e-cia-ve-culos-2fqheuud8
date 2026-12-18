import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

// Imagem do anúncio que o cliente clicou (18/12/2026, pedido da Dryka). Miniatura que amplia ao
// clicar, mostrando também o título e o texto do anúncio. Usada na ficha do lead (Origem) e no
// topo da conversa. A imagem já está no R2 (o link da Meta expira).
export function MiniaturaAnuncio({
  imagem,
  titulo,
  texto,
  video,
  className,
  rotulo = 'Anúncio que o cliente clicou',
}: {
  imagem: string
  titulo?: string | null
  texto?: string | null
  video?: string | null
  className?: string
  // Texto do título da janela e da imagem (18/12/2026: reaproveitada no Monitoramento de Campanhas)
  rotulo?: string
}) {
  const [aberto, setAberto] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        title={`Ver: ${rotulo.toLowerCase()}`}
        className={cn(
          'shrink-0 rounded-md border overflow-hidden focus:outline-none focus:ring-2 focus:ring-indigo-400',
          className ?? 'h-12 w-12',
        )}
      >
        <img src={imagem} alt={rotulo} className="h-full w-full object-cover" loading="lazy" />
      </button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{rotulo}</DialogTitle>
          </DialogHeader>
          <img
            src={imagem}
            alt={rotulo}
            className="w-full max-h-[60vh] object-contain rounded-md border bg-muted"
          />
          {titulo && <p className="font-medium text-sm">{titulo}</p>}
          {texto && (
            <p className="text-sm text-muted-foreground whitespace-pre-line max-h-40 overflow-y-auto">
              {texto}
            </p>
          )}
          {video && (
            <a
              href={video}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm text-blue-600 dark:text-blue-400 hover:underline"
            >
              Ver o vídeo do anúncio <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
