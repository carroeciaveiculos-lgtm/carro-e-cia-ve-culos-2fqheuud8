import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { FileCode, Save, Eye, Loader2, FileSignature, Download } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AssinaturaDialog } from '@/components/consignacao/AssinaturaDialog'
import { ChecklistTermoForm } from '@/components/documentos/ChecklistTermoForm'
import {
  checklistVazio,
  montarCamposChecklist,
  validarChecklist,
  type ChecklistTermoState,
} from '@/lib/checklist-termo'
import { getVeiculos, type Veiculo } from '@/services/veiculos'
import { supabase } from '@/lib/supabase/client'
import {
  fetchDocumentTemplates,
  saveDocumentTemplate,
  renderTemplate,
  getSampleData,
  DOCUMENT_TYPES,
  TEMPLATE_MARKERS,
  type DocumentTemplate,
} from '@/services/document-templates'

const CONTRACT_DOC_TYPES = DOCUMENT_TYPES.filter((dt) =>
  ['consignacao', 'compra', 'venda', 'termo_entrada', 'termo_entrega'].includes(dt.type),
)

const TERMOS = ['termo_entrada', 'termo_entrega']

const montarEnderecoProprietario = (v: any): string => {
  const rua = [v.proprietario_logradouro, v.proprietario_numero].filter(Boolean).join(', ')
  return [
    rua,
    v.proprietario_complemento,
    v.proprietario_bairro,
    [v.proprietario_cidade, v.proprietario_estado].filter(Boolean).join('/'),
    v.proprietario_cep ? `CEP ${v.proprietario_cep}` : '',
  ]
    .filter((p) => p && String(p).trim())
    .join(', ')
}

interface DocumentoGerado {
  contrato_id: string
  url: string | null
  numero_contrato: string
}

