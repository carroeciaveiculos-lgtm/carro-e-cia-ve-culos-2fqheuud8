import { useState } from 'react'
import { Loader2, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { getUrlDocumentoLead } from '@/services/leads-documentos'

// Áudio guardado no bucket PRIVADO `leads-documentos` (18/12/2026): o do cliente e o que a equipe
// gravou no chat. O link só é gerado no clique em "Ouvir" (vale 5 minutos) e não baixa o arquivo.
export function AudioDaConversa({ caminho, rotulo }: { caminho: string; rotulo: string }) {
  const { toast } = useToast()
  const [url, setUrl] = useState<string | null>(null)
  const [abrindo, setAbrindo] = useState(false)

  const ouvir = async () => {
    setAbrindo(true)
    const { data, error } = await getUrlDocumentoLead(caminho)
    setAbrindo(false)
    if (error || !data?.signedUrl) {
      toast({
        title: 'Não foi possível abrir o áudio',
        description: 'Você pode não ter acesso a este lead, ou o arquivo foi removido.',
        variant: 'destructive',
      })
      return
    }
    setUrl(data.signedUrl)
  }

  if (url) {
    return (
      <audio
        src={url}
        controls
        autoPlay
        className="h-9 w-full max-w-[260px]"
        aria-label={rotulo}
        onError={() => setUrl(null)}
      />
    )
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className="w-fit"
      onClick={ouvir}
      disabled={abrindo}
      aria-label={`Ouvir ${rotulo.toLowerCase()}`}
    >
      {abrindo ? (
        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
      ) : (
        <Play className="w-3 h-3 mr-1" />
      )}
      Ouvir {rotulo.toLowerCase()}
    </Button>
  )
}
