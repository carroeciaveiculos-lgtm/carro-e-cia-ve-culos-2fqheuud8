import { useEffect, useState } from 'react'
import { Eye, FileText, Image as ImageIcon, Loader2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { getUrlDocumentoLead } from '@/services/leads-documentos'
import { VisualizadorFotos } from '@/components/admin/leads/VisualizadorFotos'
import {
  ehImagem,
  rotuloDoTipo,
  tamanhoLegivel,
  type ArquivoDoLead as Arquivo,
} from '@/lib/lead-arquivo'

// Foto ou documento que o cliente mandou pelo WhatsApp. O link é gerado na hora (expira em 5 min).
// Documentos só são baixados, nunca abertos no navegador: não há antivírus no caminho.
// 18/12/2026: FOTO abre na tela (visualizador), sem baixar. Quem passa onAbrirImagem (o chat)
// abre o visualizador com todas as fotos da conversa; sem ele, abre só esta foto.
export function ArquivoDoLead({
  arquivo,
  onAbrirImagem,
}: {
  arquivo: Arquivo
  onAbrirImagem?: () => void
}) {
  const { toast } = useToast()
  const [previa, setPrevia] = useState<string | null>(null)
  const [abrindo, setAbrindo] = useState(false)
  const [vendoSozinha, setVendoSozinha] = useState(false)
  const imagem = ehImagem(arquivo.mime)
  const verFoto = () => (onAbrirImagem ? onAbrirImagem() : setVendoSozinha(true))

  useEffect(() => {
    if (!imagem) return
    let ativo = true
    getUrlDocumentoLead(arquivo.caminho).then(({ data }) => {
      if (ativo) setPrevia(data?.signedUrl ?? null)
    })
    return () => {
      ativo = false
    }
  }, [arquivo.caminho, imagem])

  const baixar = async () => {
    setAbrindo(true)
    const { data, error } = await getUrlDocumentoLead(arquivo.caminho, arquivo.nome)
    setAbrindo(false)
    if (error || !data?.signedUrl) {
      toast({
        title: 'Não foi possível abrir o arquivo',
        description: 'Você pode não ter acesso a este lead, ou o arquivo foi removido.',
        variant: 'destructive',
      })
      return
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="flex flex-col gap-2">
      {imagem && previa && (
        <button
          type="button"
          onClick={verFoto}
          className="text-left"
          title="Ver a foto na tela"
          aria-label="Ver a foto na tela"
        >
          <img
            src={previa}
            alt="Imagem enviada pelo cliente"
            className="max-w-[220px] max-h-[220px] rounded-lg border object-cover hover:opacity-90 transition-opacity"
          />
        </button>
      )}
      <div className="flex items-center gap-2 rounded-lg border bg-muted/50 p-2 min-w-[220px]">
        {imagem ? (
          <ImageIcon className="w-5 h-5 text-muted-foreground shrink-0" />
        ) : (
          <FileText className="w-5 h-5 text-muted-foreground shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate" title={arquivo.nome}>
            {arquivo.nome}
          </p>
          <p className="text-xs text-muted-foreground">
            {rotuloDoTipo(arquivo.mime)}
            {arquivo.bytes ? ` · ${tamanhoLegivel(arquivo.bytes)}` : ''}
          </p>
        </div>
        {imagem ? (
          <Button size="sm" variant="outline" onClick={verFoto}>
            <Eye className="w-3 h-3 mr-1" /> Ver
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={baixar} disabled={abrindo}>
            {abrindo ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3 mr-1" />
            )}
            {abrindo ? '' : 'Abrir'}
          </Button>
        )}
      </div>
      {!imagem && (
        <p className="text-[10px] text-muted-foreground">
          Arquivo de cliente, sem verificação de vírus: abra só se confiar no cliente.
        </p>
      )}
      {arquivo.legenda && (
        <p className="text-sm text-foreground whitespace-pre-wrap">{arquivo.legenda}</p>
      )}
      {vendoSozinha && (
        <VisualizadorFotos
          fotos={[
            {
              tipo: 'privada',
              caminho: arquivo.caminho,
              nome: arquivo.nome,
              legenda: arquivo.legenda,
            },
          ]}
          indice={0}
          onIndice={() => {}}
          onFechar={() => setVendoSozinha(false)}
        />
      )}
    </div>
  )
}
