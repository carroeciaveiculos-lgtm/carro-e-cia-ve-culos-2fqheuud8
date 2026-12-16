import { Copy, Facebook, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getShareText, getShareUrl } from '@/lib/cta-router'
import { trackCTAClick } from '@/lib/tracking'

// 16/12/2026 (pedido da Dryka): janela de compartilhar do computador, usada no card do /estoque
// e na página do veículo. No celular quem aparece é a lista de apps do próprio aparelho
// (handleShareCTA em cta-router.ts).
export function ShareVehicleDialog({
  vehicle,
  open,
  onOpenChange,
  source,
}: {
  vehicle: any
  open: boolean
  onOpenChange: (open: boolean) => void
  source: string
}) {
  if (!vehicle) return null
  const shareUrl = getShareUrl(vehicle)
  const shareText = getShareText(vehicle)

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success('Link copiado!')
    } catch {
      toast.error('Não consegui copiar. Selecione o link e copie manualmente.')
    }
    trackCTAClick('Compartilhar Veículo (Copiado)', source)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Compartilhar veículo</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <label className="text-sm font-bold mb-2 block" htmlFor="link-compartilhar">
              Link do anúncio
            </label>
            <Input
              id="link-compartilhar"
              value={shareUrl}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              className="bg-muted font-mono text-sm"
            />
            <p className="text-xs text-muted-foreground mt-2">
              Quem receber vê a foto, o modelo e o preço do carro.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Button variant="outline" onClick={copiar}>
              <Copy className="w-4 h-4 mr-2" /> Copiar link
            </Button>
            <Button asChild className="bg-[#25D366] hover:bg-[#20bd5a] text-white">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackCTAClick('Compartilhar Veículo (WhatsApp)', source)}
              >
                <MessageCircle className="w-4 h-4 mr-2" /> WhatsApp
              </a>
            </Button>
            <Button asChild className="bg-[#1877F2] hover:bg-[#166fe0] text-white">
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackCTAClick('Compartilhar Veículo (Facebook)', source)}
              >
                <Facebook className="w-4 h-4 mr-2" /> Facebook
              </a>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
