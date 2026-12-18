import { useState, useEffect, useRef } from 'react'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { montarHistoricoFipe, normalizarMesFipe } from '@/lib/fipe-ref'
import { codigoFipeDiverge } from '@/lib/fipe-cadastro'
import { BuscaFipeDialog, type EscolhaFipe } from '@/components/admin/estoque/BuscaFipeDialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { AssinaturaDialog } from '@/components/consignacao/AssinaturaDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { ScrollArea } from '@/components/ui/scroll-area'
import { CurrencyInput } from '@/components/ui/currency-input'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Line, LineChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { cn, sanitizePhone, extractFinalPlaca } from '@/lib/utils'
import { resizeImages } from '@/lib/image-resize'
import { uploadToR2 } from '@/lib/r2-upload'
import { ACCEPT_IMAGEM_COM_HEIC, converterHeicsParaJpeg } from '@/lib/heic-to-jpeg'
import { converterFotosHeicDaLista, urlEhHeic } from '@/lib/fotos-heic'
import { BatchPhotoUploader } from '@/components/admin/BatchPhotoUploader'
import { ImagensCriativoPanel } from '@/components/admin/estoque/ImagensCriativoPanel'
import { ImageEditorModal } from '@/components/admin/ImageEditorModal'
import { DocumentPreviewDialog } from '@/components/admin/DocumentPreviewDialog'
import { getFipeHistoricoVeiculo } from '@/services/fipe'
import {
  fetchFraseFinal,
  FRASE_FINAL_PADRAO,
  LIMITE_DESCRICAO_GERAL,
  LIMITE_DESCRICAO_WEBMOTORS,
} from '@/services/ai-prompts'
import { notasParaIA } from '@/lib/notas-para-ia'
import { CriativoAnuncioPanel } from '@/components/admin/estoque/CriativoAnuncioPanel'
import { MapeamentoCatalogoDialog } from '@/components/admin/portais/MapeamentoCatalogoDialog'
import type { PlataformaMapeavel } from '@/lib/mapeamento-catalogo'
import { CORES_PADRAO, normalizarCor } from '@/lib/cor-veiculo'
import { checarAtributosPortais } from '@/services/catalogos-portais'
import { montarTituloMLPreview } from '@/lib/ml-title'
import { OPCOES_LUGARES, textoIndicaSeteLugares } from '@/lib/lugares'
import {
  checkDiamondQuota,
  saveListingPreference,
  mlListingTypeToPreference,
} from '@/services/listing-preferences'
import {
  Camera,
  Search,
  Trash2,
  Send,
  Car,
  Settings,
  LineChart as ChartIcon,
  Users,
  QrCode,
  FileCheck,
  ImageIcon,
  Sparkles,
  ExternalLink,
  Plus,
  Star,
  UploadCloud,
  GripHorizontal,
  Eye,
  Wand2,
  CheckCircle,
  RefreshCw,
  Loader2,
  AlertTriangle,
  X,
} from 'lucide-react'

const CHECKLIST_INSPECAO = [
  'Chave Reserva',
  'Manual do Proprietário',
  'Tapetes Originais',
  'Sistema de Som Original',
  'Estepe em Bom Estado',
  'Macaco e Chave de Roda',
  'Triângulo',
  'Pintura Sem Riscos',
  'Estofado Conservado',
]
const CARACTERISTICAS_LIST = [
  'Adaptado para Def. Físico',
  'Único Dono',
  'Blindado',
  'Garantia de Fábrica',
  'IPVA Pago',
  'Licenciado',
  'Passagem por leilão',
  'Revisado em Concessionária',
  ...CHECKLIST_INSPECAO,
]
const OPCIONAIS_LIST = [
  'Airbag',
  'Alarme',
  'Ar condicionado',
  'Bancos de Couro',
  'Câmera de ré',
  'Computador de bordo',
  'Direção Elétrica',
  'Direção Hidraulica',
  'Freios ABS',
  'GPS',
  'Sensor de estacionamento',
  'Teto solar',
  'Tração 4x4',
  'Travas elétricas',
  'Vidros elétricos',
]

// Roteiro Padrão de Fotografia de Veículos — Carro&Cia (08/2026), 20 fotos por carro.
// A ordem aqui é a ordem final publicada no site quando o operador salva o roteiro.
const PHOTO_ROTEIRO = [
  'Capa principal (frente 3/4)',
  'Frente em ângulo',
  'Traseira em ângulo',
  'Lateral esquerda inteira',
  'Lateral direita inteira',
  'Frente reta',
  'Traseira reta',
  'Painel e volante',
  'Bancos dianteiros',
  'Bancos traseiros',
  'Quilometragem no painel',
  'Central multimídia',
  'Rodas e pneus',
  'Porta-malas',
  'Motor',
  'Painel aceso',
  'Detalhe acabamento porta dianteira',
  'Detalhe pneu traseiro',
  'Teto solar / detalhe exclusivo',
  'Manual e cópia de chave',
]

// Reconhece o prefixo numérico do roteiro (01_capa.jpg, 02_frente_angulo.jpg...)
// no nome do arquivo. Retorna o índice do slot (0-based) ou null se não reconhecer.
function extractRoteiroSlot(url: string): number | null {
  const fileName = url.split('/').pop() || ''
  const match = fileName.match(/^0*(\d{1,2})[_-]/)
  if (!match) return null
  const n = parseInt(match[1], 10)
  return n >= 1 && n <= PHOTO_ROTEIRO.length ? n - 1 : null
}

function sanitizeFolderName(str: string): string {
  if (!str) return 'desconhecido'
  return str
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .toLowerCase()
}

const chartConfig = { valor: { label: 'Valor (R$)', color: 'hsl(var(--primary))' } }

