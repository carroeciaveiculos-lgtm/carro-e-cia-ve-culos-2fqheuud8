import { useRef, useState } from 'react'
import { Download, FileUp, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import {
  baixarCsv,
  conferirPlanilha,
  LIMITE_LINHAS_IMPORTACAO,
  lerCsv,
  montarModeloCsv,
  type LeadParaImportar,
  type LinhaRecusada,
} from '@/lib/planilha-leads'
import {
  gravarLeadsImportados,
  listarVendedoresAtivos,
  telefonesJaNoCrm,
} from '@/services/importar-leads'

// Botão "Importar" da tela Leads (17/12/2026). Fluxo em 2 passos, nada é gravado antes do
// "Importar N leads": 1) escolher o arquivo CSV e ver a conferência (quantos entram, quais linhas
// ficam de fora e por quê, sem mostrar nome nem telefone); 2) confirmar. Lead importado entra com
// a Clara desligada e não gera aviso de lead novo.

interface Conferencia {
  arquivo: string
  prontos: LeadParaImportar[]
  recusadas: LinhaRecusada[]
  jaNoCrm: number
  ignoradasExemplo: number
  comAviso: number
}

export function ImportarLeadsDialog({
  open,
  onOpenChange,
  onImportado,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onImportado: () => void
}) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [conferindo, setConferindo] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [gravados, setGravados] = useState(0)
  const [conferencia, setConferencia] = useState<Conferencia | null>(null)

  const limpar = () => {
    setConferencia(null)
    setGravados(0)
    if (inputRef.current) inputRef.current.value = ''
  }

  const fechar = (v: boolean) => {
    if (gravando) return
    if (!v) limpar()
    onOpenChange(v)
  }

  const erro = (descricao: string) =>
    toast({
      title: 'Não foi possível conferir a planilha',
      description: descricao,
      variant: 'destructive',
    })

  const aoEscolherArquivo = async (arquivo: File | undefined) => {
    if (!arquivo) return
    setConferencia(null)
    if (!/\.csv$/i.test(arquivo.name)) {
      erro(
        'Envie o arquivo em CSV. No Excel ou no Google Planilhas: Arquivo → Salvar como / Fazer download → CSV.',
      )
      return
    }
    if (arquivo.size > 5 * 1024 * 1024) {
      erro('Arquivo maior que 5 MB. Divida a planilha em partes.')
      return
    }
    setConferindo(true)
    try {
      const linhas = lerCsv(await arquivo.text())
      if (linhas.length - 1 > LIMITE_LINHAS_IMPORTACAO) {
        erro(
          `A planilha tem ${linhas.length - 1} linhas. O limite é ${LIMITE_LINHAS_IMPORTACAO} por vez: divida em partes.`,
        )
        return
      }
      const vendedores = await listarVendedoresAtivos()
      if (vendedores.error) {
        erro(mensagemErroAmigavel(vendedores.error))
        return
      }
      const r = conferirPlanilha(linhas, vendedores.data)
      if (r.faltando.length) {
        erro(
          `Faltam as colunas: ${r.faltando.join(', ')}. Baixe o modelo para ver os nomes certos.`,
        )
        return
      }
      const repetidos = await telefonesJaNoCrm(r.prontos.map((l) => l.telefone))
      if (repetidos.error) {
        erro(mensagemErroAmigavel(repetidos.error))
        return
      }
      const recusadas = [...r.recusadas]
      const prontos: LeadParaImportar[] = []
      for (const l of r.prontos) {
        if (repetidos.data.has(l.telefone))
          recusadas.push({ linha: l.linha, motivo: 'já existe no CRM' })
        else prontos.push(l)
      }
      recusadas.sort((a, b) => a.linha - b.linha)
      setConferencia({
        arquivo: arquivo.name,
        prontos,
        recusadas,
        jaNoCrm: repetidos.data.size,
        ignoradasExemplo: r.ignoradasExemplo,
        comAviso: prontos.filter((l) => l.avisos.length).length,
      })
    } catch (e) {
      erro(mensagemErroAmigavel(e))
    } finally {
      setConferindo(false)
    }
  }

  const importar = async () => {
    if (!conferencia?.prontos.length) return
    setGravando(true)
    setGravados(0)
    const { data, error } = await gravarLeadsImportados(conferencia.prontos, setGravados)
    setGravando(false)
    if (error) {
      toast({
        title: data ? `Importação parou depois de ${data} leads` : 'Nenhum lead foi importado',
        description: `${mensagemErroAmigavel(error)} Confira a planilha: os já gravados aparecem como "já existe no CRM" se você importar de novo.`,
        variant: 'destructive',
      })
      if (data) onImportado()
      return
    }
    toast({
      title: `${data} leads importados`,
      description: 'Eles entraram com a Clara desligada e sem aviso para a equipe.',
    })
    onImportado()
    limpar()
    onOpenChange(false)
  }

  const avisos = conferencia?.prontos.filter((l) => l.avisos.length) || []

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar leads de planilha</DialogTitle>
          <DialogDescription>
            Uma linha por lead, no mesmo modelo da exportação (Relatórios → Leads). Obrigatórios:
            Nome e Telefone com DDD.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => baixarCsv('modelo_importar_leads.csv', montarModeloCsv())}
            >
              <Download className="w-4 h-4" /> Baixar modelo
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              disabled={conferindo || gravando}
              onClick={() => inputRef.current?.click()}
            >
              {conferindo ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileUp className="w-4 h-4" />
              )}
              {conferindo ? 'Conferindo...' : 'Escolher arquivo CSV'}
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              data-testid="arquivo-importar-leads"
              onChange={(e) => aoEscolherArquivo(e.target.files?.[0])}
            />
          </div>

          <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-0.5">
            <li>Número que já está no CRM fica de fora (não duplica).</li>
            <li>
              O lead importado entra com a Clara desligada: nenhuma mensagem é enviada ao cliente.
            </li>
            <li>Não gera aviso de lead novo para a equipe.</li>
          </ul>

          {conferencia && (
            <div className="rounded-md border p-3 space-y-2" data-testid="conferencia-importacao">
              <p className="font-medium">{conferencia.arquivo}</p>
              <p>
                <strong>{conferencia.prontos.length}</strong> leads prontos para importar.
                {conferencia.recusadas.length > 0 && (
                  <> {conferencia.recusadas.length} linhas ficam de fora.</>
                )}
                {conferencia.ignoradasExemplo > 0 && <> A linha de exemplo foi ignorada.</>}
              </p>
              {conferencia.recusadas.length > 0 && (
                <div className="max-h-32 overflow-auto text-xs text-red-700 dark:text-red-300">
                  {conferencia.recusadas.slice(0, 100).map((r) => (
                    <div key={`${r.linha}-${r.motivo}`}>
                      Linha {r.linha}: {r.motivo}
                    </div>
                  ))}
                  {conferencia.recusadas.length > 100 && (
                    <div>... e mais {conferencia.recusadas.length - 100}</div>
                  )}
                </div>
              )}
              {avisos.length > 0 && (
                <div className="max-h-24 overflow-auto text-xs text-amber-700 dark:text-amber-300">
                  {avisos.slice(0, 50).map((l) => (
                    <div key={l.linha}>
                      Linha {l.linha}: {l.avisos.join('; ')}
                    </div>
                  ))}
                </div>
              )}
              {gravando && (
                <p className="text-xs">
                  Gravando... {gravados} de {conferencia.prontos.length}
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => fechar(false)} disabled={gravando}>
            Cancelar
          </Button>
          <Button
            onClick={importar}
            disabled={!conferencia?.prontos.length || gravando || conferindo}
          >
            {gravando ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
            {conferencia?.prontos.length
              ? `Importar ${conferencia.prontos.length} leads`
              : 'Importar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
