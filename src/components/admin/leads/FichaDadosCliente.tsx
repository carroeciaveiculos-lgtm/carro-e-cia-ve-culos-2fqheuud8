import { useEffect, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import {
  gerarResumoDoLead,
  listarDocumentosDoLead,
  type DocumentoDoLead,
} from '@/services/leads-documentos'
import { ArquivoDoLead } from './ArquivoDoLead'

const cartao = 'bg-card p-4 rounded-xl border shadow-sm space-y-3'
const tituloCartao = 'text-xs font-bold text-muted-foreground uppercase block border-b pb-2'

const dataCurta = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

// "Dados do cliente" na ficha do lead (12/12/2026, Fase 1 de docs/plano-aba-dados-do-cliente.md):
// os documentos que o cliente mandou pelo WhatsApp e o resumo da IA num lugar só.
// Nome, telefone, e-mail e CPF continuam no bloco de dados acima (FichaDados), sem duplicar.
export function FichaDadosCliente({ lead }: { lead: any }) {
  const { toast } = useToast()
  const [documentos, setDocumentos] = useState<DocumentoDoLead[]>([])
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)
  const [resumo, setResumo] = useState<string | null>(lead?.ai_summary ?? null)
  const [gerando, setGerando] = useState(false)

  useEffect(() => {
    setResumo(lead?.ai_summary ?? null)
  }, [lead?.id, lead?.ai_summary])

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setFalhou(false)
    listarDocumentosDoLead(lead.id).then(({ data, error }) => {
      if (!ativo) return
      setDocumentos(data)
      setFalhou(!!error)
      setCarregando(false)
    })
    return () => {
      ativo = false
    }
  }, [lead.id])

  const gerarResumo = async () => {
    setGerando(true)
    const { resumo: texto, erro } = await gerarResumoDoLead(lead.id)
    setGerando(false)
    if (erro) {
      toast({ title: 'Resumo não gerado', description: erro, variant: 'destructive' })
      return
    }
    setResumo(texto)
  }

  return (
    <div className={cartao}>
      <Label className={tituloCartao}>Dados do cliente</Label>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Documentos enviados</span>
          {documentos.length > 0 && (
            <span className="text-[11px] text-muted-foreground">{documentos.length}</span>
          )}
        </div>
        {carregando ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-3 h-3 animate-spin" /> Carregando…
          </div>
        ) : falhou ? (
          <p className="text-xs text-destructive">Não foi possível carregar os documentos agora.</p>
        ) : documentos.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhum documento enviado pelo cliente neste lead.
          </p>
        ) : (
          <ul className="space-y-3">
            {documentos.map((doc) => (
              <li key={doc.id} className="space-y-1">
                <ArquivoDoLead arquivo={doc} />
                <p className="text-[10px] text-muted-foreground">
                  Enviado em {dataCurta(doc.enviadoEm)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2 border-t pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            Resumo da conversa (IA)
          </span>
          <Button size="sm" variant="outline" onClick={gerarResumo} disabled={gerando}>
            {gerando ? (
              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3 mr-1" />
            )}
            {resumo ? 'Atualizar resumo' : 'Gerar resumo'}
          </Button>
        </div>
        {resumo ? (
          <p className="text-xs text-foreground whitespace-pre-wrap">{resumo}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Ainda sem resumo. O botão lê a conversa e resume em poucas linhas.
          </p>
        )}
      </div>
    </div>
  )
}