export default function VehicleFormModal({ isOpen, onClose, vehicleId, onSuccess }: any) {
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState('geral')
  // Fila de confirmação de mapeamento de catálogo depois de salvar (uma
  // plataforma por vez, ver MapeamentoCatalogoDialog em modo "confirmar").
  // `liberar`: veículo novo/rascunho — só vira "disponivel" depois do mapeamento
  // (a confirmação é obrigatória e o formulário não fecha antes).
  const [filaMapeamento, setFilaMapeamento] = useState<{
    veiculoId: string
    plataformas: PlataformaMapeavel[]
    liberar: boolean
  } | null>(null)
  // Veículo gravado como rascunho nesta sessão do formulário: se o salvar for
  // refeito (ex.: depois de "Voltar e corrigir"), continua como rascunho até o
  // mapeamento fechar — senão o segundo clique o liberaria sem mapear.
  const rascunhoDestaSessao = useRef(false)
  const [loadingWmMapeamento, setLoadingWmMapeamento] = useState(false)
  const [loadingPlaca, setLoadingPlaca] = useState(false)
  const [leadsCount, setLeadsCount] = useState(0)
  const [despesas, setDespesas] = useState<any[]>([])
  const [mediaAssets, setMediaAssets] = useState<any[]>([])
  const [documentos, setDocumentos] = useState<any[]>([])
  const [contrato, setContrato] = useState<any>(null)
  const [cpfInfo, setCpfInfo] = useState<any>(null)
  const [isMediaCenterOpen, setIsMediaCenterOpen] = useState(false)
  const [mediaSearch, setMediaSearch] = useState('')
  const [roteiroAssign, setRoteiroAssign] = useState<(string | null)[]>(() =>
    Array(PHOTO_ROTEIRO.length).fill(null),
  )
  const [roteiroExpandedSlot, setRoteiroExpandedSlot] = useState<number | null>(null)
  const [roteiroConfirmOpen, setRoteiroConfirmOpen] = useState(false)
  const [editingImage, setEditingImage] = useState<string | null>(null)
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingVideo, setIsUploadingVideo] = useState(false)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null)

  const [newCaracteristica, setNewCaracteristica] = useState('')
  const [newOpcional, setNewOpcional] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewDoc, setPreviewDoc] = useState<any>(null)
  const [fipeHistory, setFipeHistory] = useState<any[]>([])
  const [isSyncingDrive, setIsSyncingDrive] = useState(false)
  const [isSyncingDriveVideos, setIsSyncingDriveVideos] = useState(false)
  // Conversão das fotos .HEIC da lista para JPG (18/12/2026). Guarda os endereços já
  // tentados para não repetir em laço se alguma falhar.
  const [convertendoHeic, setConvertendoHeic] = useState<{ feitas: number; total: number } | null>(
    null,
  )
  const heicTentados = useRef<Set<string>>(new Set())

  const [novaDespesa, setNovaDespesa] = useState({
    categoria: 'Mecânica',
    descricao: '',
    valor: '',
    data_despesa: new Date().toISOString().split('T')[0],
    responsabilidade: 'loja',
    tipo: '',
    origem: '',
  })

  const maskPhone = (v: string) => {
    if (!v) return ''
    const r = v.replace(/\D/g, '')
    if (r.length > 10) return r.replace(/^(\d\d)(\d{5})(\d{4}).*/, '($1) $2-$3')
    if (r.length > 5) return r.replace(/^(\d\d)(\d{4})(\d{0,4}).*/, '($1) $2-$3')
    if (r.length > 2) return r.replace(/^(\d\d)(\d{0,5})/, '($1) $2')
    return r.replace(/^(\d*)/, '($1')
  }

  const maskDate = (v: string) => {
    if (!v) return ''
    const r = v.replace(/\D/g, '')
    if (r.length > 4) return r.replace(/^(\d\d)(\d\d)(\d{0,4}).*/, '$1/$2/$3')
    if (r.length > 2) return r.replace(/^(\d\d)(\d{0,2}).*/, '$1/$2')
    return r
  }

  const calculateAge = (dateStr: string) => {
    if (!dateStr || dateStr.length < 10) return ''
    const [d, m, y] = dateStr.split('/')
    const birthDate = new Date(`${y}-${m}-${d}`)
    const today = new Date()
    let age = today.getFullYear() - birthDate.getFullYear()
    const mDiff = today.getMonth() - birthDate.getMonth()
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < birthDate.getDate())) age--
    return `${age} anos`
  }

  const [formData, setFormData] = useState<any>({
    // Achado 25/08/2026 (pedido da Adriana): 'Carro' era um valor padrão
    // que parecia preenchido mas não é nenhuma categoria real aceita pelo
    // Mercado Livre — se ninguém trocasse no dropdown antes de salvar,
    // ficava gravado assim e só quebrava dias depois, na sincronização.
    // Vazio força escolha explícita (ver validatePortalFields).
    categoria: '',
    placa: '',
    chassi: '',
    renavam: '',
    marca: '',
    modelo: '',
    ano_fabricacao: '',
    ano_modelo: '',
    cor: '',
    combustivel: '',
    valor_fipe: '',
    preco_venda: '',
    preco_minimo: '',
    preco_classificados: '',
    quilometragem: '',
    cambio: 'Manual',
    direcao: '',
    cilindrada: '',
    portas: '',
    lugares: '',
    ml_listing_type: 'silver',
    status: 'rascunho',
    tipo_entrada: 'consignacao',
    proprietario_nome: '',
    proprietario_telefone: '',
    proprietario_telefone_residencial: '',
    proprietario_telefone_trabalho: '',
    proprietario_email: '',
    proprietario_cpf: '',
    proprietario_estado_civil: '',
    diferenciais: [],
    caracteristicas: [],
    fotos: [],
    videos: [],
    info_personalizadas: {},
    publicado_olx: false,
    is_zero_km: false,
    fipe_ref: 'Atual',
    versao: '',
    descricao: '',
    em_preparacao: false,
    garantia: false,
    laudo_cautelar: false,
    tag_promocional: '',
    notas_internas: '',
    requires_review: false,
  })

  const handleDocumentoSearch = async (doc: string) => {
    const cleanDoc = doc.replace(/\D/g, '')
    if (cleanDoc.length === 11) {
      setLoading(true)
      try {
        const { data, error } = await supabase.functions.invoke('consultar-cpf', {
          body: { cpf: cleanDoc },
        })
        if (data?.success) {
          const res = data.data
          setFormData((p: any) => ({
            ...p,
            proprietario_nome: res.nome || p.proprietario_nome,
            proprietario_telefone: res.telefone || p.proprietario_telefone,
            proprietario_email: res.email || p.proprietario_email,
            proprietario_rg: res.rg || p.proprietario_rg,
            proprietario_data_nascimento: res.data_nascimento || p.proprietario_data_nascimento,
            proprietario_idade: res.idade || p.proprietario_idade,
            proprietario_sexo: res.sexo || p.proprietario_sexo,
            proprietario_mae: res.nome_mae || p.proprietario_mae,
            proprietario_estado_civil: res.estado_civil || p.proprietario_estado_civil,
          }))
          toast({ title: 'Dados do CPF importados!' })
        }
      } catch {
        /* intentionally ignored */
      } finally {
        setLoading(false)
      }
    }
  }

  const handleCepBlur = async (cep: string) => {
    if (!cep) return
    const cleanCep = cep.replace(/\D/g, '')
    if (cleanCep.length === 8) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`)
        const data = await res.json()
        if (!data.erro) {
          setFormData((p: any) => ({
            ...p,
            proprietario_logradouro: data.logradouro || p.proprietario_logradouro,
            proprietario_bairro: data.bairro || p.proprietario_bairro,
            proprietario_cidade: data.localidade || p.proprietario_cidade,
            proprietario_estado: data.uf || p.proprietario_estado,
          }))
        }
      } catch {
        /* intentionally ignored */
      }
    }
  }

  const handleAddDespesa = async () => {
    if (!formData.id) return toast({ title: 'Salve o veículo primeiro', variant: 'destructive' })
    if (!novaDespesa.valor) return toast({ title: 'Informe o valor', variant: 'destructive' })
    setLoading(true)
    try {
      const payload = { veiculo_id: formData.id, ...novaDespesa, valor: Number(novaDespesa.valor) }
      const { data, error } = await supabase.from('despesas').insert([payload]).select()
      if (error) throw error
      setDespesas((p) => [...p, data[0]])
      setNovaDespesa({
        categoria: 'Mecânica',
        descricao: '',
        valor: '',
        data_despesa: new Date().toISOString().split('T')[0],
        responsabilidade: 'loja',
        tipo: '',
        origem: '',
      })
      toast({ title: 'Despesa lançada' })
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  // Lugares (26/11/2026): versão com "7 Lug."/"7 lugares"/"7L" pré-preenche 7, só se o campo estiver
  // vazio — quem cadastra pode trocar. Guia a escolha da versão Webmotors de 5 ou 7 lugares.
  useEffect(() => {
    if (!formData.lugares && textoIndicaSeteLugares(formData.versao)) {
      setFormData((p: any) => (p.lugares ? p : { ...p, lugares: '7' }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.versao])

  useEffect(() => {
    if (isOpen) {
      if (vehicleId) {
        supabase
          .from('veiculos')
          .select('*, alterado_por_usuario:usuarios!alterado_por(nome)')
          .eq('id', vehicleId)
          .single()
          .then(({ data }) => {
            if (data)
              setFormData({
                ...data,
                tipo_entrada: data.is_consignado ? 'consignacao' : 'proprio',
                info_personalizadas: data.info_personalizadas || {},
              })
          })
        supabase
          .from('leads')
          .select('id', { count: 'exact' })
          .eq('veiculo_id', vehicleId)
          .then(({ count }) => setLeadsCount(count || 0))
        supabase
          .from('despesas')
          .select('*')
          .eq('veiculo_id', vehicleId)
          .then(({ data }) => setDespesas(data || []))
        supabase
          .from('documentos')
          .select('*')
          .eq('veiculo_id', vehicleId)
          .then(({ data }) => setDocumentos(data || []))
        supabase
          .from('contratos_consignacao')
          .select('*')
          .eq('veiculo_id', vehicleId)
          .maybeSingle()
          .then(({ data }) => {
            if (data) setContrato(data)
          })
      } else {
        setFormData({
          categoria: '',
          placa: '',
          chassi: '',
          renavam: '',
          marca: '',
          modelo: '',
          ano_fabricacao: '',
          ano_modelo: '',
          cor: '',
          combustivel: '',
          valor_fipe: '',
          preco_venda: '',
          preco_minimo: '',
          preco_classificados: '',
          quilometragem: '',
          cambio: 'Manual',
          direcao: '',
          cilindrada: '',
          portas: '',
          lugares: '',
          ml_listing_type: 'silver',
          status: 'rascunho',
          tipo_entrada: 'consignacao',
          proprietario_nome: '',
          proprietario_telefone: '',
          proprietario_telefone_residencial: '',
          proprietario_telefone_trabalho: '',
          proprietario_email: '',
          proprietario_cpf: '',
          proprietario_estado_civil: '',
          diferenciais: [],
          caracteristicas: [],
          fotos: [],
          videos: [],
          info_personalizadas: {},
          publicado_olx: false,
          is_zero_km: false,
          fipe_ref: 'Atual',
          versao: '',
          descricao: '',
          em_preparacao: false,
          notas_internas: '',
          requires_review: false,
        })
        setValidationErrors({})
      }
      loadMediaAssets()
    }
  }, [isOpen, vehicleId])

  const loadMediaAssets = () => {
    supabase
      .from('media_assets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setMediaAssets(data || []))
  }

  // Recalcula os slots do roteiro sempre que a lista de fotos muda (upload manual,
  // sync do Drive, etc.) — preserva referências manuais já feitas e reconhece
  // automaticamente pelo prefixo numérico do arquivo o que ainda estiver livre.
  useEffect(() => {
    const fotos: string[] = Array.isArray(formData.fotos) ? formData.fotos : []
    setRoteiroAssign((prev) => {
      const next: (string | null)[] = Array(PHOTO_ROTEIRO.length).fill(null)
      prev.forEach((url, i) => {
        if (url && fotos.includes(url)) next[i] = url
      })
      fotos.forEach((url) => {
        if (next.includes(url)) return
        const slot = extractRoteiroSlot(url)
        if (slot !== null && next[slot] === null) next[slot] = url
      })
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.fotos])

  // Fotos .HEIC (iPhone) na lista: Chrome/Edge/Android não mostram. Converte para JPG no
  // navegador e troca o endereço na mesma posição, no banco e na tela (ver lib/fotos-heic.ts).
  // Roda sozinho ao abrir o cadastro e depois do Sync Drive, só para veículo já salvo.
  useEffect(() => {
    const fotos: string[] = Array.isArray(formData.fotos) ? formData.fotos : []
    const pendentes = fotos.filter((u) => urlEhHeic(u) && !heicTentados.current.has(u))
    if (!isOpen || !formData.id || convertendoHeic || pendentes.length === 0) return
    pendentes.forEach((u) => heicTentados.current.add(u))
    const veiculoId = formData.id
    setConvertendoHeic({ feitas: 0, total: pendentes.length })
    ;(async () => {
      try {
        const {
          fotos: convertidasLista,
          convertidas,
          falhas,
        } = await converterFotosHeicDaLista(pendentes, (feitas, total) =>
          setConvertendoHeic({ feitas, total }),
        )
        // De/para: endereço HEIC antigo -> JPG novo (só os que converteram).
        const troca = new Map<string, string>()
        pendentes.forEach((u, i) => {
          if (convertidasLista[i] !== u) troca.set(u, convertidasLista[i])
        })
        if (troca.size > 0) {
          // Lê a lista atual do banco para não desfazer nada que mudou enquanto convertia.
          const { data: atual, error: erroLeitura } = await supabase
            .from('veiculos')
            .select('fotos')
            .eq('id', veiculoId)
            .single()
          if (erroLeitura) throw erroLeitura
          const listaBanco = Array.isArray(atual?.fotos) ? (atual.fotos as string[]) : []
          const novaLista = listaBanco.map((u) => troca.get(u) || u)
          const { error: erroGravar } = await supabase
            .from('veiculos')
            .update({ fotos: novaLista })
            .eq('id', veiculoId)
          if (erroGravar) throw erroGravar
          setFormData((p: any) =>
            p.id === veiculoId
              ? { ...p, fotos: (p.fotos || []).map((u: string) => troca.get(u) || u) }
              : p,
          )
        }
        toast({
          title:
            falhas > 0
              ? `${convertidas} fotos HEIC convertidas para JPG; ${falhas} não converteram`
              : `${convertidas} fotos HEIC convertidas para JPG`,
          description:
            falhas > 0
              ? 'As que falharam seguem em HEIC. Reabra o cadastro para tentar de novo.'
              : 'Agora aparecem em qualquer navegador, no site e nos portais.',
          variant: falhas > 0 ? 'destructive' : 'default',
        })
      } catch (err: any) {
        toast({
          title: 'Não foi possível converter as fotos HEIC',
          description: mensagemErroAmigavel(err),
          variant: 'destructive',
        })
      } finally {
        setConvertendoHeic(null)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, formData.id, formData.fotos, convertendoHeic])

  // "Sync Drive" (bloco de fotos): sincroniza SÓ fotos. Vídeo tem botão próprio no
  // bloco "Vídeos" (handleSyncDriveVideos) — pedido da Adriana, 03/10/2026.
  const handleSyncGoogleDrive = async () => {
    if (!formData.id) {
      toast({
        title: 'Por favor, salve o veículo primeiro antes de utilizar esta ferramenta.',
        variant: 'destructive',
      })
      return
    }
    if (!formData.placa) {
      toast({ title: 'Informe a placa do veículo primeiro', variant: 'destructive' })
      return
    }
    setIsSyncingDrive(true)
    const placa = formData.placa.toUpperCase().replace(/[^A-Z0-9]/g, '')

    try {
      const { data, error } = await supabase.functions.invoke('sync-google-drive', {
        body: { placa },
      })
      if (error) throw error
      if (data?.success === false) throw new Error(data?.error || 'Falha na sincronização')
      const syncedPhotos = data?.totalPhotosSynced || 0
      if (syncedPhotos > 0) {
        const { data: updated } = await supabase
          .from('veiculos')
          .select('fotos')
          .eq('id', formData.id)
          .single()
        if (updated?.fotos) {
          setFormData((p: any) => ({ ...p, fotos: updated.fotos }))
        }
      }
      toast({
        title:
          syncedPhotos > 0
            ? `Sincronização concluída: ${syncedPhotos} fotos`
            : 'Nenhuma foto nova encontrada',
      })
    } catch (err: any) {
      toast({
        title: 'Erro na sincronização de fotos',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setIsSyncingDrive(false)
    }
  }

  // "Sincronizar vídeo" (bloco "Vídeos"): busca na pasta "02-Videos de Veiculos" do
  // Drive a pasta que começa com a placa e importa os vídeos novos pro R2. Vídeo
  // grande pode levar alguns minutos (o download roda no Worker da Cloudflare).
  const handleSyncDriveVideos = async () => {
    if (!formData.id) {
      toast({
        title: 'Por favor, salve o veículo primeiro antes de utilizar esta ferramenta.',
        variant: 'destructive',
      })
      return
    }
    if (!formData.placa) {
      toast({ title: 'Informe a placa do veículo primeiro', variant: 'destructive' })
      return
    }
    setIsSyncingDriveVideos(true)
    const placa = formData.placa.toUpperCase().replace(/[^A-Z0-9]/g, '')

    try {
      const { data, error } = await supabase.functions.invoke('sync-drive-videos', {
        body: { placa },
      })
      if (error) throw error
      if (data?.success === false) throw new Error(data?.error || 'Falha na sincronização de vídeo')
      const syncedVideos = data?.totalVideosSynced || 0
      if (syncedVideos > 0) {
        const { data: updatedVideo } = await supabase
          .from('veiculos')
          .select('videos')
          .eq('id', formData.id)
          .single()
        if (updatedVideo?.videos) {
          setFormData((p: any) => ({ ...p, videos: updatedVideo.videos }))
        }
        toast({ title: `Sincronização concluída: ${syncedVideos} vídeo(s) novo(s)` })
      } else {
        toast({
          title: 'Nenhum vídeo novo encontrado',
          description: 'Os vídeos que já estão no cadastro não são importados de novo.',
        })
      }
    } catch (err: any) {
      // O Worker responde 404 com { error } quando não há pasta; o corpo vem em
      // err.context. "Pasta não encontrada" é o caso comum (nem todo veículo tem
      // vídeo) e não é falha do sistema.
      let msg = err?.message || ''
      if (err?.context && typeof err.context.json === 'function') {
        try {
          const body = await err.context.json()
          msg = body?.error || msg
        } catch {
          // corpo do erro não veio em JSON -- mantém a mensagem já capturada acima
        }
      }
      if (/não encontrada/i.test(msg)) {
        toast({
          title: 'Nenhuma pasta de vídeo encontrada',
          description: `Não há pasta começando com ${placa} em "02-Videos de Veiculos" no Drive. Confira se o nome da pasta começa com a placa.`,
        })
      } else {
        toast({
          title: 'Erro na sincronização de vídeo',
          description: msg || 'Erro desconhecido. Tente de novo; se repetir, avise o suporte.',
          variant: 'destructive',
        })
      }
    } finally {
      setIsSyncingDriveVideos(false)
    }
  }

  // Gráfico do histórico FIPE: junta o histórico guardado pela consulta de placa (congelado no
  // dia da consulta) com os meses que a automação diária grava em fipe_valores_veiculo —
  // assim ele acompanha o Valor FIPE do campo ao lado. Veículo 0 km ignora o histórico
  // guardado: aquele é preço de usado e o 0 km tem linha própria na FIPE.
  useEffect(() => {
    let ativo = true
    const historico = formData.info_personalizadas?.historico_fipe
    const guardado = !formData.is_zero_km && Array.isArray(historico) ? historico : []
    setFipeHistory(montarHistoricoFipe(guardado, []))
    if (formData.id) {
      getFipeHistoricoVeiculo(formData.id).then(({ data }) => {
        if (ativo && data) setFipeHistory(montarHistoricoFipe(guardado, data))
      })
    }
    return () => {
      ativo = false
    }
  }, [formData.info_personalizadas, formData.id, formData.is_zero_km])

  // Busca FIPE manual (10/12/2026): corrige marca, modelo, versão, código e valor FIPE sem depender
  // da placa. Não apaga o que a placa trouxe e a FIPE não tem (cor, chassi, ano de fabricação).
  const [buscaFipeAberta, setBuscaFipeAberta] = useState(false)
  const aplicarEscolhaFipe = (e: EscolhaFipe) => {
    setFormData((p: any) => {
      const codigoMudou = codigoFipeDiverge(p.info_personalizadas?.codigo_fipe, e.codigoFipe)
      const info = { ...(p.info_personalizadas || {}), codigo_fipe: e.codigoFipe }
      // O histórico e o link guardados pela placa pertencem ao código antigo: saem se o código mudou.
      if (codigoMudou) {
        delete info.historico_fipe
        delete info.url_fipe
      }
      return {
        ...p,
        marca: e.marca,
        modelo: e.modelo,
        versao: e.versao,
        ano_modelo: e.anoModelo ?? p.ano_modelo,
        valor_fipe: e.valorFipe || p.valor_fipe,
        fipe_ref: e.valorFipe ? normalizarMesFipe(e.mesReferencia) : p.fipe_ref,
        info_personalizadas: info,
      }
    })
    toast({
      title: 'Dados da FIPE aplicados',
      description: 'Confira marca, modelo e versão e clique em Salvar para gravar o cadastro.',
    })
  }

  const consultarAPIPlaca = async () => {
    if (!formData.placa) return
    setLoadingPlaca(true)
    try {
      const { data, error } = await supabase.functions.invoke('consultar-placa', {
        body: { placa: formData.placa },
      })
      if (error || !data.success) throw new Error()
      // Achado real 27/08/2026: a consulta traz Cor pra alguns veículos e
      // não pra outros (não é bug, é a própria API) — regra: popula se
      // vier, senão mantém o que já estava digitado (não apaga com vazio)
      // e avisa que precisa preencher à mão.
      // Cor sempre no padrão (Preto/Branco, nunca Preta/Branca): a API devolve
      // "BRANCA", "PRATA"... — normaliza na entrada; cor que não reconhecemos
      // não entra, a pessoa escolhe na lista.
      const corPadraoApi = normalizarCor(data.data.cor)
      const corVeioDaApi = !!corPadraoApi
      // Datas do próprio cache (quando a placa entrou/mudou no veiculos_cache)
      // não são dados do veículo — não podem ir para o formulário (02/12/2026).
      const { created_at: _criadoCache, updated_at: _atualizadoCache, ...dadosPlaca } = data.data
      setFormData((p: any) => ({
        ...p,
        ...dadosPlaca,
        cor: corPadraoApi || normalizarCor(p.cor) || '',
        ano_fabricacao: data.data.ano_fab || p.ano_fabricacao,
        valor_fipe: data.data.preco_fipe || p.valor_fipe,
        // O mês acompanha o valor: se a consulta trouxe valor novo, o mês é o
        // dela (ou vazio se ela não informou) — nunca o mês do valor antigo.
        fipe_ref: data.data.preco_fipe ? normalizarMesFipe(data.data.mes_referencia) : p.fipe_ref,
        info_personalizadas: {
          ...(p.info_personalizadas || {}),
          codigo_fipe: data.data.codigo_fipe,
          url_fipe: data.data.url_fipe,
          historico_fipe: data.data.historico_fipe,
        },
      }))
      toast({
        title: 'Dados importados!',
        description: corVeioDaApi
          ? undefined
          : 'Essa consulta não trouxe a Cor — preencha manualmente antes de salvar.',
      })
    } catch (err: any) {
      toast({ title: 'Erro na consulta', variant: 'destructive' })
    } finally {
      setLoadingPlaca(false)
    }
  }

  const validateNumericField = (
    field: string,
    value: string,
    opts: { min?: number; max?: number; integer?: boolean },
  ) => {
    if (value === '' || value === undefined || value === null) {
      setValidationErrors((p) => {
        const n = { ...p }
        delete n[field]
        return n
      })
      return
    }
    const num = Number(value)
    if (isNaN(num)) {
      setValidationErrors((p) => ({ ...p, [field]: 'Valor inválido' }))
      return
    }
    if (opts.integer && !Number.isInteger(num)) {
      setValidationErrors((p) => ({ ...p, [field]: 'Apenas números inteiros' }))
      return
    }
    if (opts.min !== undefined && num < opts.min) {
      setValidationErrors((p) => ({ ...p, [field]: `Valor mínimo: ${opts.min}` }))
      return
    }
    if (opts.max !== undefined && num > opts.max) {
      setValidationErrors((p) => ({ ...p, [field]: `Valor máximo: ${opts.max}` }))
      return
    }
    setValidationErrors((p) => {
      const n = { ...p }
      delete n[field]
      return n
    })
  }

  // Faixa de 65%-135% da FIPE, confirmada pelo suporte Webmotors ("aceitamos
  // percentual mínimo (35%) e máximo (35%) baseado na FIPE") — corrigida em
  // 12/08/2026 pra validar o "Por" (preco_venda), não o "De". O "De"
  // (preco_revenda) deixou de ser digitado: é sempre igual ao Valor FIPE
  // (campo travado, ver JSX). Decisão da Adriana em 12/08/2026: aceitar que o
  // "Por" fique até 135% da FIPE mesmo sabendo que isso deixa o "De" (=FIPE)
  // menor que o "Por" — o que um teste ao vivo já mostrou que bloqueia com
  // CodigoRetorno 22|78 na Honda WR-V (ver docs/webmotors-integracao.md). Não
  // reduzir essa faixa sem confirmar com ela de novo.
  const validatePrecoVendaFipe = (value: string, fipeOverride?: number) => {
    const fipe = fipeOverride ?? (Number(formData.valor_fipe) || 0)
    if (value === '' || value === undefined || value === null || fipe <= 0) {
      setValidationErrors((p) => {
        const n = { ...p }
        delete n.preco_venda_fipe
        return n
      })
      return
    }
    const num = Number(value)
    if (isNaN(num)) return
    const min = fipe * 0.65
    const max = fipe * 1.35
    if (num < min || num > max) {
      setValidationErrors((p) => ({
        ...p,
        preco_venda_fipe: `Fora da faixa aceita pela Webmotors (65%-135% da FIPE): R$ ${min.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} a R$ ${max.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`,
      }))
      return
    }
    setValidationErrors((p) => {
      const n = { ...p }
      delete n.preco_venda_fipe
      return n
    })
  }

  // Aba onde cada campo obrigatório vive — usado pra trocar de aba automaticamente
  // e mostrar o erro onde o operador precisa corrigir, em vez de só um toast.
  const PORTAL_FIELD_TABS: Record<string, string> = {
    marca: 'geral',
    modelo: 'geral',
    categoria: 'geral',
    ano_fabricacao: 'geral',
    cor: 'geral',
    combustivel: 'geral',
    quilometragem: 'geral',
    preco_venda: 'geral',
    fotos: 'midia',
  }

  const validatePortalFields = (): { ok: boolean; firstErrorTab: string | null } => {
    const missing: { field: string; label: string }[] = []
    if (!formData.marca) missing.push({ field: 'marca', label: 'Marca' })
    if (!formData.modelo) missing.push({ field: 'modelo', label: 'Modelo' })
    // Achado 25/08/2026: categoria não era exigida aqui — o valor padrão
    // inválido 'Carro' passava direto e só quebrava na sincronização.
    if (!formData.categoria) missing.push({ field: 'categoria', label: 'Categoria' })
    if (!formData.ano_fabricacao) missing.push({ field: 'ano_fabricacao', label: 'Ano' })
    // Cor tem que estar na lista padrão (masculino: Preto, Branco...).
    if (!normalizarCor(formData.cor))
      missing.push({ field: 'cor', label: 'Cor (escolha na lista)' })
    if (!formData.combustivel) missing.push({ field: 'combustivel', label: 'Combustível' })
    if (!formData.is_zero_km && !formData.quilometragem)
      missing.push({ field: 'quilometragem', label: 'KM' })
    if (!formData.preco_venda) missing.push({ field: 'preco_venda', label: 'Preço' })
    if (!formData.fotos || formData.fotos.length === 0)
      missing.push({ field: 'fotos', label: 'Fotos (mínimo 1)' })
    if (missing.length > 0) {
      toast({
        title: '⚠️ Campos obrigatórios ausentes',
        description: `Corrija antes de salvar, na aba indicada: ${missing.map((m) => `${m.label} (${m.field === 'fotos' ? 'Fotos & Mídia' : 'Geral & Valores'})`).join(', ')}`,
        variant: 'destructive',
      })
      return { ok: false, firstErrorTab: PORTAL_FIELD_TABS[missing[0].field] || 'geral' }
    }
    return { ok: true, firstErrorTab: null }
  }

  const save = async (
    status = 'disponivel',
    shouldClose = true,
    overrides: Record<string, any> = {},
  ): Promise<string | null> => {
    if (Object.keys(validationErrors).length > 0) {
      toast({ title: 'Corrija os erros de validação antes de salvar', variant: 'destructive' })
      return null
    }
    setLoading(true)
    if (formData.ml_listing_type === 'gold_premium') {
      const { canPromote } = await checkDiamondQuota(formData.id)
      if (!canPromote) {
        toast({
          title: 'Limite de 15 veículos Diamante atingido',
          description: 'Altere outro veículo para Prata antes de promover este.',
          variant: 'destructive',
        })
        setLoading(false)
        return null
      }
    }
    try {
      // `overrides` é aplicado explicitamente aqui, não via setFormData antes de
      // chamar save() — setFormData é assíncrono (batching do React) e o payload
      // acabava sendo montado com o formData antigo (bug do antigo botão "Aprovar
      // e Publicar", que fazia setFormData({requires_review:false}) e chamava
      // save() na sequência, sem garantia de que o novo valor já estivesse lá).
      const merged = { ...formData, ...overrides }
      const sanitizeNumber = (val: any) => {
        if (!val) return null
        const num = Number(val.toString().replace(/\./g, '').replace(',', '.'))
        return isNaN(num) ? null : num
      }
      const numericFields = [
        'ano_fabricacao',
        'ano_modelo',
        'quilometragem',
        'portas',
        'lugares',
        'valor_fipe',
        'preco_venda',
        'preco_minimo',
        'preco_classificados',
        'cliques_whatsapp',
        'visualizacoes_site',
      ]
      const sanitizedNumeric: Record<string, number | null> = {}
      for (const field of numericFields) {
        sanitizedNumeric[field] = sanitizeNumber(merged[field])
      }
      // "De" (preco_revenda) não é mais digitado — é sempre igual ao Valor FIPE
      // (12/08/2026, pedido da Adriana). Único ponto que grava esse campo.
      sanitizedNumeric.preco_revenda = sanitizedNumeric.valor_fipe
      // 0 km grava Km = 0 de verdade: o sanitizeNumber acima trata 0 como vazio
      // (null) e o veículo voltaria sem quilometragem.
      if (merged.is_zero_km) sanitizedNumeric.quilometragem = 0
      // Cilindrada não passa pelo sanitizeNumber acima (26/08/2026): esse
      // helper trata "." como separador de milhar (formato de preço em
      // real), o que trocaria "1.6" por "16". Campo numérico nativo sempre
      // manda o valor com ponto decimal, então converte direto.
      const cilindradaNum = Number(merged.cilindrada)
      sanitizedNumeric.cilindrada =
        merged.cilindrada === '' ||
        merged.cilindrada === null ||
        merged.cilindrada === undefined ||
        isNaN(cilindradaNum)
          ? null
          : cilindradaNum
      const payload = {
        ...merged,
        ...sanitizedNumeric,
        proprietario_telefone: sanitizePhone(merged.proprietario_telefone),
        proprietario_telefone_residencial: sanitizePhone(merged.proprietario_telefone_residencial),
        proprietario_telefone_trabalho: sanitizePhone(merged.proprietario_telefone_trabalho),
        final_placa: extractFinalPlaca(merged.placa),
        is_consignado: merged.tipo_entrada === 'consignacao',
        status,
        updated_at: new Date().toISOString(),
      }
      delete payload.tipo_entrada
      delete payload.ano_fab
      delete payload.preco_fipe
      delete payload.historico_fipe
      // 22/09/2026: alterado_por_usuario vem do join de exibição (linha do
      // useEffect que carrega o veículo) e não é coluna de "veiculos" -- ao
      // mandar de volta no update, o PostgREST rejeitava com 400 (achado real:
      // toda edição de veículo existente vinha falhando desde 19/09/2026,
      // quando esse join foi adicionado).
      delete payload.alterado_por_usuario
      // 02/12/2026: a data de criação é do banco (default now() no INSERT) e
      // nunca muda depois. Antes ela ia no payload e podia vir copiada do
      // cache da consulta de placa (created_at do veiculos_cache) — achado
      // real: rascunho criado em 02/12 gravado como 25/11.
      delete payload.created_at
      if (!payload.id) delete payload.id
      const { data, error } = payload.id
        ? await supabase.from('veiculos').update(payload).eq('id', payload.id).select()
        : await supabase.from('veiculos').insert([payload]).select()
      if (error) throw error
      const savedId = data && data[0] ? data[0].id : null
      if (savedId) {
        setFormData((p: any) => ({ ...p, ...overrides, id: savedId }))
        await saveListingPreference(
          savedId,
          'mercadolivre',
          mlListingTypeToPreference(merged.ml_listing_type || 'silver'),
        )
        // Achado real 02/09/2026: veiculos_cache só era gravado na consulta
        // da placa (consultar-placa/index.ts) e nunca mais atualizado -- se
        // alguém corrigisse Marca/Modelo/Versão/etc à mão depois, uma
        // pesquisa futura da mesma placa voltava a mostrar o texto original
        // da API, não a correção. Mantém o cache alinhado com o que foi
        // salvo de verdade no veículo. Best-effort: não bloqueia nem falha
        // o salvamento do veículo se o cache não gravar.
        if (merged.placa) {
          const cleanPlaca = String(merged.placa)
            .replace(/[^A-Z0-9]/gi, '')
            .toUpperCase()
          if (cleanPlaca) {
            await supabase
              .from('veiculos_cache')
              .upsert(
                {
                  placa: cleanPlaca,
                  marca: merged.marca || null,
                  modelo: merged.modelo || null,
                  versao: merged.versao || null,
                  ano_fab: merged.ano_fabricacao || null,
                  ano_modelo: merged.ano_modelo || null,
                  combustivel: merged.combustivel || null,
                  cor: merged.cor || null,
                  chassi: merged.chassi || null,
                  renavam: merged.renavam || null,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'placa' },
              )
              .then(({ error: cacheError }) => {
                if (cacheError) console.debug('veiculos_cache upsert falhou:', cacheError.message)
              })
          }
        }
      }
      toast({ title: 'Veículo salvo com sucesso!' })
      onSuccess()
      if (shouldClose) onClose()
      return savedId
    } catch (err: any) {
      // 22/09/2026, regra da Adriana: nenhuma mensagem de erro pode chegar em
      // inglês pro usuário -- o driver do Supabase/PostgREST devolve erro cru
      // (ex.: "Could not find the 'x' column..."). Traduz os casos conhecidos
      // e cai num texto genérico em vez de vazar a mensagem original.
      toast({
        title: 'Erro ao salvar',
        description: mensagemErroAmigavel(err),
        variant: 'destructive',
      })
      return null
    } finally {
      setLoading(false)
    }
  }

  // Botão único "Validar e Salvar": substitui "Aprovar e Publicar" + "Salvar
  // Veículo" (12/08/2026). Valida os campos obrigatórios, salva e roda o
  // mapeamento de catálogo Webmotors (wm-mapear-veiculo) na hora, mostrando os
  // candidatos aqui mesmo quando a confiança automática não é suficiente — não
  // manda pra uma tela separada depois. Não publica em plataforma nenhuma: só
  // libera o veículo pra fila de sincronização (isso é feito pelo toggle da
  // tela Portais ou pelo "Sincronizar Agora").
  const handleValidarESalvar = async () => {
    const { ok, firstErrorTab } = validatePortalFields()
    if (!ok) {
      if (firstErrorTab) setActiveTab(firstErrorTab)
      return
    }

    // Pré-checagem ANTES de gravar nada: cor, câmbio e combustível precisam
    // existir nos catálogos da Webmotors e da NaPista, senão a publicação
    // travaria depois com "sem mapeamento de catálogo" (01/10/2026).
    const corPadrao = normalizarCor(formData.cor)
    const problemasCatalogo = await checarAtributosPortais({
      cor: corPadrao,
      cambio: formData.cambio,
      combustivel: formData.combustivel,
    })
    if (problemasCatalogo.length > 0) {
      toast({
        title: 'Ajuste antes de salvar',
        description: problemasCatalogo.join(' · '),
        variant: 'destructive',
      })
      setActiveTab('geral')
      return
    }

    let valorFipeAtual = Number(formData.valor_fipe) || 0
    const overrides: Record<string, any> = { requires_review: false, cor: corPadrao }

    // Busca a FIPE automaticamente pela placa se faltar — sem FIPE não dá pra
    // validar a faixa de 65%-135% do "Por", nem preencher o "De" (que agora é
    // sempre igual ao Valor FIPE, 12/08/2026).
    if (!valorFipeAtual && formData.placa) {
      setLoadingWmMapeamento(true)
      try {
        const { data: placaData, error: placaError } = await supabase.functions.invoke(
          'consultar-placa',
          { body: { placa: formData.placa } },
        )
        if (!placaError && placaData?.success && placaData.data?.preco_fipe) {
          valorFipeAtual = Number(placaData.data.preco_fipe) || 0
          overrides.valor_fipe = placaData.data.preco_fipe
          overrides.fipe_ref = normalizarMesFipe(placaData.data.mes_referencia)
          overrides.info_personalizadas = {
            ...(formData.info_personalizadas || {}),
            codigo_fipe: placaData.data.codigo_fipe,
            url_fipe: placaData.data.url_fipe,
            historico_fipe: placaData.data.historico_fipe,
          }
        }
      } finally {
        setLoadingWmMapeamento(false)
      }
    }

    // Faixa aceita pela Webmotors: "Por" entre 65% e 135% da FIPE (12/08/2026,
    // corrigido — antes essa faixa validava o "De" por engano). Decisão da
    // Adriana: manter os 135% cheios mesmo sabendo que, acima de 100% da FIPE,
    // o "De" (=FIPE) fica menor que o "Por" — o que um teste ao vivo na Honda
    // WR-V mostrou que a Webmotors bloqueia com CodigoRetorno 22|78. Risco
    // aceito conscientemente; não é bug se isso acontecer.
    const vendaAtual = Number(formData.preco_venda) || 0
    if (vendaAtual > 0 && valorFipeAtual > 0) {
      const min = valorFipeAtual * 0.65
      const max = valorFipeAtual * 1.35
      if (vendaAtual < min || vendaAtual > max) {
        toast({
          title: 'Preço de Venda fora da faixa FIPE',
          description: `Precisa ficar entre R$ ${min.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} e R$ ${max.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} (65%-135% da FIPE) para publicar na Webmotors.`,
          variant: 'destructive',
        })
        setActiveTab('geral')
        return
      }
    }

    // Veículo novo (ou ainda rascunho): grava como RASCUNHO, confirma o
    // mapeamento nas plataformas e só então libera ("disponivel"). Assim nunca
    // existe veículo no ar sem mapeamento. Veículo já existente não muda de
    // status aqui.
    const liberarDepois =
      !formData.id || formData.status === 'rascunho' || rascunhoDestaSessao.current
    const savedId = await save(liberarDepois ? 'rascunho' : 'disponivel', false, overrides)
    if (!savedId) return
    if (liberarDepois) rascunhoDestaSessao.current = true

    if (!valorFipeAtual) {
      toast({
        title: 'Sem Valor FIPE',
        description:
          'Preencha a placa (Consultar Placa Inteligente) ou o Valor FIPE manualmente antes de anunciar na Webmotors.',
      })
    }

    // Mapeamento de catálogo (Webmotors e NaPista): roda o automático e depois
    // abre a etapa "Confirmar veículo na plataforma" pra cada uma que ainda
    // não foi confirmada por uma pessoa (confirmado_manualmente) — mapeamento
    // errado e silencioso publica o veículo trocado (01/10/2026).
    setLoadingWmMapeamento(true)
    try {
      await Promise.all([
        supabase.functions.invoke('wm-mapear-veiculo', { body: { veiculo_id: savedId } }),
        supabase.functions.invoke('napista-mapear-veiculo', { body: { veiculo_id: savedId } }),
      ])
    } catch (err: any) {
      toast({
        title: 'Veículo salvo, mas não foi possível checar o mapeamento agora',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setLoadingWmMapeamento(false)
    }

    const [{ data: wmMap }, { data: napistaMap }] = await Promise.all([
      supabase
        .from('wm_mapeamento_veiculos')
        .select('confirmado_manualmente')
        .eq('veiculo_id', savedId)
        .maybeSingle(),
      supabase
        .from('napista_mapeamento_veiculos')
        .select('confirmado_manualmente')
        .eq('veiculo_id', savedId)
        .maybeSingle(),
    ])
    const pendentes: PlataformaMapeavel[] = []
    if (!wmMap?.confirmado_manualmente) pendentes.push('webmotors')
    if (!napistaMap?.confirmado_manualmente) pendentes.push('napista')

    if (pendentes.length === 0) {
      await finalizarCadastro(savedId, liberarDepois)
      return
    }
    setFilaMapeamento({ veiculoId: savedId, plataformas: pendentes, liberar: liberarDepois })
  }

  // Última etapa do "Validar e Salvar": se o veículo estava como rascunho,
  // libera agora (mapeamento já confirmado) e fecha o formulário.
  const finalizarCadastro = async (id: string, liberar: boolean) => {
    if (liberar) {
      const { error } = await supabase
        .from('veiculos')
        .update({ status: 'disponivel' })
        .eq('id', id)
      if (error) {
        toast({
          title: 'Mapeamento confirmado, mas não consegui liberar o veículo',
          description: mensagemErroAmigavel(error),
          variant: 'destructive',
        })
        return
      }
      rascunhoDestaSessao.current = false
      setFormData((p: any) => ({ ...p, status: 'disponivel' }))
      onSuccess()
    }
    toast({ title: 'Veículo validado e liberado para sincronização com as plataformas!' })
    onClose()
  }

  // Avança a fila de confirmação (Webmotors -> NaPista). "Está certo", "Pular"
  // (só em veículo já existente) e "Seguir sem a plataforma" avançam do mesmo
  // jeito; quando acaba, finaliza o cadastro.
  const avancarFilaMapeamento = () => {
    if (!filaMapeamento) return
    const restantes = filaMapeamento.plataformas.slice(1)
    if (restantes.length > 0) {
      setFilaMapeamento({ ...filaMapeamento, plataformas: restantes })
      return
    }
    const { veiculoId, liberar } = filaMapeamento
    setFilaMapeamento(null)
    finalizarCadastro(veiculoId, liberar)
  }

  // "Voltar e corrigir o cadastro" (confirmação obrigatória): fecha a fila, o
  // formulário continua aberto e o veículo fica como rascunho.
  const voltarECorrigirCadastro = () => {
    setFilaMapeamento(null)
    toast({
      title: 'Veículo salvo como rascunho',
      description:
        'Corrija o cadastro e clique em "Validar e Salvar" de novo para concluir o mapeamento.',
    })
  }

  const toggleArray = (field: string, val: string) =>
    setFormData((p: any) => ({
      ...p,
      [field]: (p[field] || []).includes(val)
        ? p[field].filter((x: string) => x !== val)
        : [...(p[field] || []), val],
    }))

  const handleMediaSelect = async (url: string) => {
    const isIncluded = (formData.fotos || []).includes(url)
    const newFotos = isIncluded
      ? (formData.fotos || []).filter((f: string) => f !== url)
      : [...(formData.fotos || []), url]

    setFormData((p: any) => ({ ...p, fotos: newFotos }))
    if (formData.id) {
      await supabase.from('veiculos').update({ fotos: newFotos }).eq('id', formData.id)
    }
  }

  const setAsCover = async (url: string) => {
    const newFotos = [url, ...(formData.fotos || []).filter((f: string) => f !== url)]
    setFormData((p: any) => ({ ...p, fotos: newFotos }))
    if (formData.id) {
      await supabase.from('veiculos').update({ fotos: newFotos }).eq('id', formData.id)
    }
  }

  const handlePhotoUpload = async (e: any) => {
    const files = Array.from(e.target.files || []) as File[]
    if (!files.length) return
    setIsUploadingPhotos(true)

    try {
      // HEIC (iPhone) vira JPG antes de reduzir: o Chrome não abre HEIC (18/12/2026).
      const resizedBlobs = await resizeImages(await converterHeicsParaJpeg(files))
      const { data: userData } = await supabase.auth.getUser()
      const userId = userData?.user?.id

      const folderName = `${sanitizeFolderName(formData.modelo)}_${sanitizeFolderName(formData.placa)}`

      const newPhotos: string[] = []

      for (let i = 0; i < resizedBlobs.length; i++) {
        const blob = resizedBlobs[i]
        const file = files[i]
        const ext = blob.type.includes('png') ? 'png' : 'jpg'
        const fileName = `${folderName}/${Date.now()}_${i}.${ext}`
        const fileType = blob.type || 'image/jpeg'

        const { publicUrl } = await uploadToR2(blob, fileName, fileType, 'media')
        newPhotos.push(publicUrl)

        await supabase.from('media_assets').insert([
          {
            file_name: file.name,
            file_path: publicUrl,
            file_size: blob.size,
            mime_type: fileType,
            folder: folderName,
            uploaded_by: userId,
          },
        ])
      }

      const updatedFotos = [...(formData.fotos || []), ...newPhotos]
      setFormData((p: any) => ({
        ...p,
        fotos: updatedFotos,
      }))

      if (formData.id) {
        await supabase.from('veiculos').update({ fotos: updatedFotos }).eq('id', formData.id)
      }

      toast({ title: 'Fotos enviadas com sucesso' })
      loadMediaAssets()
    } catch (err: any) {
      toast({ title: 'Erro ao enviar fotos', description: err.message, variant: 'destructive' })
    } finally {
      setIsUploadingPhotos(false)
      if (photoInputRef.current) photoInputRef.current.value = ''
    }
  }

  // Separado de handlePhotoUpload de propósito: vídeo nunca passa por resizeImages
  // (que é só pra imagem) nem recebe extensão .jpg/.png forçada — isso já causou
  // vídeo sendo salvo com nome de foto e content-type divergente. Vai direto pra
  // formData.videos, nunca pra formData.fotos.
  const handleVideoUpload = async (e: any) => {
    const files = Array.from(e.target.files || []) as File[]
    if (!files.length) return
    setIsUploadingVideo(true)

    try {
      const { data: userData } = await supabase.auth.getUser()
      const userId = userData?.user?.id

      const folderName = `${sanitizeFolderName(formData.modelo)}_${sanitizeFolderName(formData.placa)}`

      const newVideos: string[] = []

      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        if (!file.type.startsWith('video/')) {
          toast({
            title: `"${file.name}" não é um vídeo`,
            description: 'Use o botão "Fotos" para imagens.',
            variant: 'destructive',
          })
          continue
        }
        const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4'
        const fileName = `${folderName}/${Date.now()}_${i}.${ext}`
        const fileType = file.type || 'video/mp4'

        const { publicUrl } = await uploadToR2(file, fileName, fileType, 'media')
        newVideos.push(publicUrl)

        await supabase.from('media_assets').insert([
          {
            file_name: file.name,
            file_path: publicUrl,
            file_size: file.size,
            mime_type: fileType,
            folder: folderName,
            uploaded_by: userId,
          },
        ])
      }

      if (newVideos.length > 0) {
        const updatedVideos = [...(formData.videos || []), ...newVideos]
        setFormData((p: any) => ({
          ...p,
          videos: updatedVideos,
        }))

        if (formData.id) {
          await supabase.from('veiculos').update({ videos: updatedVideos }).eq('id', formData.id)
        }

        toast({ title: 'Vídeo(s) enviado(s) com sucesso' })
        loadMediaAssets()
      }
    } catch (err: any) {
      toast({ title: 'Erro ao enviar vídeo', description: err.message, variant: 'destructive' })
    } finally {
      setIsUploadingVideo(false)
      if (videoInputRef.current) videoInputRef.current.value = ''
    }
  }

  const handleDocumentFile = async (e: any) => {
    const file = e.target.files?.[0]
    if (!file || !formData.id) return
    setLoading(true)
    try {
      const filePath = `${formData.id}/${Date.now()}_${file.name}`
      await supabase.storage.from('documentos-veiculos').upload(filePath, file)
      const {
        data: { publicUrl },
      } = supabase.storage.from('documentos-veiculos').getPublicUrl(filePath)
      const { data } = await supabase
        .from('documentos')
        .insert([
          {
            veiculo_id: formData.id,
            nome_documento: file.name,
            tipo: file.type,
            tamanho: file.size,
            url_documento: publicUrl,
          },
        ])
        .select()
      if (data) setDocumentos((p) => [...p, data[0]])
      toast({ title: 'Documento anexado' })
    } catch {
      /* intentionally ignored */
    } finally {
      setLoading(false)
    }
  }

  const [adKitContent, setAdKitContent] = useState<string | null>(null)
  const [loadingAdKit, setLoadingAdKit] = useState(false)
  const [loadingDescricao, setLoadingDescricao] = useState(false)
  const [aiTone, setAiTone] = useState('Persuasivo')
  const [fraseFinal, setFraseFinal] = useState(FRASE_FINAL_PADRAO)
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})

  // Frase que fecha o anúncio de todas as plataformas (editável em Regras de IA).
  useEffect(() => {
    fetchFraseFinal()
      .then(setFraseFinal)
      .catch(() => {})
  }, [])

  const sanitizeAiText = (raw: string): string => {
    if (!raw) return ''
    return raw
      .replace(/<[^>]*>/g, '')
      .replace(/[*#`>_~]/g, '')
      .split('\n')
      .map((line) => line.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  const handleGerarDescricao = async () => {
    setLoadingDescricao(true)
    try {
      const primeiraFoto = (formData.fotos || [])[0] || ''
      const diferenciaisText = Array.isArray(formData.diferenciais)
        ? formData.diferenciais.join(', ')
        : ''
      // "Notas / Destaques (para IA)" (veiculos.notas_internas) antes nunca
      // chegava na IA: o tema só levava os campos estruturados. Achado
      // 30/09/2026 -- 24 dos 25 veículos ativos têm nota preenchida.
      const destaques = notasParaIA(formData.notas_internas)
      const tema = `${formData.marca} ${formData.modelo} ${formData.versao || ''} - Ano Fab: ${formData.ano_fabricacao || 'N/A'}, Ano Mod: ${formData.ano_modelo || 'N/A'}. Cor: ${formData.cor}. Quilometragem: ${formData.quilometragem} km. Combustível: ${formData.combustivel}. Câmbio: ${formData.cambio}. Portas: ${formData.portas || 'N/A'}. Preço: R$ ${formData.preco_venda || 'N/A'}. Diferenciais e opcionais: ${diferenciaisText || 'Nenhum'}. ${destaques ? `DESTAQUES DO VENDEDOR (prioridade máxima, use no texto; nunca cite preço, telefone nem nomes de pessoas): ${destaques}.` : ''} ${primeiraFoto ? `Foto de referência: ${primeiraFoto}` : ''}`
      const chamar = (flag: 'is_vehicle_description' | 'is_webmotors_description') =>
        supabase.functions.invoke('gerar-conteudo', {
          body: {
            tema,
            palavraChave: `${formData.marca} ${formData.modelo} seminovo uberaba`,
            tom: aiTone,
            [flag]: true,
          },
        })
      // Um clique gera os dois textos, em paralelo; se um falhar, o outro
      // ainda aparece.
      const [rGeral, rWm] = await Promise.allSettled([
        chamar('is_vehicle_description'),
        chamar('is_webmotors_description'),
      ])
      const extrairTexto = (r: PromiseSettledResult<any>): string | null => {
        if (r.status !== 'fulfilled' || r.value.error) return null
        const html = r.value.data?.success ? r.value.data?.data?.texto_html : null
        if (!html) return null
        const tempDiv = document.createElement('div')
        tempDiv.innerHTML = html
        return sanitizeAiText(tempDiv.textContent || tempDiv.innerText || '')
      }
      const textoGeral = extrairTexto(rGeral)
      const textoWm = extrairTexto(rWm)
      if (!textoGeral && !textoWm) throw new Error('nenhum texto gerado')
      setFormData((p: any) => ({
        ...p,
        ...(textoGeral ? { descricao: textoGeral } : {}),
        ...(textoWm
          ? {
              descricao_webmotors: textoWm.substring(
                0,
                LIMITE_DESCRICAO_WEBMOTORS - fraseFinal.length - 1,
              ),
            }
          : {}),
        requires_review: true,
      }))
      if (textoGeral && textoWm) {
        toast({ title: 'Descrições geradas com IA! Marque para revisão.' })
      } else {
        toast({
          title: `Só a descrição ${textoGeral ? 'geral' : 'da Webmotors'} foi gerada`,
          description: `A descrição ${textoGeral ? 'da Webmotors' : 'geral'} falhou — clique em "Gerar com IA" de novo.`,
          variant: 'destructive',
        })
      }
    } catch {
      toast({ title: 'Erro ao gerar descrição', variant: 'destructive' })
    } finally {
      setLoadingDescricao(false)
    }
  }

  const handleGerarAdKit = async () => {
    if (!formData.id) {
      toast({
        title: 'Por favor, salve o veículo primeiro antes de utilizar esta ferramenta.',
        variant: 'destructive',
      })
      return
    }
    setLoadingAdKit(true)
    try {
      const { data, error } = await supabase.functions.invoke('gerar-conteudo-social', {
        body: { veiculo_id: formData.id },
      })
      if (error) throw error
      if (data?.success && data?.data) {
        setAdKitContent(data.data)
        toast({ title: 'Kit de anúncio gerado!' })
      } else {
        throw new Error(data?.error || 'Erro desconhecido')
      }
    } catch (err: any) {
      toast({ title: 'Erro ao gerar kit', description: err.message, variant: 'destructive' })
    } finally {
      setLoadingAdKit(false)
    }
  }

  const filteredMedia = mediaAssets.filter((a) => {
    const matchSearch =
      a.file_name?.toLowerCase().includes(mediaSearch.toLowerCase()) ||
      a.folder?.toLowerCase().includes(mediaSearch.toLowerCase())
    const matchFolder = selectedFolder ? (a.folder || 'Geral') === selectedFolder : true
    return matchSearch && matchFolder
  })

  const folders = Array.from(new Set(mediaAssets.map((a) => a.folder || 'Geral'))).filter(Boolean)

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {/* Celular (15/12/2026): o cadastro ocupa a tela toda, sem cantos nem bordas. */}
      <DialogContent className="max-w-6xl h-[95vh] max-md:h-[100dvh] max-md:max-w-full max-md:rounded-none max-md:border-0 flex flex-col p-0 bg-slate-50 gap-0">
        <DialogHeader className="px-4 md:px-6 py-3 md:py-4 pt-[max(0.75rem,env(safe-area-inset-top))] border-b bg-white shrink-0 text-left">
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <Car className="w-6 h-6 text-blue-600" />{' '}
            {vehicleId ? 'EDITAR VEÍCULO' : 'CADASTRAR VEÍCULO'}
          </DialogTitle>
          {vehicleId && formData.alterado_em && (
            <p className="text-xs text-gray-500">
              Última alteração: {formData.alterado_por_usuario?.nome || 'sistema/automação'} em{' '}
              {new Date(formData.alterado_em).toLocaleString('pt-BR')}
            </p>
          )}
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex-1 flex flex-col overflow-hidden"
        >
          <TabsList className="bg-white border-b rounded-none w-full justify-start px-3 md:px-6 py-2 gap-2 md:gap-4 shrink-0 overflow-x-auto">
            <TabsTrigger value="geral">
              <Settings className="w-4 h-4 mr-2" /> Geral & Valores
            </TabsTrigger>
            <TabsTrigger value="inspecao">
              <FileCheck className="w-4 h-4 mr-2" /> Checklist
            </TabsTrigger>
            <TabsTrigger value="midia">
              <Camera className="w-4 h-4 mr-2" /> Fotos & Mídia
            </TabsTrigger>
            <TabsTrigger value="financeiro">
              <ChartIcon className="w-4 h-4 mr-2" /> ROI & Histórico
            </TabsTrigger>
            <TabsTrigger value="performance">
              <Users className="w-4 h-4 mr-2" /> Leads
            </TabsTrigger>
            <TabsTrigger value="documentos">
              <FileCheck className="w-4 h-4 mr-2" /> Documentos
            </TabsTrigger>
            <TabsTrigger value="marketing" disabled={!formData.id}>
              <Sparkles className="w-4 h-4 mr-2" /> Marketing IA
            </TabsTrigger>
          </TabsList>

          {/* O !block desfaz o display:table interno do ScrollArea, que deixava o
              formulário mais largo que a tela do celular. */}
          <ScrollArea className="flex-1 p-3 md:p-6 [&_[data-radix-scroll-area-viewport]>div]:!block">
            <TabsContent value="geral" className="m-0 space-y-6">
              <div className="flex flex-wrap gap-2 md:gap-4 p-4 bg-white rounded-lg border">
                <Input
                  value={formData.placa || ''}
                  onChange={(e) => setFormData({ ...formData, placa: e.target.value })}
                  placeholder="Placa (ABC-1234)"
                  className="uppercase max-w-xs font-mono"
                />
                <Button onClick={consultarAPIPlaca} disabled={loadingPlaca}>
                  <Search className="w-4 h-4 mr-2" /> Consultar Placa Inteligente
                </Button>
                <Button variant="outline" onClick={() => setBuscaFipeAberta(true)}>
                  <Search className="w-4 h-4 mr-2" /> Buscar na tabela FIPE
                </Button>
              </div>
              <BuscaFipeDialog
                open={buscaFipeAberta}
                onOpenChange={setBuscaFipeAberta}
                codigoFipeAtual={formData.info_personalizadas?.codigo_fipe}
                onConfirmar={aplicarEscolhaFipe}
              />

              <div className="flex items-center justify-between p-4 bg-amber-50 rounded-lg border border-amber-200">
                <div>
                  <Label className="font-bold text-amber-900">Veículo em Preparação</Label>
                  <p className="text-xs text-amber-700 mt-1">
                    Marque enquanto o veículo está em limpeza/preparo. Exibe placeholder no site
                    público quando não há fotos.
                  </p>
                </div>
                <Switch
                  checked={formData.em_preparacao || false}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, em_preparacao: checked })
                  }
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-white rounded-lg border">
                <div className="flex items-center justify-between gap-2">
                  <Label className="font-bold">Garantia</Label>
                  <Switch
                    checked={formData.garantia || false}
                    onCheckedChange={(checked) => setFormData({ ...formData, garantia: checked })}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label className="font-bold">Laudo Cautelar</Label>
                  <Switch
                    checked={formData.laudo_cautelar || false}
                    onCheckedChange={(checked) =>
                      setFormData({ ...formData, laudo_cautelar: checked })
                    }
                  />
                </div>
                <div>
                  <Label>Etiqueta Promocional</Label>
                  <Select
                    value={formData.tag_promocional || 'nenhuma'}
                    onValueChange={(v) =>
                      setFormData({
                        ...formData,
                        tag_promocional: v === 'nenhuma' ? null : v,
                      })
                    }
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Nenhuma" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nenhuma">Nenhuma</SelectItem>
                      <SelectItem value="oferta">Oferta</SelectItem>
                      <SelectItem value="novidade">Novidade</SelectItem>
                      <SelectItem value="reservado">Reservado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-lg border">
                <div className="space-y-4">
                  <h3 className="font-bold border-b pb-2">Dados Básicos</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Marca</Label>
                      <Input
                        value={formData.marca || ''}
                        onChange={(e) => setFormData({ ...formData, marca: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Modelo</Label>
                      <Input
                        value={formData.modelo || ''}
                        onChange={(e) => setFormData({ ...formData, modelo: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Ano Fab/Mod</Label>
                      <div className="flex gap-2">
                        <Input
                          value={formData.ano_fabricacao || ''}
                          onChange={(e) =>
                            setFormData({ ...formData, ano_fabricacao: e.target.value })
                          }
                          placeholder="Fab"
                        />
                        <Input
                          value={formData.ano_modelo || ''}
                          onChange={(e) => setFormData({ ...formData, ano_modelo: e.target.value })}
                          placeholder="Mod"
                        />
                      </div>
                    </div>
                    <div>
                      <Label>Cor</Label>
                      {/* Lista fechada, sempre no masculino (Preto, Branco...) — texto
                          livre gerava 10 grafias pra 7 cores. */}
                      <Select
                        value={normalizarCor(formData.cor) || ''}
                        onValueChange={(v) => setFormData({ ...formData, cor: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          {CORES_PADRAO.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Combustível</Label>
                      <Select
                        value={formData.combustivel || ''}
                        onValueChange={(v) => setFormData({ ...formData, combustivel: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Gasolina">Gasolina</SelectItem>
                          <SelectItem value="Álcool">Álcool</SelectItem>
                          <SelectItem value="Flex">Flex</SelectItem>
                          <SelectItem value="Diesel">Diesel</SelectItem>
                          <SelectItem value="GNV">GNV</SelectItem>
                          <SelectItem value="Híbrido">Híbrido</SelectItem>
                          <SelectItem value="Elétrico">Elétrico</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <Label>Km</Label>
                        <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                          <Switch
                            checked={!!formData.is_zero_km}
                            onCheckedChange={(checked) => {
                              setFormData({
                                ...formData,
                                is_zero_km: checked,
                                // Ao ligar, o Km vira 0; ao desligar, limpa o 0 pra
                                // não salvar um usado com Km zerado por esquecimento.
                                quilometragem: checked ? '0' : '',
                              })
                              setValidationErrors((prev: any) => ({ ...prev, quilometragem: '' }))
                            }}
                          />
                          Veículo 0 km
                        </label>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        disabled={!!formData.is_zero_km}
                        value={formData.is_zero_km ? '0' : formData.quilometragem || ''}
                        onChange={(e) => {
                          setFormData({ ...formData, quilometragem: e.target.value })
                          validateNumericField('quilometragem', e.target.value, {
                            min: 1,
                            integer: true,
                          })
                        }}
                      />
                      {validationErrors.quilometragem && (
                        <p className="text-xs text-red-500 mt-1">
                          {validationErrors.quilometragem}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label>Chassi</Label>
                      <Input
                        value={formData.chassi || ''}
                        onChange={(e) => setFormData({ ...formData, chassi: e.target.value })}
                        className="uppercase font-mono"
                      />
                    </div>
                    <div>
                      <Label>Renavam</Label>
                      <Input
                        value={formData.renavam || ''}
                        onChange={(e) => setFormData({ ...formData, renavam: e.target.value })}
                        className="font-mono"
                      />
                    </div>
                    <div>
                      <Label>Portas</Label>
                      <Input
                        type="number"
                        min={1}
                        max={10}
                        value={formData.portas || ''}
                        onChange={(e) => {
                          setFormData({ ...formData, portas: e.target.value })
                          validateNumericField('portas', e.target.value, {
                            min: 1,
                            max: 10,
                            integer: true,
                          })
                        }}
                        placeholder="Ex: 4"
                      />
                      {validationErrors.portas && (
                        <p className="text-xs text-red-500 mt-1">{validationErrors.portas}</p>
                      )}
                    </div>
                    <div>
                      <Label>Lugares</Label>
                      <Select
                        value={formData.lugares ? String(formData.lugares) : 'nao_informado'}
                        onValueChange={(v) =>
                          setFormData({ ...formData, lugares: v === 'nao_informado' ? '' : v })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Não informado" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="nao_informado">Não informado</SelectItem>
                          {OPCOES_LUGARES.map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n} lugares
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-gray-500 mt-1">
                        Define a versão de 5 ou 7 lugares na Webmotors (ex.: Hilux SW4). Se a versão
                        diz "7 Lug.", já vem 7; confira antes de salvar.
                      </p>
                    </div>
                    <div>
                      <Label>Direção</Label>
                      <Select
                        value={formData.direcao || ''}
                        onValueChange={(v) => setFormData({ ...formData, direcao: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Manual">Manual</SelectItem>
                          <SelectItem value="Hidráulica">Hidráulica</SelectItem>
                          <SelectItem value="Elétrica">Elétrica</SelectItem>
                          <SelectItem value="Assistida">Assistida</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Cilindrada (litros)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        min={0.1}
                        max={15}
                        value={formData.cilindrada ?? ''}
                        onChange={(e) => {
                          setFormData({ ...formData, cilindrada: e.target.value })
                          validateNumericField('cilindrada', e.target.value, { min: 0.1, max: 15 })
                        }}
                        placeholder="Ex: 1.0, 1.6, 2.0"
                      />
                      {validationErrors.cilindrada && (
                        <p className="text-xs text-red-500 mt-1">{validationErrors.cilindrada}</p>
                      )}
                    </div>
                    <div>
                      <Label>Versão</Label>
                      <Input
                        value={formData.versao || ''}
                        onChange={(e) => setFormData({ ...formData, versao: e.target.value })}
                        placeholder="Ex: 1.0 Flex, LTZ, GT-Line"
                      />
                      <p className="text-[10px] text-gray-500 mt-1">
                        Motorização/acabamento (ex: "1.5 16V Aut.", "XRE", "GT-Line") — separado do
                        Modelo. Ajuda a achar o veículo na busca do site, do painel e da Clara, além
                        de casar com o catálogo do Mercado Livre, Webmotors e NaPista. A consulta
                        por placa já tenta preencher sozinho; confira antes de salvar.
                      </p>
                    </div>
                    <div>
                      <Label>Categoria *</Label>
                      <Select
                        value={formData.categoria || 'Carro'}
                        onValueChange={(v) => setFormData({ ...formData, categoria: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Hatch">Hatch</SelectItem>
                          <SelectItem value="Sedan">Sedan</SelectItem>
                          <SelectItem value="SUV">SUV</SelectItem>
                          <SelectItem value="Picape">Picape</SelectItem>
                          <SelectItem value="Esportivo">Esportivo</SelectItem>
                          <SelectItem value="Van">Van</SelectItem>
                          <SelectItem value="Moto">Moto</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Câmbio</Label>
                      <Select
                        value={formData.cambio || 'Manual'}
                        onValueChange={(v) => setFormData({ ...formData, cambio: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Manual">Manual</SelectItem>
                          <SelectItem value="Automático">Automático</SelectItem>
                          <SelectItem value="Semi-automático">Semi-automático</SelectItem>
                          <SelectItem value="CVT">CVT</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-bold border-b pb-2">Preços e Valores</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label>Valor FIPE</Label>
                      <CurrencyInput
                        value={formData.valor_fipe || ''}
                        onChange={(v) => {
                          setFormData({ ...formData, valor_fipe: v })
                          validateNumericField('valor_fipe', v, { min: 0 })
                          validatePrecoVendaFipe(String(formData.preco_venda || ''), Number(v) || 0)
                        }}
                      />
                      {validationErrors.valor_fipe && (
                        <p className="text-xs text-red-500 mt-1">{validationErrors.valor_fipe}</p>
                      )}
                    </div>
                    <div>
                      <Label>Mês de referência da FIPE</Label>
                      <Input
                        value={normalizarMesFipe(formData.fipe_ref) || 'Não informado'}
                        disabled
                        className={
                          normalizarMesFipe(formData.fipe_ref)
                            ? 'bg-gray-100 text-gray-700 capitalize'
                            : 'bg-gray-100 text-gray-400 italic'
                        }
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        Vem da automação diária ou da consulta pela placa — não é editável.
                      </p>
                    </div>
                  </div>
                  <div>
                    <Label>Preço de Venda (Site)</Label>
                    <CurrencyInput
                      value={formData.preco_venda || ''}
                      onChange={(v) => {
                        setFormData({ ...formData, preco_venda: v })
                        validateNumericField('preco_venda', v, { min: 0 })
                        validatePrecoVendaFipe(v)
                      }}
                      className="text-green-700 font-bold"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Precisa ficar entre 65% e 135% do Valor FIPE — é a faixa que a Webmotors
                      aceita.
                    </p>
                    {validationErrors.preco_venda && (
                      <p className="text-xs text-red-500 mt-1">{validationErrors.preco_venda}</p>
                    )}
                    {validationErrors.preco_venda_fipe && (
                      <p className="text-xs text-red-500 mt-1">
                        {validationErrors.preco_venda_fipe}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label>Preço "De" (Webmotors)</Label>
                    <CurrencyInput
                      value={formData.valor_fipe || ''}
                      disabled
                      className="bg-gray-100 text-gray-600"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Preço riscado de vitrine, exigido pela Webmotors — preenchido automaticamente
                      com o Valor FIPE, não é editável aqui. Pra mudar, ajuste o Valor FIPE acima.
                    </p>
                  </div>
                  <div>
                    <Label>Preço Mínimo</Label>
                    <CurrencyInput
                      value={formData.preco_minimo || ''}
                      onChange={(v) => {
                        setFormData({ ...formData, preco_minimo: v })
                        validateNumericField('preco_minimo', v, { min: 0 })
                      }}
                    />
                    {validationErrors.preco_minimo && (
                      <p className="text-xs text-red-500 mt-1">{validationErrors.preco_minimo}</p>
                    )}
                  </div>
                  <div>
                    <Label>Notas / Destaques (para IA)</Label>
                    <Textarea
                      value={formData.notas_internas || ''}
                      onChange={(e) => setFormData({ ...formData, notas_internas: e.target.value })}
                      className="h-20"
                      placeholder="Ex: pneus novos, único dono, IPVA pago, revisões em concessionária..."
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <Label>Descrições do anúncio (geral e Webmotors)</Label>
                      <div className="flex items-center gap-2">
                        <Select value={aiTone} onValueChange={setAiTone}>
                          <SelectTrigger className="h-7 w-36 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Persuasivo">Persuasivo</SelectItem>
                            <SelectItem value="Técnico">Técnico</SelectItem>
                            <SelectItem value="Emocional">Emocional</SelectItem>
                            <SelectItem value="Formal">Formal</SelectItem>
                            <SelectItem value="Descontraído">Descontraído</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-200"
                          onClick={handleGerarDescricao}
                          disabled={loadingDescricao}
                        >
                          <Wand2 className="w-3 h-3 mr-1" />
                          {loadingDescricao ? 'Gerando...' : 'Gerar com IA'}
                        </Button>
                      </div>
                    </div>
                    {(() => {
                      const tamanhoGeral = (formData.descricao || '').length
                      const corpoWm = (formData.descricao_webmotors || '').trim()
                      // A frase final é colada pelo sistema no envio; conta no limite.
                      const usadoWm = corpoWm ? corpoWm.length + 1 + fraseFinal.length : 0
                      return (
                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <p className="text-xs font-medium text-slate-600 mb-1">
                              Descrição geral (site, Mercado Livre e NaPista)
                            </p>
                            <Textarea
                              value={formData.descricao || ''}
                              onChange={(e) =>
                                setFormData({ ...formData, descricao: e.target.value })
                              }
                              className="h-40"
                            />
                            <p
                              className={`text-xs mt-1 ${tamanhoGeral > LIMITE_DESCRICAO_GERAL ? 'text-red-600 font-semibold' : 'text-slate-500'}`}
                            >
                              {tamanhoGeral} / {LIMITE_DESCRICAO_GERAL} caracteres
                              {tamanhoGeral > LIMITE_DESCRICAO_GERAL &&
                                ' — será encurtada ao enviar para Mercado Livre e NaPista'}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-slate-600 mb-1">
                              Descrição Webmotors (máx. {LIMITE_DESCRICAO_WEBMOTORS} com a frase
                              final)
                            </p>
                            <Textarea
                              value={formData.descricao_webmotors || ''}
                              onChange={(e) =>
                                setFormData({ ...formData, descricao_webmotors: e.target.value })
                              }
                              className="h-28"
                              placeholder="Vazio = a Webmotors usa o parágrafo institucional padrão da loja."
                            />
                            <p className="text-xs mt-1 text-slate-500 italic border-l-2 pl-2">
                              {fraseFinal}
                            </p>
                            <p
                              className={`text-xs mt-1 ${usadoWm > LIMITE_DESCRICAO_WEBMOTORS ? 'text-red-600 font-semibold' : 'text-slate-500'}`}
                            >
                              {usadoWm} / {LIMITE_DESCRICAO_WEBMOTORS} caracteres (com a frase
                              final)
                              {usadoWm > LIMITE_DESCRICAO_WEBMOTORS &&
                                ' — acima do limite da Webmotors; será encurtada no envio'}
                            </p>
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                </div>
              </div>

              {(() => {
                const titlePreview = montarTituloMLPreview(formData)
                const fipeDiff =
                  formData.valor_fipe && formData.preco_venda
                    ? Math.abs(Number(formData.preco_venda) - Number(formData.valor_fipe)) /
                      Number(formData.valor_fipe)
                    : 0
                const showFipeWarning =
                  formData.valor_fipe && formData.preco_venda && fipeDiff > 0.3

                return (
                  <div className="space-y-4">
                    {showFipeWarning && (
                      <div className="flex items-start gap-3 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                        <AlertTriangle className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-yellow-800">
                            Atenção: Divergência de Preço FIPE
                          </p>
                          <p className="text-xs text-yellow-700 mt-1">
                            O preço de venda difere mais de 30% do valor FIPE (R${' '}
                            {Number(formData.valor_fipe).toLocaleString('pt-BR', {
                              minimumFractionDigits: 2,
                            })}
                            ). Considere reavaliar o preço ou a classificação do anúncio.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="bg-white p-4 rounded-lg border">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-bold text-sm flex items-center gap-2">
                          <Car className="w-4 h-4 text-blue-600" /> Preview do Título Mercado Livre
                        </h3>
                        <span
                          className={cn(
                            'text-xs font-bold px-2 py-1 rounded-full',
                            titlePreview.length > 60
                              ? 'bg-red-100 text-red-700'
                              : titlePreview.truncado
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-green-100 text-green-700',
                          )}
                        >
                          Título: {titlePreview.length}/60 caracteres
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 bg-slate-50 p-2 rounded border mb-2">
                        {titlePreview.titulo || '(preencha os campos para ver o título)'}
                      </p>
                      {titlePreview.truncado ? (
                        <div className="flex items-start gap-2 text-xs text-yellow-700 bg-yellow-50 p-2 rounded">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            <strong>Truncação ativa:</strong> Campos removidos:{' '}
                            {titlePreview.campos_removidos.join(', ')}. Ordem de remoção: Versão →
                            Combustível → Câmbio → corte em 60 caracteres.
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          O título é montado com: Ano Modelo + Marca + Modelo + Versão + Combustível
                          + Câmbio. Se passar de 60 caracteres, campos serão removidos
                          progressivamente.
                        </p>
                      )}
                    </div>
                  </div>
                )
              })()}

              <div className="bg-blue-50 p-6 rounded-lg border border-blue-100">
                <h3 className="font-bold text-blue-900 mb-4">Proprietário / Entrada</h3>
                <div className="flex gap-4 mb-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={formData.tipo_entrada === 'consignacao'}
                      onChange={() => setFormData({ ...formData, tipo_entrada: 'consignacao' })}
                    />{' '}
                    Consignação
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={formData.tipo_entrada === 'proprio'}
                      onChange={() => setFormData({ ...formData, tipo_entrada: 'proprio' })}
                    />{' '}
                    Próprio
                  </label>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="col-span-2">
                    <Label>Nome</Label>
                    <Input
                      value={formData.proprietario_nome || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_nome: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>CPF / CNPJ</Label>
                    <Input
                      value={formData.proprietario_cpf || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          proprietario_cpf: e.target.value.replace(/[^\d]/g, ''),
                        })
                      }
                      onBlur={(e) => handleDocumentoSearch(e.target.value)}
                      className="bg-white font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Celular</Label>
                    <Input
                      value={maskPhone(formData.proprietario_telefone || '')}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_telefone: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Email</Label>
                    <Input
                      value={formData.proprietario_email || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_email: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Telefone Residencial</Label>
                    <Input
                      value={maskPhone(formData.proprietario_telefone_residencial || '')}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          proprietario_telefone_residencial: e.target.value,
                        })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Telefone Trabalho</Label>
                    <Input
                      value={maskPhone(formData.proprietario_telefone_trabalho || '')}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_telefone_trabalho: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Data de Nascimento</Label>
                    <Input
                      value={maskDate(formData.proprietario_data_nascimento || '')}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_data_nascimento: e.target.value })
                      }
                      placeholder="DD/MM/AAAA"
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Idade</Label>
                    <Input
                      value={calculateAge(formData.proprietario_data_nascimento || '')}
                      readOnly
                      className="bg-slate-100"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Estado Civil</Label>
                    <Select
                      value={formData.proprietario_estado_civil || ''}
                      onValueChange={(v) =>
                        setFormData({ ...formData, proprietario_estado_civil: v })
                      }
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                        <SelectItem value="casado">Casado(a)</SelectItem>
                        <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                        <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                        <SelectItem value="uniao_estavel">União Estável</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-1">
                    <Label>Sexo</Label>
                    <Select
                      value={formData.proprietario_sexo || ''}
                      onValueChange={(v) => setFormData({ ...formData, proprietario_sexo: v })}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="masculino">Masculino</SelectItem>
                        <SelectItem value="feminino">Feminino</SelectItem>
                        <SelectItem value="outro">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Label>Nome da Mãe</Label>
                    <Input
                      value={formData.proprietario_mae || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_mae: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>CEP</Label>
                    <Input
                      value={formData.proprietario_cep || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_cep: e.target.value })
                      }
                      onBlur={(e) => handleCepBlur(e.target.value)}
                      placeholder="00000-000"
                      className="bg-white font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Logradouro (Rua)</Label>
                    <Input
                      value={formData.proprietario_logradouro || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_logradouro: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Número</Label>
                    <Input
                      value={formData.proprietario_numero || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_numero: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Complemento</Label>
                    <Input
                      value={formData.proprietario_complemento || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_complemento: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Bairro</Label>
                    <Input
                      value={formData.proprietario_bairro || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_bairro: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Cidade</Label>
                    <Input
                      value={formData.proprietario_cidade || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, proprietario_cidade: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="col-span-1">
                    <Label>Estado (UF)</Label>
                    <Input
                      value={formData.proprietario_estado || ''}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          proprietario_estado: e.target.value.toUpperCase(),
                        })
                      }
                      maxLength={2}
                      className="bg-white uppercase"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="inspecao" className="m-0 space-y-6">
              <div className="bg-white p-6 rounded-lg border">
                <h3 className="font-bold border-b pb-2 mb-4">Características</h3>
                <div className="flex gap-2 mb-4">
                  <Input
                    value={newCaracteristica}
                    onChange={(e) => setNewCaracteristica(e.target.value)}
                    placeholder="Adicionar característica personalizada..."
                    className="bg-white"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newCaracteristica.trim()) {
                        toggleArray('caracteristicas', newCaracteristica.trim())
                        setNewCaracteristica('')
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (newCaracteristica.trim()) {
                        toggleArray('caracteristicas', newCaracteristica.trim())
                        setNewCaracteristica('')
                      }
                    }}
                  >
                    <Plus className="w-4 h-4 mr-1" /> Adicionar
                  </Button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {Array.from(
                    new Set([...CARACTERISTICAS_LIST, ...(formData.caracteristicas || [])]),
                  ).map((c: string) => (
                    <label key={c} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={(formData.caracteristicas || []).includes(c)}
                        onCheckedChange={() => toggleArray('caracteristicas', c)}
                      />{' '}
                      {c}
                    </label>
                  ))}
                </div>
              </div>
              <div className="bg-white p-6 rounded-lg border">
                <h3 className="font-bold border-b pb-2 mb-4">Opcionais</h3>
                <div className="flex gap-2 mb-4">
                  <Input
                    value={newOpcional}
                    onChange={(e) => setNewOpcional(e.target.value)}
                    placeholder="Adicionar opcional personalizado..."
                    className="bg-white"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newOpcional.trim()) {
                        toggleArray('diferenciais', newOpcional.trim())
                        setNewOpcional('')
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (newOpcional.trim()) {
                        toggleArray('diferenciais', newOpcional.trim())
                        setNewOpcional('')
                      }
                    }}
                  >
                    <Plus className="w-4 h-4 mr-1" /> Adicionar
                  </Button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {Array.from(new Set([...OPCIONAIS_LIST, ...(formData.diferenciais || [])])).map(
                    (o: string) => (
                      <label key={o} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={(formData.diferenciais || []).includes(o)}
                          onCheckedChange={() => toggleArray('diferenciais', o)}
                        />{' '}
                        {o}
                      </label>
                    ),
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="midia" className="m-0 space-y-6">
              <div className="bg-white p-6 rounded-lg border shadow-sm">
                <div className="flex justify-between items-center border-b pb-2 mb-4">
                  <h3 className="font-bold flex items-center gap-2 text-slate-800">
                    <ImageIcon className="w-5 h-5 text-blue-600" /> Galeria de Fotos
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="file"
                      multiple
                      accept={ACCEPT_IMAGEM_COM_HEIC}
                      className="hidden"
                      ref={photoInputRef}
                      onChange={handlePhotoUpload}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={isUploadingPhotos}
                    >
                      {isUploadingPhotos ? (
                        <span className="animate-spin mr-2">...</span>
                      ) : (
                        <UploadCloud className="w-4 h-4 mr-2" />
                      )}
                      Fotos
                    </Button>
                    <input
                      type="file"
                      multiple
                      accept="video/*"
                      className="hidden"
                      ref={videoInputRef}
                      onChange={handleVideoUpload}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => videoInputRef.current?.click()}
                      disabled={isUploadingVideo}
                    >
                      {isUploadingVideo ? (
                        <span className="animate-spin mr-2">...</span>
                      ) : (
                        <UploadCloud className="w-4 h-4 mr-2" />
                      )}
                      Vídeo
                    </Button>
                    <BatchPhotoUploader
                      vehicleId={formData.id}
                      modelo={formData.modelo}
                      placa={formData.placa}
                      onUploaded={(urls) => {
                        setFormData((p: any) => ({ ...p, fotos: [...(p.fotos || []), ...urls] }))
                        loadMediaAssets()
                      }}
                    />
                    <Button variant="outline" size="sm" onClick={() => setIsMediaCenterOpen(true)}>
                      <ImageIcon className="w-4 h-4 mr-2 text-blue-600" /> Biblioteca
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSyncGoogleDrive}
                      disabled={isSyncingDrive || !formData.placa}
                      className="border-green-200 text-green-700 bg-green-50 hover:bg-green-100"
                      title={
                        formData.placa
                          ? `Sincronizar só as fotos da placa ${formData.placa} (vídeo tem botão próprio, no bloco Vídeos)`
                          : 'Informe a placa primeiro'
                      }
                    >
                      {isSyncingDrive ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4 mr-2" />
                      )}
                      {isSyncingDrive ? 'Sincronizando...' : 'Sync Drive'}
                    </Button>
                  </div>
                </div>

                {convertendoHeic && (
                  <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    Convertendo fotos do iPhone (HEIC) para JPG: {convertendoHeic.feitas} de{' '}
                    {convertendoHeic.total}. Pode continuar usando o cadastro.
                  </div>
                )}
                {formData.fotos?.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {formData.fotos.map((f: string, i: number) => (
                      <div
                        key={f}
                        className={cn(
                          'flex items-center gap-4 bg-slate-50 p-3 rounded-xl border',
                          i === 0 && 'ring-1 ring-blue-500 border-blue-200 bg-white',
                        )}
                      >
                        <div className="relative w-24 h-16 rounded-md overflow-hidden bg-slate-200 shrink-0">
                          {f.match(/\.(mp4|mov)$/i) ? (
                            <video src={f} className="w-full h-full object-cover" muted />
                          ) : (
                            <img src={f} className="w-full h-full object-cover" />
                          )}
                          {i === 0 && (
                            <div className="absolute inset-0 bg-black/60 flex items-end justify-center pb-1">
                              <span className="text-[10px] font-bold text-white flex items-center">
                                <Star className="w-3 h-3 mr-1 fill-current" /> CAPA
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="flex-1 truncate">
                          <p className="text-sm font-medium truncate">{f.split('/').pop()}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {!f.match(/\.(mp4|mov)$/i) && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-200"
                              onClick={() => setEditingImage(f)}
                              title="Otimizar com IA"
                            >
                              <Wand2 className="w-4 h-4 mr-1" /> Editar/IA
                            </Button>
                          )}
                          {i !== 0 && (
                            <Button variant="outline" size="sm" onClick={() => setAsCover(f)}>
                              <Star className="w-4 h-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-red-500 hover:bg-red-50"
                            onClick={async () => {
                              const newFotos = formData.fotos.filter((_: any, x: number) => x !== i)
                              setFormData((p: any) => ({ ...p, fotos: newFotos }))
                              if (formData.id) {
                                await supabase
                                  .from('veiculos')
                                  .update({ fotos: newFotos })
                                  .eq('id', formData.id)
                              }
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-2 border-dashed rounded-xl p-8 text-center text-slate-500 bg-slate-50">
                    Nenhuma imagem selecionada.
                  </div>
                )}
              </div>

              <ImagensCriativoPanel
                veiculo={formData}
                onAtualizar={(parcial) => setFormData((p: any) => ({ ...p, ...parcial }))}
              />

              <div className="bg-white p-6 rounded-lg border shadow-sm">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b pb-2 mb-4">
                  <h3 className="font-bold flex items-center gap-2 text-slate-800">
                    <Camera className="w-5 h-5 text-blue-600" /> Vídeos
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSyncDriveVideos}
                    disabled={isSyncingDriveVideos || !formData.placa || !formData.id}
                    className="border-green-200 text-green-700 bg-green-50 hover:bg-green-100"
                    title={
                      !formData.id
                        ? 'Salve o veículo primeiro'
                        : formData.placa
                          ? `Buscar o vídeo da placa ${formData.placa} em "02-Videos de Veiculos" no Drive`
                          : 'Informe a placa primeiro'
                    }
                  >
                    {isSyncingDriveVideos ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    {isSyncingDriveVideos ? 'Sincronizando vídeo...' : 'Sincronizar vídeo do Drive'}
                  </Button>
                </div>
                <p className="text-xs text-slate-500 mb-3">
                  Fica separado das fotos de propósito — vídeo tem proporção e player diferentes, e
                  a página de detalhes do veículo já mostra cada vídeo no seu próprio bloco, abaixo
                  da galeria de fotos.
                </p>
                {formData.videos?.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {formData.videos.map((v: string, i: number) => (
                      <div
                        key={v}
                        className="flex items-center gap-4 bg-slate-50 p-3 rounded-xl border"
                      >
                        <div className="relative w-24 h-16 rounded-md overflow-hidden bg-slate-800 shrink-0">
                          <video src={v} className="w-full h-full object-cover" muted />
                        </div>
                        <div className="flex-1 truncate">
                          <p className="text-sm font-medium truncate">{v.split('/').pop()}</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-red-500 hover:bg-red-50"
                          onClick={async () => {
                            const newVideos = formData.videos.filter((_: any, x: number) => x !== i)
                            setFormData((p: any) => ({ ...p, videos: newVideos }))
                            if (formData.id) {
                              await supabase
                                .from('veiculos')
                                .update({ videos: newVideos })
                                .eq('id', formData.id)
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-2 border-dashed rounded-xl p-6 text-center text-slate-500 bg-slate-50 text-sm">
                    Nenhum vídeo. Use o botão "Vídeo" acima ou "Sincronizar vídeo do Drive" (busca a
                    pasta com a placa em "02-Videos de Veiculos"; pode levar alguns minutos).
                  </div>
                )}
              </div>

              <div className="bg-white p-6 rounded-lg border shadow-sm">
                <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                  <h3 className="font-bold flex items-center gap-2 text-slate-800">
                    <Camera className="w-5 h-5 text-blue-600" /> Roteiro de Fotos (20 shots)
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!formData.id || roteiroAssign.every((u) => !u)}
                    onClick={() => setRoteiroConfirmOpen(true)}
                  >
                    Salvar roteiro ({roteiroAssign.filter(Boolean).length}/{PHOTO_ROTEIRO.length})
                  </Button>
                </div>
                <p className="text-xs text-slate-500 mb-3">
                  Fotos sincronizadas do Drive com nome no padrão <code>01_capa.jpg</code>,{' '}
                  <code>02_frente_angulo.jpg</code>... são encaixadas automaticamente. Pra o resto,
                  clique no slot vazio e escolha manualmente. Ao salvar, a lista de fotos do site
                  passa a ser exatamente as fotos referenciadas aqui, nessa ordem.
                </p>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
                  {PHOTO_ROTEIRO.map((item, i) => {
                    const assignedUrl = roteiroAssign[i]
                    const unassignedPool = (formData.fotos || []).filter(
                      (url: string) => !roteiroAssign.includes(url),
                    )
                    return (
                      <div
                        key={i}
                        className={`relative rounded border p-1.5 text-xs ${assignedUrl ? 'bg-green-50 border-green-200' : 'bg-slate-50 border-slate-200'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center font-bold shrink-0 text-[10px] ${assignedUrl ? 'bg-green-500 text-white' : 'bg-blue-100 text-blue-700'}`}
                          >
                            {assignedUrl ? '✓' : i + 1}
                          </span>
                          <span className="text-slate-600 truncate" title={item}>
                            {item}
                          </span>
                        </div>
                        {assignedUrl ? (
                          <div className="relative">
                            <img
                              src={assignedUrl}
                              alt={item}
                              className="w-full aspect-[4/3] object-cover rounded"
                            />
                            <button
                              type="button"
                              title="Remover referência"
                              className="absolute top-1 right-1 bg-white/90 rounded-full w-5 h-5 flex items-center justify-center text-red-600 shadow hover:bg-white"
                              onClick={() =>
                                setRoteiroAssign((prev) => prev.map((u, x) => (x === i ? null : u)))
                              }
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="w-full aspect-[4/3] border-2 border-dashed rounded flex items-center justify-center text-slate-400 hover:border-blue-400 hover:text-blue-500 text-center px-1"
                            onClick={() =>
                              setRoteiroExpandedSlot(roteiroExpandedSlot === i ? null : i)
                            }
                          >
                            Referenciar
                          </button>
                        )}
                        {roteiroExpandedSlot === i && (
                          <div className="absolute z-20 top-full left-0 mt-1 w-64 bg-white border rounded-lg shadow-lg p-2 grid grid-cols-4 gap-1 max-h-56 overflow-y-auto">
                            {unassignedPool.length === 0 ? (
                              <p className="col-span-4 text-slate-400 text-center py-4">
                                Nenhuma foto disponível
                              </p>
                            ) : (
                              unassignedPool.map((url: string) => (
                                <button
                                  key={url}
                                  type="button"
                                  onClick={() => {
                                    setRoteiroAssign((prev) =>
                                      prev.map((u, x) => (x === i ? url : u)),
                                    )
                                    setRoteiroExpandedSlot(null)
                                  }}
                                >
                                  <img
                                    src={url}
                                    className="w-full aspect-square object-cover rounded hover:ring-2 hover:ring-blue-400"
                                  />
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                <p className="text-xs text-slate-400 mt-3">
                  {formData.fotos?.length || 0} fotos no armazenamento ·{' '}
                  {roteiroAssign.filter(Boolean).length} de {PHOTO_ROTEIRO.length} referenciadas no
                  roteiro
                </p>
              </div>

              <AlertDialog open={roteiroConfirmOpen} onOpenChange={setRoteiroConfirmOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Salvar roteiro de fotos?</AlertDialogTitle>
                    <AlertDialogDescription>
                      O site vai passar a mostrar exatamente as{' '}
                      <strong>{roteiroAssign.filter(Boolean).length} fotos referenciadas</strong>{' '}
                      acima, nessa ordem.{' '}
                      {(formData.fotos?.length || 0) > roteiroAssign.filter(Boolean).length && (
                        <>
                          As outras{' '}
                          {(formData.fotos?.length || 0) - roteiroAssign.filter(Boolean).length}{' '}
                          foto(s) sincronizada(s) continuam salvas, mas deixam de aparecer no site e
                          na lista de fotos do veículo até serem referenciadas em algum slot.
                        </>
                      )}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={async () => {
                        const finalFotos = roteiroAssign.filter((u): u is string => !!u)
                        setFormData((p: any) => ({ ...p, fotos: finalFotos }))
                        if (formData.id) {
                          await supabase
                            .from('veiculos')
                            .update({ fotos: finalFotos })
                            .eq('id', formData.id)
                        }
                        toast({
                          title: 'Roteiro salvo',
                          description: `${finalFotos.length}/${PHOTO_ROTEIRO.length} fotos publicadas na ordem do roteiro.`,
                        })
                        setRoteiroConfirmOpen(false)
                      }}
                    >
                      Salvar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </TabsContent>

            <TabsContent value="financeiro" className="m-0 space-y-6">
              <div className="bg-white p-6 rounded-lg border shadow-sm">
                <h3 className="font-bold text-slate-800 mb-4">Análise de Precificação & ROI</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="bg-slate-50 p-4 rounded-lg border">
                    <p className="text-xs text-slate-500">Margem Bruta</p>
                    <p className="text-xl font-bold text-green-600">
                      R${' '}
                      {Math.max(
                        0,
                        (Number(formData.preco_venda) || 0) - (Number(formData.preco_minimo) || 0),
                      ).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-lg border">
                    <p className="text-xs text-slate-500">Despesas (Loja)</p>
                    <p className="text-xl font-bold text-red-500">
                      R${' '}
                      {despesas
                        .filter((d) => d.responsabilidade === 'loja')
                        .reduce((s, d) => s + (Number(d.valor) || 0), 0)
                        .toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-lg border">
                    <p className="text-xs text-slate-500">Lucro Líquido Est.</p>
                    <p className="text-xl font-bold text-blue-600">
                      R${' '}
                      {Math.max(
                        0,
                        (Number(formData.preco_venda) || 0) -
                          (Number(formData.preco_minimo) || 0) -
                          despesas
                            .filter((d) => d.responsabilidade === 'loja')
                            .reduce((s, d) => s + (Number(d.valor) || 0), 0),
                      ).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
                <ChartContainer config={chartConfig} className="h-[250px] w-full">
                  {fipeHistory.length > 0 ? (
                    <LineChart data={fipeHistory}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="mes" tick={{ fontSize: 10 }} angle={-15} height={50} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Line
                        type="monotone"
                        dataKey="valor"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  ) : (
                    <div className="flex items-center justify-center h-full text-sm text-slate-500">
                      Sem histórico FIPE ainda. Consulte a placa ou aguarde a atualização automática
                      das 07h.
                    </div>
                  )}
                </ChartContainer>
              </div>
              <div className="bg-white p-6 rounded-lg border shadow-sm">
                <h3 className="font-bold text-slate-800 mb-4">Despesas Vinculadas</h3>
                <div className="bg-slate-50 p-4 rounded-lg border mb-4 shadow-sm flex flex-col md:flex-row gap-3 items-end">
                  <div className="flex-1">
                    <Label>Descrição</Label>
                    <Input
                      value={novaDespesa.descricao}
                      onChange={(e) =>
                        setNovaDespesa({ ...novaDespesa, descricao: e.target.value })
                      }
                      className="bg-white"
                    />
                  </div>
                  <div className="w-40">
                    <Label>Responsabilidade</Label>
                    <Select
                      value={novaDespesa.responsabilidade}
                      onValueChange={(v) => setNovaDespesa({ ...novaDespesa, responsabilidade: v })}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="loja">Loja</SelectItem>
                        <SelectItem value="cliente">Cliente</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-40">
                    <Label>Tipo</Label>
                    <Select
                      value={novaDespesa.tipo}
                      onValueChange={(v) => setNovaDespesa({ ...novaDespesa, tipo: v })}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manutencao">Manutenção</SelectItem>
                        <SelectItem value="documentacao">Documentação</SelectItem>
                        <SelectItem value="limpeza">Limpeza</SelectItem>
                        <SelectItem value="marketing">Marketing</SelectItem>
                        <SelectItem value="comissao">Comissão</SelectItem>
                        <SelectItem value="outro">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-40">
                    <Label>Origem</Label>
                    <Select
                      value={novaDespesa.origem}
                      onValueChange={(v) => setNovaDespesa({ ...novaDespesa, origem: v })}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="interna">Interna</SelectItem>
                        <SelectItem value="externa">Externa</SelectItem>
                        <SelectItem value="terceirizado">Terceirizado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-32">
                    <Label>Valor</Label>
                    <CurrencyInput
                      value={novaDespesa.valor}
                      onChange={(v) => setNovaDespesa({ ...novaDespesa, valor: v })}
                      className="bg-white"
                    />
                  </div>
                  <Button
                    onClick={handleAddDespesa}
                    disabled={loading}
                    className="w-full md:w-auto"
                  >
                    Lançar
                  </Button>
                </div>
                {despesas.map((d) => (
                  <div
                    key={d.id}
                    className="flex justify-between items-center p-3 border rounded-lg mb-2"
                  >
                    <div>
                      <p className="font-medium">{d.descricao || d.categoria}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-xs text-slate-500">{d.data_despesa}</p>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${d.responsabilidade === 'loja' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}
                        >
                          {d.responsabilidade === 'loja' ? 'Loja' : 'Cliente'}
                        </span>
                        {d.tipo && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-purple-100 text-purple-700 capitalize">
                            {d.tipo}
                          </span>
                        )}
                        {d.origem && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-teal-100 text-teal-700 capitalize">
                            {d.origem}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="font-bold text-red-500">
                      R$ {Number(d.valor).toLocaleString('pt-BR')}
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="performance" className="m-0 space-y-6">
              <div className="bg-white p-8 rounded-lg border text-center">
                <h3 className="text-4xl font-black">{leadsCount}</h3>
                <p>Leads Interessados</p>
              </div>
            </TabsContent>

            <TabsContent value="documentos" className="m-0 space-y-6">
              <div className="bg-white p-6 rounded-lg border">
                <div className="flex justify-between mb-4">
                  <h3 className="font-bold">Anexos do Veículo</h3>
                  <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                    <Plus className="w-4 h-4 mr-2" /> Novo Documento
                  </Button>
                </div>
                <input
                  type="file"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleDocumentFile}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {documentos.map((doc) => (
                    <div
                      key={doc.id}
                      className="border p-4 rounded flex justify-between items-center bg-slate-50"
                    >
                      <p
                        className="text-sm font-semibold truncate cursor-pointer hover:underline"
                        onClick={() => window.open(doc.url_documento, '_blank')}
                      >
                        {doc.nome_documento}
                      </p>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-blue-600 hover:bg-blue-50"
                          onClick={() => setPreviewDoc(doc)}
                          title="Visualizar"
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-red-500"
                          onClick={async () => {
                            await supabase.from('documentos').delete().eq('id', doc.id)
                            setDocumentos((p) => p.filter((d) => d.id !== doc.id))
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="marketing" className="m-0 space-y-6">
              <CriativoAnuncioPanel veiculo={formData} />

              <div className="bg-white p-6 rounded-lg border">
                <Button
                  onClick={handleGerarAdKit}
                  disabled={loadingAdKit || !formData.id}
                  className="bg-purple-600 hover:bg-purple-700 w-full mb-4"
                >
                  Gerar Kit Redes Sociais (IA)
                </Button>
                {adKitContent && (
                  <div
                    className="prose bg-slate-50 p-4 border rounded"
                    dangerouslySetInnerHTML={{ __html: adKitContent }}
                  />
                )}
              </div>
            </TabsContent>
          </ScrollArea>

          <div className="px-3 md:px-6 py-3 md:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t bg-white flex flex-wrap justify-end gap-2 md:gap-3 shadow-md">
            <Button variant="outline" onClick={onClose} className="max-md:hidden">
              Cancelar
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const photoCount = formData.fotos?.length || 0
                if (photoCount < 20) {
                  toast({
                    title: '⚠️ Roteiro de fotos incompleto',
                    description: `${photoCount}/20 fotos cadastradas. Recomendamos 20 fotos para melhor performance nos portais.`,
                  })
                }
                save('rascunho', true)
              }}
              disabled={loading}
            >
              Salvar como Rascunho
            </Button>
            <Button
              onClick={handleValidarESalvar}
              disabled={loading || loadingWmMapeamento}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
            >
              {loadingWmMapeamento ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle className="w-4 h-4 mr-2" />
              )}
              Validar e Salvar
            </Button>
          </div>
        </Tabs>

        {/* Confirmação do veículo no catálogo de cada plataforma (Webmotors e
            NaPista), logo depois de salvar — o sistema mostra o que mapeou
            sozinho pra conferir ("Está certo") ou trocar, e já resolve o que
            não casou. Pedido da Adriana, 01/10/2026: mapeamento errado e
            silencioso publicava o veículo trocado (caso Nissan Frontier). */}
        <MapeamentoCatalogoDialog
          modo="confirmar"
          obrigatorio={filaMapeamento?.liberar ?? false}
          onVoltarCorrigir={voltarECorrigirCadastro}
          onSeguirSemPlataforma={avancarFilaMapeamento}
          veiculoId={filaMapeamento?.veiculoId ?? null}
          plataforma={filaMapeamento?.plataformas[0] ?? null}
          nomeVeiculo={[formData.marca, formData.modelo].filter(Boolean).join(' ')}
          onClose={avancarFilaMapeamento}
          onResolvido={avancarFilaMapeamento}
        />

        {/* MEDIA CENTER DIALOG */}
        <Dialog open={isMediaCenterOpen} onOpenChange={setIsMediaCenterOpen}>
          <DialogContent className="max-w-5xl h-[85vh] p-0 flex flex-col overflow-hidden bg-slate-50">
            <DialogHeader className="shrink-0 flex flex-row items-center justify-between border-b p-4 bg-white">
              <DialogTitle className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-blue-600" /> Media Center
              </DialogTitle>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <Input
                  placeholder="Buscar mídia..."
                  value={mediaSearch}
                  onChange={(e) => setMediaSearch(e.target.value)}
                  className="pl-9 w-64 h-10"
                />
              </div>
            </DialogHeader>
            <div className="flex flex-1 min-h-0 overflow-hidden">
              <div className="w-64 border-r bg-white p-2 flex flex-col gap-1 overflow-y-auto shrink-0">
                <Button
                  variant={selectedFolder === null ? 'secondary' : 'ghost'}
                  className="justify-start text-left w-full"
                  onClick={() => setSelectedFolder(null)}
                >
                  Todas as Pastas
                </Button>
                {folders.map((f) => (
                  <Button
                    key={f}
                    variant={selectedFolder === f ? 'secondary' : 'ghost'}
                    className="justify-start text-left w-full truncate"
                    onClick={() => setSelectedFolder(f)}
                    title={f}
                  >
                    {f}
                  </Button>
                ))}
              </div>
              <ScrollArea className="flex-1 p-4">
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-4">
                  {filteredMedia.map((asset) => (
                    <div
                      key={asset.id}
                      onClick={() => handleMediaSelect(asset.file_path)}
                      className="relative aspect-square rounded-lg overflow-hidden border-2 border-transparent hover:border-blue-500 cursor-pointer shadow-sm group bg-white"
                    >
                      {asset.mime_type?.startsWith('video/') ? (
                        <video src={asset.file_path} className="w-full h-full object-cover" muted />
                      ) : (
                        <img
                          src={asset.file_path}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      )}
                      {(formData.fotos || []).includes(asset.file_path) && (
                        <div className="absolute inset-0 bg-blue-500/30 flex items-center justify-center backdrop-blur-[1px]">
                          <div className="bg-blue-500 text-white rounded-full p-1">
                            <Plus className="w-4 h-4 rotate-45" />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  {filteredMedia.length === 0 && (
                    <div className="col-span-full text-center text-slate-500 py-12">
                      Nenhuma mídia encontrada.
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
            <div className="flex justify-between items-center p-4 border-t bg-white shrink-0">
              <span className="text-sm text-slate-500 font-medium">
                {(formData.fotos || []).length} fotos selecionadas
              </span>
              <Button onClick={() => setIsMediaCenterOpen(false)}>Concluir Seleção</Button>
            </div>
          </DialogContent>
        </Dialog>

        {editingImage && (
          <ImageEditorModal
            isOpen={!!editingImage}
            imageUrl={editingImage}
            vehicleData={{
              marca: formData.marca,
              modelo: formData.modelo,
              cor: formData.cor,
              ano_modelo: formData.ano_modelo,
            }}
            onClose={() => setEditingImage(null)}
            onSave={(newUrl, isAiGenerated) => {
              if (isAiGenerated) {
                setFormData((p: any) => ({
                  ...p,
                  fotos: [...(p.fotos || []), newUrl],
                }))
              } else {
                setFormData((p: any) => ({
                  ...p,
                  fotos: p.fotos.map((f: string) => (f === editingImage ? newUrl : f)),
                }))
              }
              loadMediaAssets()
            }}
          />
        )}

        <DocumentPreviewDialog document={previewDoc} onClose={() => setPreviewDoc(null)} />
      </DialogContent>
    </Dialog>
  )
}