export default function DocumentTemplatesPage() {
  const [templates, setTemplates] = useState<DocumentTemplate[]>([])
  const [editing, setEditing] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [previewContent, setPreviewContent] = useState<string | null>(null)
  const [previewName, setPreviewName] = useState('')

  const [veiculos, setVeiculos] = useState<Veiculo[]>([])
  const [gerarVeiculoId, setGerarVeiculoId] = useState('')
  const [gerarDocType, setGerarDocType] = useState('venda')
  const [gerarNome, setGerarNome] = useState('')
  const [gerarEmail, setGerarEmail] = useState('')
  const [gerarTelefone, setGerarTelefone] = useState('')
  const [gerarCpf, setGerarCpf] = useState('')
  const [gerarRg, setGerarRg] = useState('')
  const [gerarEndereco, setGerarEndereco] = useState('')
  const [checklist, setChecklist] = useState<ChecklistTermoState>(checklistVazio())
  const isTermo = TERMOS.includes(gerarDocType)
  const [gerando, setGerando] = useState(false)
  const [documentoGerado, setDocumentoGerado] = useState<DocumentoGerado | null>(null)

  useEffect(() => {
    getVeiculos().then(({ data }) => setVeiculos(data || []))
  }, [])

  useEffect(() => {
    const v = veiculos.find((v) => v.id === gerarVeiculoId) as any
    if (v) {
      setGerarNome(v.proprietario_nome || '')
      setGerarEmail(v.proprietario_email || '')
      setGerarTelefone(v.proprietario_telefone || '')
      setGerarCpf(v.proprietario_cpf || '')
      setGerarRg(v.proprietario_rg || '')
      setGerarEndereco(montarEnderecoProprietario(v))
    }
  }, [gerarVeiculoId, veiculos])

  useEffect(() => {
    setChecklist(checklistVazio())
    setDocumentoGerado(null)
  }, [gerarDocType])

  const handleGerarDocumento = async () => {
    if (!gerarNome.trim()) {
      toast.error('Informe o nome do cliente')
      return
    }
    if (isTermo) {
      if (!gerarVeiculoId) {
        toast.error('Escolha o veículo do estoque')
        return
      }
      const erros = validarChecklist(checklist, gerarDocType === 'termo_entrega')
      if (erros.length) {
        toast.error(erros[0])
        return
      }
    }
    setGerando(true)
    setDocumentoGerado(null)
    try {
      const { data, error } = await supabase.functions.invoke('gerar-pdf-contrato', {
        body: {
          veiculo_id: gerarVeiculoId || undefined,
          document_type: gerarDocType,
          proprietario_nome: gerarNome,
          proprietario_email: gerarEmail || undefined,
          proprietario_telefone: gerarTelefone || undefined,
          proprietario_cpf: gerarCpf || undefined,
          ...(isTermo
            ? {
                proprietario_rg: gerarRg,
                proprietario_endereco: gerarEndereco,
                campos: montarCamposChecklist(checklist),
              }
            : {}),
        },
      })
      if (error) throw new Error(error.message)
      if (!data?.success) throw new Error(data?.error || 'Falha ao gerar documento')

      setDocumentoGerado({
        contrato_id: data.contrato_id,
        url: data.url,
        numero_contrato: data.numero_contrato,
      })
      toast.success(`${data.document_name} gerado (${data.numero_contrato})`)
    } catch (err: any) {
      toast.error(`Erro ao gerar documento: ${err.message}`)
    } finally {
      setGerando(false)
    }
  }

  // Modo ensaio: PDF do termo com dados fictícios fixos, sem gravar nada no sistema.
  const [gerandoEnsaio, setGerandoEnsaio] = useState(false)
  const handleEnsaio = async () => {
    setGerandoEnsaio(true)
    try {
      const { data, error } = await supabase.functions.invoke('gerar-pdf-contrato', {
        body: {
          document_type: gerarDocType,
          ensaio: true,
          campos: montarCamposChecklist(checklist),
        },
      })
      if (error) throw new Error(error.message)
      if (!data?.success || !data?.pdf_base64) throw new Error(data?.error || 'Falha no ensaio')
      const bin = atob(data.pdf_base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      toast.success('Exemplo gerado com dados fictícios (nada foi salvo)')
    } catch (err: any) {
      toast.error(`Erro ao gerar exemplo: ${err.message}`)
    } finally {
      setGerandoEnsaio(false)
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchDocumentTemplates()
      setTemplates(data)
      const map: Record<string, string> = {}
      data.forEach((t) => {
        map[t.document_type] = t.content
      })
      setEditing(map)
    } catch (err: any) {
      toast.error(`Erro ao carregar: ${err?.message}`)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleSave = async (docType: string) => {
    setSaving(docType)
    try {
      await saveDocumentTemplate(docType, editing[docType])
      setTemplates((prev) =>
        prev.map((t) => (t.document_type === docType ? { ...t, content: editing[docType] } : t)),
      )
      toast.success('Template salvo com sucesso!')
    } catch (err: any) {
      toast.error(`Erro ao salvar: ${err?.message}`)
    } finally {
      setSaving(null)
    }
  }

  const handlePreview = (docType: string) => {
    const tpl = templates.find((t) => t.document_type === docType)
    if (!tpl) return
    const rendered = renderTemplate(editing[docType] || '', getSampleData())
    setPreviewContent(rendered)
    setPreviewName(tpl.name)
  }

  const isDirty = (docType: string) => {
    const tpl = templates.find((t) => t.document_type === docType)
    return tpl && editing[docType] !== tpl.content
  }

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileCode className="h-7 w-7" />
          Modelos de Documentos
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          Gerencie os templates de documentos com marcadores dinâmicos.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileSignature className="h-5 w-5" />
            Gerar Documento de Contrato
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Gera o PDF de um contrato de verdade (venda, compra, consignação, termo de entrada ou
            termo de entrega) a partir do template abaixo, e libera as opções de assinatura — física
            (baixar e imprimir) ou eletrônica via Autentique (link por WhatsApp/e-mail).
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo de documento</Label>
              <Select value={gerarDocType} onValueChange={setGerarDocType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTRACT_DOC_TYPES.map((dt) => (
                    <SelectItem key={dt.type} value={dt.type}>
                      {dt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">
                {isTermo ? 'Veículo do estoque *' : 'Veículo (opcional)'}
              </Label>
              <Select value={gerarVeiculoId} onValueChange={setGerarVeiculoId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um veículo" />
                </SelectTrigger>
                <SelectContent>
                  {veiculos.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.marca} {v.modelo} — {v.placa || 'sem placa'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">
                {gerarDocType === 'termo_entrega'
                  ? 'Nome de quem recebe o carro *'
                  : gerarDocType === 'termo_entrada'
                    ? 'Nome do proprietário *'
                    : 'Nome do cliente *'}
              </Label>
              <Input value={gerarNome} onChange={(e) => setGerarNome(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">E-mail do cliente</Label>
              <Input
                type="email"
                value={gerarEmail}
                onChange={(e) => setGerarEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Telefone / WhatsApp</Label>
              <Input value={gerarTelefone} onChange={(e) => setGerarTelefone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">CPF</Label>
              <Input value={gerarCpf} onChange={(e) => setGerarCpf(e.target.value)} />
            </div>
            {isTermo && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs">RG</Label>
                  <Input value={gerarRg} onChange={(e) => setGerarRg(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Endereço</Label>
                  <Input value={gerarEndereco} onChange={(e) => setGerarEndereco(e.target.value)} />
                </div>
              </>
            )}
          </div>

          {gerarDocType === 'termo_entrega' && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
              Os dados acima vêm do proprietário cadastrado no veículo. Na entrega por venda, troque
              pelos dados do comprador.
            </p>
          )}

          {isTermo && (
            <ChecklistTermoForm
              value={checklist}
              onChange={setChecklist}
              mostrarMotivo={gerarDocType === 'termo_entrega'}
            />
          )}

          <Button onClick={handleGerarDocumento} disabled={gerando}>
            {gerando ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <FileSignature className="h-3.5 w-3.5 mr-1.5" />
            )}
            Gerar Documento
          </Button>

          {isTermo && (
            <Button variant="outline" onClick={handleEnsaio} disabled={gerandoEnsaio}>
              {gerandoEnsaio ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
              Ver exemplo (dados fictícios, nada é salvo)
            </Button>
          )}

          {documentoGerado && (
            <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg mt-2">
              <p className="text-sm text-slate-700">
                <strong>{documentoGerado.numero_contrato}</strong> gerado com sucesso.
              </p>
              <div className="flex gap-2">
                {documentoGerado.url && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={documentoGerado.url} target="_blank" rel="noreferrer">
                      <Download className="w-3.5 h-3.5 mr-1.5" /> Baixar PDF
                    </a>
                  </Button>
                )}
                <AssinaturaDialog
                  contratoId={documentoGerado.contrato_id}
                  emailCliente={gerarEmail}
                  nomeCliente={gerarNome}
                  proprietarioTelefone={gerarTelefone}
                  proprietarioCpf={gerarCpf}
                  numeroContrato={documentoGerado.numero_contrato}
                  pdfUrl={documentoGerado.url || undefined}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="py-3">
          <p className="text-xs font-medium text-blue-700 mb-1">Marcadores disponíveis:</p>
          <div className="flex flex-wrap gap-1">
            {TEMPLATE_MARKERS.map((m) => (
              <Badge key={m} variant="secondary" className="text-[10px] font-mono">
                {`{{${m}}}`}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {DOCUMENT_TYPES.map((dt) => {
            const tpl = templates.find((t) => t.document_type === dt.type)
            return (
              <Card key={dt.type}>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    {dt.label}
                    {isDirty(dt.type) && (
                      <Badge
                        variant="outline"
                        className="text-xs bg-yellow-50 text-yellow-700 border-yellow-300"
                      >
                        Não salvo
                      </Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Textarea
                    value={editing[dt.type] || ''}
                    onChange={(e) => setEditing((prev) => ({ ...prev, [dt.type]: e.target.value }))}
                    className="min-h-[200px] font-mono text-sm"
                    placeholder="Digite o conteúdo do template..."
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {(editing[dt.type] || '').length} caracteres
                    </span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => handlePreview(dt.type)}>
                        <Eye className="h-3.5 w-3.5 mr-1.5" />
                        Visualizar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleSave(dt.type)}
                        disabled={saving === dt.type || !isDirty(dt.type)}
                      >
                        {saving === dt.type ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Salvar
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={!!previewContent} onOpenChange={(v) => !v && setPreviewContent(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pré-visualização — {previewName}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[500px]">
            <pre className="text-sm whitespace-pre-wrap font-slate-700 p-2">{previewContent}</pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  )
}
