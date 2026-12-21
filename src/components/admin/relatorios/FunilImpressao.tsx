import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { BRAND } from '@/lib/brand'
import { dataBR, type Funil } from '@/lib/funil'
import { FunilConteudo } from './FunilConteudo'

// Prévia e folha A4 do funil. Mesmo esquema do Monitoramento de Campanhas: a folha fica num portal
// no <body> e, ao imprimir, o CSS esconde todo o resto da página. Só totais, nada de cliente.
const CSS = `
@page { size: A4 portrait; margin: 12mm; }
@media print {
  body > *:not(#funil-impressao) { display: none !important; }
  html, body { background: #fff !important; }
  #funil-impressao { position: static !important; overflow: visible !important; background: none !important; }
  #funil-impressao .barra { display: none !important; }
  #funil-impressao .papel { width: auto !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; }
  #funil-impressao table { font-size: 8pt; }
}`

export function FunilImpressao({
  atual,
  anterior,
  hoje,
  onFechar,
}: {
  atual: Funil
  anterior: Funil
  hoje: string
  onFechar: () => void
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onFechar])

  return createPortal(
    <div
      id="funil-impressao"
      role="dialog"
      aria-label="Prévia da impressão"
      className="fixed inset-0 z-[9999] overflow-auto bg-neutral-600"
    >
      <style>{CSS}</style>
      <div className="barra sticky top-0 z-10 flex justify-end gap-2 bg-neutral-800 p-3">
        <Button onClick={() => window.print()}>Imprimir ou salvar PDF</Button>
        <Button variant="secondary" onClick={onFechar}>
          Fechar
        </Button>
      </div>
      <div className="papel mx-auto my-4 w-[210mm] max-w-full bg-white p-[12mm] shadow-xl">
        <div className="flex items-center justify-between border-b-2 border-red-700 pb-3 mb-4">
          <img src={BRAND.logoUrl} alt={BRAND.name} className="h-14 w-auto" />
          <div className="text-right">
            <h2 className="text-lg font-bold text-slate-900">Funil do anúncio à venda</h2>
            <p className="text-sm text-slate-600">
              {dataBR(atual.inicio)} a {dataBR(atual.fim)}
            </p>
          </div>
        </div>
        <FunilConteudo atual={atual} anterior={anterior} hoje={hoje} />
      </div>
    </div>,
    document.body,
  )
}
