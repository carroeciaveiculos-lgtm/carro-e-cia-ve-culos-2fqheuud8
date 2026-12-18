import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { getUrlDocumentoLead } from '@/services/leads-documentos'

// Ver a foto na tela, sem baixar (18/12/2026, pedido da Adriana). A foto do cliente continua no
// bucket PRIVADO: o link é gerado na hora, vale 5 minutos, sem "download" (o navegador só mostra).
// Fotos antigas/enviadas pela loja vêm de endereço próprio (R2) e abrem do mesmo jeito.
export type FotoDaConversa =
  | { tipo: 'privada'; caminho: string; nome: string; legenda?: string }
  | { tipo: 'url'; url: string; legenda?: string }

const ZOOM_MIN = 1
const ZOOM_MAX = 4

export function VisualizadorFotos({
  fotos,
  indice,
  onIndice,
  onFechar,
}: {
  fotos: FotoDaConversa[]
  indice: number | null
  onIndice: (i: number) => void
  onFechar: () => void
}) {
  const { toast } = useToast()
  const aberto = indice !== null && indice >= 0 && indice < fotos.length
  const foto = aberto ? fotos[indice as number] : null
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [giro, setGiro] = useState(0)
  const [baixando, setBaixando] = useState(false)
  // Arrastar a foto ampliada (mouse ou dedo).
  const [desloc, setDesloc] = useState({ x: 0, y: 0 })
  const arrasto = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const area = useRef<HTMLDivElement | null>(null)
  const [tamArea, setTamArea] = useState({ w: 0, h: 0 })
  // A lista é refeita a cada atualização da conversa: o link só é gerado de novo se a FOTO mudar.
  const chave = foto ? (foto.tipo === 'url' ? `u:${foto.url}` : `p:${foto.caminho}`) : ''

  useEffect(() => {
    setZoom(1)
    setGiro(0)
    setDesloc({ x: 0, y: 0 })
    setErro(false)
    setUrl(null)
    if (!chave) return
    if (chave.startsWith('u:')) {
      setUrl(chave.slice(2))
      return
    }
    let ativo = true
    getUrlDocumentoLead(chave.slice(2)).then(({ data, error }) => {
      if (!ativo) return
      if (error || !data?.signedUrl) setErro(true)
      else setUrl(data.signedUrl)
    })
    return () => {
      ativo = false
    }
  }, [chave])

  const anterior = useCallback(() => {
    if (indice !== null && indice > 0) onIndice(indice - 1)
  }, [indice, onIndice])
  const proxima = useCallback(() => {
    if (indice !== null && indice < fotos.length - 1) onIndice(indice + 1)
  }, [indice, fotos.length, onIndice])

  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') anterior()
      if (e.key === 'ArrowRight') proxima()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aberto, anterior, proxima])

  const baixar = async () => {
    if (!foto) return
    if (foto.tipo === 'url') {
      window.open(foto.url, '_blank', 'noopener,noreferrer')
      return
    }
    setBaixando(true)
    const { data, error } = await getUrlDocumentoLead(foto.caminho, foto.nome)
    setBaixando(false)
    if (error || !data?.signedUrl) {
      toast({ title: 'Não foi possível baixar a foto', variant: 'destructive' })
      return
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  const deitada = giro % 180 !== 0

  useEffect(() => {
    if (!aberto) return
    const medir = () => {
      const el = area.current
      if (el) setTamArea({ w: el.clientWidth, h: el.clientHeight })
    }
    const t = window.setTimeout(medir, 50)
    window.addEventListener('resize', medir)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', medir)
    }
  }, [aberto])

  const mudarZoom = (z: number) => {
    const novo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))
    setZoom(novo)
    if (novo === 1) setDesloc({ x: 0, y: 0 })
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-[96vw] w-[96vw] h-[92dvh] p-0 gap-0 flex flex-col bg-background">
        <div className="flex items-center gap-1 border-b px-3 py-2 pr-12 flex-wrap">
          <DialogTitle className="text-sm font-medium mr-auto">
            Foto {(indice ?? 0) + 1} de {fotos.length}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Visualização da foto da conversa, sem baixar para o computador.
          </DialogDescription>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            title="Diminuir"
            aria-label="Diminuir"
            disabled={zoom <= ZOOM_MIN}
            onClick={() => mudarZoom(zoom - 0.5)}
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
          <span className="text-xs tabular-nums w-10 text-center">{Math.round(zoom * 100)}%</span>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            title="Aumentar"
            aria-label="Aumentar"
            disabled={zoom >= ZOOM_MAX}
            onClick={() => mudarZoom(zoom + 0.5)}
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            title="Girar"
            aria-label="Girar"
            onClick={() => setGiro((g) => (g + 90) % 360)}
          >
            <RotateCw className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 ml-1"
            onClick={baixar}
            disabled={baixando}
          >
            {baixando ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <Download className="w-3.5 h-3.5 mr-1" /> Baixar
              </>
            )}
          </Button>
        </div>
        <div className="relative flex-1 min-h-0 bg-muted/60">
          <div
            ref={area}
            className={`absolute inset-0 overflow-hidden flex items-center justify-center touch-none ${
              zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
            onPointerDown={(e) => {
              if (zoom <= 1) return
              e.currentTarget.setPointerCapture(e.pointerId)
              arrasto.current = { x: e.clientX, y: e.clientY, ox: desloc.x, oy: desloc.y }
            }}
            onPointerMove={(e) => {
              const a = arrasto.current
              if (!a) return
              setDesloc({ x: a.ox + e.clientX - a.x, y: a.oy + e.clientY - a.y })
            }}
            onPointerUp={() => {
              arrasto.current = null
            }}
            onWheel={(e) => mudarZoom(zoom + (e.deltaY < 0 ? 0.25 : -0.25))}
          >
            {erro ? (
              <p className="text-sm text-muted-foreground text-center max-w-xs px-4">
                Não foi possível abrir a foto. Você pode não ter acesso a este lead, ou o arquivo
                foi removido.
              </p>
            ) : !url ? (
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            ) : (
              <img
                src={url}
                alt={foto?.legenda || 'Foto da conversa'}
                draggable={false}
                className="object-contain select-none transition-transform duration-150"
                style={{
                  // Girada de lado, a largura da foto ocupa a altura da tela (e vice-versa).
                  maxWidth: (deitada ? tamArea.h : tamArea.w) - 16 || '100%',
                  maxHeight: (deitada ? tamArea.w : tamArea.h) - 16 || '100%',
                  transform: `translate(${desloc.x}px, ${desloc.y}px) scale(${zoom}) rotate(${giro}deg)`,
                }}
              />
            )}
          </div>
          {fotos.length > 1 && (
            <>
              <Button
                size="icon"
                variant="secondary"
                className="absolute left-2 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full shadow"
                title="Foto anterior"
                aria-label="Foto anterior"
                disabled={(indice ?? 0) <= 0}
                onClick={anterior}
              >
                <ChevronLeft className="w-5 h-5" />
              </Button>
              <Button
                size="icon"
                variant="secondary"
                className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full shadow"
                title="Próxima foto"
                aria-label="Próxima foto"
                disabled={(indice ?? 0) >= fotos.length - 1}
                onClick={proxima}
              >
                <ChevronRight className="w-5 h-5" />
              </Button>
            </>
          )}
        </div>
        {foto?.legenda && (
          <p className="border-t px-4 py-2 text-sm whitespace-pre-wrap">{foto.legenda}</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
