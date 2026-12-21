import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Edit2,
  Plus,
  Search,
  Car,
  Eye,
  MessageCircle,
  CheckCircle,
  QrCode,
  Loader2,
  Undo2,
  Power,
  Share2,
  Trash2,
  Send,
  EyeOff,
  RotateCcw,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { usePermissoes } from '@/hooks/use-permissoes'
import { despublicarDeTodasPlataformas } from '@/services/plataformas'
import { excluirVeiculo, getBloqueiosExclusao } from '@/services/veiculos'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { VendaFechadaModal } from '@/components/admin/leads/VendaFechadaModal'
import VehicleFormModal from './VehicleFormModal'
import { VehicleQuickViewModal } from '@/components/admin/VehicleQuickViewModal'
import { VehicleShareModal } from '@/components/admin/VehicleShareModal'
import { AIContentReview } from '@/components/admin/AIContentReview'
import { Sparkles } from 'lucide-react'
import { diasEmEstoque, rotuloDias } from '@/lib/dias-estoque'

const STATUS_MAP: Record<string, string> = {
  ativos: 'disponivel',
  rascunhos: 'rascunho',
  vendidos: 'vendido',
  devolvidos: 'devolvido',
}

export default function AdminEstoque() {
  const { nivel } = usePermissoes()
  const [searchParams, setSearchParams] = useSearchParams()
  const [vehicles, setVehicles] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [activeTab, setActiveTab] = useState('ativos')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [vendendoId, setVendendoId] = useState<string | null>(null)
  const [despublicandoId, setDespublicandoId] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState('recentes')
  const [diasFilter, setDiasFilter] = useState('todos')
  const [combustivelFilter, setCombustivelFilter] = useState('todos')
  const [elegibilidadeFilter, setElegibilidadeFilter] = useState('todos')
  const [page, setPage] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [shareVehicle, setShareVehicle] = useState<any>(null)
  const [quickViewVehicle, setQuickViewVehicle] = useState<any>(null)
  const [loadingQR, setLoadingQR] = useState(false)
  const [showAIReview, setShowAIReview] = useState(false)
  const { toast } = useToast()

  const combustiveis = ['Flex', 'Gasolina', 'Álcool', 'Diesel', 'Híbrido', 'Elétrico']
  const pageSize = 10

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  const loadVehicles = async () => {
    try {
      let query = supabase.from('veiculos').select('*', { count: 'exact' })
      query = query.eq('status', STATUS_MAP[activeTab])
      if (debouncedSearch) {
        // Vírgula e parênteses quebram o filtro .or(); a versão entra porque o nome
        // completo da FIPE (ex.: "Hilux SW4 SRX...") fica nela, não no modelo.
        const termo = debouncedSearch.replace(/[,()]/g, ' ').trim()
        query = query.or(
          `marca.ilike.%${termo}%,modelo.ilike.%${termo}%,versao.ilike.%${termo}%,placa.ilike.%${termo}%`,
        )
      }
      if (combustivelFilter !== 'todos') {
        query = query.eq('combustivel', combustivelFilter)
      }
      if (elegibilidadeFilter === 'elegivel') {
        query = query.eq('elegivel_portais', true)
      } else if (elegibilidadeFilter === 'inelegivel') {
        query = query.eq('elegivel_portais', false)
      }
      if (diasFilter !== 'todos' && activeTab === 'ativos') {
        const dateLimit = new Date()
        dateLimit.setDate(dateLimit.getDate() - parseInt(diasFilter))
        query = query.lte('created_at', dateLimit.toISOString())
      }
      if (sortBy === 'recentes') query = query.order('created_at', { ascending: false })
      if (sortBy === 'antigos') query = query.order('created_at', { ascending: true })
      if (sortBy === 'menor_preco') query = query.order('preco_venda', { ascending: true })
      if (sortBy === 'maior_preco') query = query.order('preco_venda', { ascending: false })
      if (sortBy === 'marca_modelo')
        query = query.order('marca', { ascending: true }).order('modelo', { ascending: true })
      query = query.range(page * pageSize, (page + 1) * pageSize - 1)
      const { data, count, error } = await query
      if (error) throw error
      if (data) setVehicles(data)
      if (count !== null) setTotalCount(count)
    } catch (err: any) {
      if (err?.code === 'PGRST103' || err?.status === 416) {
        setVehicles([])
        setTotalCount(0)
      } else {
        toast({ title: 'Erro ao carregar estoque', variant: 'destructive' })
      }
    }
  }

  useEffect(() => {
    setPage(0)
  }, [debouncedSearch, sortBy, diasFilter, combustivelFilter, elegibilidadeFilter])

  // Abre o cadastro já editando um veículo específico quando vem de outra
  // tela com o veículo já criado (ex.: Avaliação de Veículo, 17/08/2026,
  // que cria o rascunho em `veiculos` e manda pra cá terminar o cadastro).
  useEffect(() => {
    const editar = searchParams.get('editar')
    if (editar) {
      setEditingId(editar)
      setIsModalOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('editar')
      setSearchParams(next, { replace: true })
    }
  }, [])

  useEffect(() => {
    loadVehicles()
  }, [activeTab, debouncedSearch, sortBy, diasFilter, combustivelFilter, elegibilidadeFilter, page])

  const handleDespublicar = async (id: string) => {
    if (
      !confirm(
        'Despublicar este veículo de todas as plataformas onde ele estiver anunciado (Webmotors, NaPista, Mercado Livre)? O veículo continua disponível no seu estoque.',
      )
    )
      return
    setDespublicandoId(id)
    try {
      const resultado = await despublicarDeTodasPlataformas(id)
      if (!resultado.success) {
        toast({
          title: 'Erro ao despublicar',
          description: resultado.message,
          variant: 'destructive',
        })
        return
      }
      const plataformas = Object.entries(resultado.resultados || {})
      if (plataformas.length === 0) {
        toast({ title: 'Nada pra despublicar', description: resultado.message })
        return
      }
      const sucesso = plataformas.filter(([, r]) => r.success).map(([p]) => p)
      const falha = plataformas.filter(([, r]) => !r.success).map(([p]) => p)
      toast({
        title: sucesso.length > 0 ? 'Veículo despublicado' : 'Falha ao despublicar',
        description: [
          sucesso.length > 0 ? `Despublicado: ${sucesso.join(', ')}` : null,
          falha.length > 0 ? `Falhou: ${falha.join(', ')}` : null,
        ]
          .filter(Boolean)
          .join(' — '),
        variant: falha.length > 0 && sucesso.length === 0 ? 'destructive' : undefined,
      })
    } catch (err: any) {
      toast({ title: 'Erro ao despublicar', description: err.message, variant: 'destructive' })
    } finally {
      setDespublicandoId(null)
    }
  }

  const handleDevolver = async (id: string) => {
    if (!confirm('Tem certeza que deseja devolver este veículo ao cliente?')) return
    const { error } = await supabase.from('veiculos').update({ status: 'devolvido' }).eq('id', id)
    if (error) toast({ title: 'Erro ao devolver', variant: 'destructive' })
    else {
      toast({ title: 'Veículo devolvido ao cliente' })
      loadVehicles()
    }
  }

  const handlePublicar = async (id: string) => {
    const { error } = await supabase.from('veiculos').update({ status: 'disponivel' }).eq('id', id)
    if (error) toast({ title: 'Erro ao publicar', variant: 'destructive' })
    else {
      toast({ title: 'Veículo publicado com sucesso!' })
      loadVehicles()
    }
  }

  const handleAtivar = async (id: string) => {
    // exibir_no_site precisa voltar pra true aqui também -- achado ao
    // planejar o Desfazer Venda: esse botão tinha o mesmo bug (mudava status
    // mas nunca religava a visibilidade, então o veículo "ativado" podia
    // continuar invisível no site sem ninguém notar).
    const { error } = await supabase
      .from('veiculos')
      .update({ status: 'disponivel', exibir_no_site: true })
      .eq('id', id)
    if (error) toast({ title: 'Erro ao ativar veículo', variant: 'destructive' })
    else {
      toast({ title: 'Veículo ativado com sucesso!' })
      loadVehicles()
    }
  }

  const handleDesfazerVenda = async (veiculo: any) => {
    const { permitido, diasUteisPassados } = prazoDesfazerVenda(veiculo.data_venda)
    if (!permitido) {
      toast({
        title: 'Prazo de desistência já venceu',
        description: `Já passaram ${diasUteisPassados} dias úteis desde a venda (prazo legal é 7).`,
        variant: 'destructive',
      })
      return
    }
    const motivo = window.prompt('Motivo da desistência (obrigatório):')
    if (!motivo || !motivo.trim()) {
      if (motivo !== null) toast({ title: 'Motivo é obrigatório, operação cancelada' })
      return
    }
    if (
      !confirm(
        'Confirmar que o cliente desistiu da compra? O veículo volta pro estoque ativo e uma publicação nova será pedida nos portais (Webmotors/NaPista/Mercado Livre), com link diferente do anúncio anterior.',
      )
    )
      return

    try {
      const { error: erroVeiculo } = await supabase
        .from('veiculos')
        .update({ status: 'disponivel', exibir_no_site: true })
        .eq('id', veiculo.id)
      if (erroVeiculo) throw erroVeiculo

      const { error: erroMotivo } = await supabase
        .from('desistencias_venda')
        .insert({ veiculo_id: veiculo.id, motivo: motivo.trim() })
      if (erroMotivo) throw erroMotivo

      // O anúncio antigo foi excluído de vez nos 3 portais quando o veículo
      // foi vendido (confirmado com os especialistas de cada integração) --
      // não existe "reabrir", só pedir um anúncio novo, do jeito que o
      // gatilho de cadastro novo já faz.
      if (veiculo.elegivel_portais !== false) {
        await supabase
          .from('estoque_publicacoes')
          .insert({ veiculo_id: veiculo.id, platform: 'webmotors', status: 'pending_create' })
        await supabase
          .from('estoque_publicacoes')
          .insert({ veiculo_id: veiculo.id, platform: 'napista', status: 'pending_create' })

        const { data: mlExistente } = await supabase
          .from('ml_listings')
          .select('id')
          .eq('veiculo_id', veiculo.id)
          .maybeSingle()
        if (mlExistente) {
          await supabase
            .from('ml_listings')
            .update({
              status: 'pending_create',
              ml_item_id: null,
              ml_listing_url: null,
              last_synced_at: null,
            })
            .eq('id', mlExistente.id)
        } else {
          await supabase
            .from('ml_listings')
            .insert({ veiculo_id: veiculo.id, status: 'pending_create' })
        }
      }

      toast({
        title: 'Venda desfeita',
        description:
          'Veículo voltou pro estoque ativo. Se a venda tinha um lead, mude a etapa dele em Leads.',
      })
      loadVehicles()
    } catch (err: any) {
      toast({ title: 'Erro ao desfazer venda', description: err.message, variant: 'destructive' })
    }
  }

  const handleDelete = async (id: string) => {
    // Confere ANTES de perguntar: se houver algo que não pode se perder, nem
    // oferece a exclusão (ver getBloqueiosExclusao em services/veiculos.ts).
    const { data: bloqueios, error: erroBloqueio } = await getBloqueiosExclusao(id)
    if (erroBloqueio) {
      toast({
        title: 'Não foi possível conferir o veículo',
        description: mensagemErroAmigavel(erroBloqueio),
        variant: 'destructive',
      })
      return
    }
    if (bloqueios && bloqueios.length > 0) {
      const lista = bloqueios.map((b) => `${b.quantidade} ${b.motivo}`).join(', ')
      toast({
        title: 'Exclusão bloqueada',
        description: `Este veículo tem: ${lista}. Para tirá-lo do estoque, use "Devolver" ou "Vendido" — assim nada se perde.`,
        variant: 'destructive',
      })
      return
    }

    if (!confirm('Deseja realmente excluir este veículo? Essa ação não pode ser desfeita.')) return
    const { error } = await excluirVeiculo(id)
    if (error) {
      toast({
        title: 'Erro ao excluir',
        description:
          (error as { code?: string }).code === '23503'
            ? 'Este veículo ainda está ligado a outro registro do sistema e não pode ser excluído. Nenhum dado foi apagado — use "Devolver" ou "Vendido".'
            : `${mensagemErroAmigavel(error)} Nenhum dado foi apagado.`,
        variant: 'destructive',
      })
      return
    }
    toast({ title: 'Veículo excluído com sucesso!' })
    loadVehicles()
  }

  const generateMissingQRCodes = async () => {
    setLoadingQR(true)
    try {
      const { data: veiculos } = await supabase
        .from('veiculos')
        .select('id, marca, modelo')
        .is('qrcode_url', null)
      if (!veiculos || veiculos.length === 0) {
        toast({ title: 'Todos os veículos já possuem QR Code.' })
        setLoadingQR(false)
        return
      }
      toast({ title: `Gerando ${veiculos.length} QR Codes...` })
      for (const v of veiculos) {
        const siteUrl = import.meta.env.VITE_SITE_URL || 'https://www.carroeciamotors.com.br'
        const url = `${siteUrl}/estoque/${v.id}`
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}`
        try {
          const res = await fetch(qrUrl)
          const blob = await res.blob()
          const fileName = `${v.id}_qrcode.png`
          const { error: uploadError } = await supabase.storage
            .from('logos-e-imagens')
            .upload(`qrcodes/${fileName}`, blob, { contentType: 'image/png', upsert: true })
          if (!uploadError) {
            const { data: publicUrlData } = supabase.storage
              .from('logos-e-imagens')
              .getPublicUrl(`qrcodes/${fileName}`)
            await supabase
              .from('veiculos')
              .update({ qrcode_url: publicUrlData.publicUrl })
              .eq('id', v.id)
          }
        } catch {
          /* ignore */
        }
      }
      toast({ title: 'QR Codes gerados com sucesso!' })
      loadVehicles()
    } catch (e: any) {
      toast({ title: 'Erro ao gerar QR Codes', description: e.message, variant: 'destructive' })
    } finally {
      setLoadingQR(false)
    }
  }

  const formatCurrency = (val: number) =>
    val ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val) : '-'

  // Conta só dias úteis (seg-sex) entre a venda e agora -- não desconta
  // feriado nacional, só fim de semana. Prazo legal do CDC é 7 dias úteis.
  const diasUteisEntre = (inicio: Date, fim: Date) => {
    let dias = 0
    const cursor = new Date(inicio)
    cursor.setHours(0, 0, 0, 0)
    const limite = new Date(fim)
    limite.setHours(0, 0, 0, 0)
    while (cursor < limite) {
      cursor.setDate(cursor.getDate() + 1)
      const diaSemana = cursor.getDay()
      if (diaSemana !== 0 && diaSemana !== 6) dias++
    }
    return dias
  }

  // data_venda nula = venda registrada antes desse campo existir -- não dá
  // pra checar prazo, então libera o botão em vez de bloquear por engano.
  const prazoDesfazerVenda = (dataVenda: string | null) => {
    if (!dataVenda) return { permitido: true, diasUteisPassados: null as number | null }
    const diasUteisPassados = diasUteisEntre(new Date(dataVenda), new Date())
    return { permitido: diasUteisPassados <= 7, diasUteisPassados }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'disponivel':
        return <Badge className="bg-green-600">Ativo</Badge>
      case 'vendido':
        return <Badge className="bg-slate-500">Vendido</Badge>
      case 'devolvido':
        return <Badge className="bg-amber-500">Devolvido</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 uppercase tracking-tight flex items-center gap-2">
            <Car className="w-6 h-6 text-blue-600" /> Estoque e Integrador
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gerencie seus veículos ativos, vendidos e devolvidos.
          </p>
        </div>
        <div className="flex gap-2">
          {activeTab === 'ativos' && (
            <Button
              variant="outline"
              onClick={generateMissingQRCodes}
              disabled={loadingQR}
              className="hidden sm:flex border-blue-200 text-blue-700 bg-blue-50 hover:bg-blue-100"
            >
              <QrCode className="w-4 h-4 mr-2" /> {loadingQR ? 'Gerando...' : 'Gerar QR Codes'}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => setShowAIReview(true)}
            className="hidden sm:flex border-purple-200 text-purple-700 bg-purple-50 hover:bg-purple-100"
          >
            <Sparkles className="w-4 h-4 mr-2" /> Revisão IA
          </Button>
          <Button
            onClick={() => {
              setEditingId(null)
              setIsModalOpen(true)
            }}
            className="bg-blue-600 hover:bg-blue-700"
          >
            <Plus className="w-4 h-4 mr-2" /> Novo Veículo
          </Button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-4 mb-6 flex flex-wrap gap-4 items-center justify-between">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Buscar placa, marca ou modelo..."
            className="pl-9 bg-slate-50"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-4">
          <Select value={combustivelFilter} onValueChange={setCombustivelFilter}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Combustível" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {combustiveis.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {activeTab === 'ativos' && (
            <Select value={diasFilter} onValueChange={setDiasFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Tempo Estoque" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="30">+ de 30 dias</SelectItem>
                <SelectItem value="60">+ de 60 dias</SelectItem>
                <SelectItem value="90">+ de 90 dias</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Ordem" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recentes">Mais Recentes</SelectItem>
              <SelectItem value="antigos">Mais Antigos</SelectItem>
              <SelectItem value="menor_preco">Menor Preço</SelectItem>
              <SelectItem value="maior_preco">Maior Preço</SelectItem>
              <SelectItem value="marca_modelo">Marca + Modelo</SelectItem>
            </SelectContent>
          </Select>
          <Select value={elegibilidadeFilter} onValueChange={setElegibilidadeFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Elegibilidade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas</SelectItem>
              <SelectItem value="elegivel">Elegíveis</SelectItem>
              <SelectItem value="inelegivel">Inelegíveis</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          setActiveTab(v)
          setPage(0)
        }}
      >
        <TabsList className="bg-white border rounded-t-xl w-full justify-start px-4 gap-2">
          <TabsTrigger value="ativos">Ativos</TabsTrigger>
          <TabsTrigger value="rascunhos">Rascunhos</TabsTrigger>
          <TabsTrigger value="vendidos">Vendidos</TabsTrigger>
          <TabsTrigger value="devolvidos">Devolvidos</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Celular (15/12/2026): a mesma tabela vira um cartão por veículo (foto à
          esquerda, dados à direita, ações embaixo), sem rolar para o lado. */}
      <div className="bg-white rounded-b-xl shadow-sm border border-t-0 overflow-hidden">
        <Table className="max-md:block">
          <TableHeader className="bg-slate-50 max-md:hidden">
            <TableRow>
              <TableHead className="w-16">FOTO</TableHead>
              <TableHead>VEÍCULO</TableHead>
              <TableHead>DADOS</TableHead>
              <TableHead>MÉTRICAS</TableHead>
              <TableHead>PORTAIS</TableHead>
              <TableHead className="text-right">AÇÕES</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {vehicles.map((v) => {
              // 27/11/2026 (pedido da Adriana): sem as etiquetas "Encalhado" e "Poucas Visualizações";
              // a linha mostra só os dias ("N dias").
              const dias = diasEmEstoque(v)
              return (
                <TableRow
                  key={v.id}
                  className="hover:bg-slate-50/50 max-md:grid max-md:grid-cols-[4rem_1fr] max-md:gap-x-3 max-md:p-3 [&>td]:max-md:p-0 [&>td]:max-md:col-start-2"
                >
                  <TableCell className="max-md:!col-start-1 max-md:row-span-4">
                    <div className="w-16 h-12 bg-slate-100 rounded-md border overflow-hidden">
                      {v.fotos?.[0] ? (
                        <img src={v.fotos[0]} className="w-full h-full object-cover" />
                      ) : (
                        <Car className="w-6 h-6 m-auto mt-3 text-slate-300" />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
                      <p className="font-bold text-slate-800">
                        {v.marca} {v.modelo} {v.versao}
                      </p>
                      {getStatusBadge(v.status)}
                      {v.is_consignado && (
                        <Badge className="bg-purple-600 text-[9px]">Consig.</Badge>
                      )}
                      {(v as any).em_preparacao && (
                        <Badge className="bg-amber-500 text-[9px]">Prep.</Badge>
                      )}{' '}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {v.placa || 'SEM PLACA'} • {v.ano_fabricacao} • {v.cor}
                    </div>
                  </TableCell>
                  <TableCell>
                    <p className="font-bold text-green-700">{formatCurrency(v.preco_venda)}</p>
                    <p
                      className="text-[10px] text-slate-400"
                      title={
                        v.status === 'vendido'
                          ? dias === null
                            ? 'Venda sem data registrada: não dá para saber em quantos dias vendeu'
                            : 'Dias da entrada no estoque até a venda'
                          : v.status === 'devolvido'
                            ? dias === null
                              ? 'Devolução sem data registrada (anterior a 27/11/2026)'
                              : 'Dias da entrada no estoque até a devolução'
                            : 'Dias desde a entrada no estoque (recomeça do zero se o carro voltou)'
                      }
                    >
                      <span className="font-bold text-slate-600">{rotuloDias(v.status, dias)}</span>
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1" title="Visualizações no Site">
                        <Eye className="w-3 h-3" /> {v.visualizacoes_site || 0}
                      </span>
                      <span className="flex items-center gap-1" title="Cliques no WhatsApp">
                        <MessageCircle className="w-3 h-3" /> {v.cliques_whatsapp || 0}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1 max-w-[120px]">
                      {v.publicado_webmotors && (
                        <Badge
                          variant="secondary"
                          className="text-[9px] px-1 bg-red-50 text-red-700"
                        >
                          WM
                        </Badge>
                      )}
                      {v.publicado_icarros && (
                        <Badge
                          variant="secondary"
                          className="text-[9px] px-1 bg-orange-50 text-orange-700"
                        >
                          IC
                        </Badge>
                      )}
                      {v.publicado_mercadolivre && (
                        <Badge
                          variant="secondary"
                          className="text-[9px] px-1 bg-yellow-50 text-yellow-700"
                        >
                          ML
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right max-md:!col-start-1 max-md:col-span-2 max-md:mt-2 max-md:border-t max-md:pt-1">
                    <div className="flex justify-end max-md:justify-between gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setQuickViewVehicle(v)}
                        className="text-slate-600"
                        title="Consultar/Visualizar"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingId(v.id)
                          setIsModalOpen(true)
                        }}
                        className="text-blue-600"
                        title="Editar Veículo"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      {activeTab === 'ativos' && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setShareVehicle(v)}
                            className="text-pink-600"
                            title="Compartilhar"
                          >
                            <Share2 className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setVendendoId(v.id)}
                            className="text-green-600 hover:bg-green-50"
                            title="Marcar como Vendido"
                          >
                            <CheckCircle className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDevolver(v.id)}
                            className="text-amber-600 hover:bg-amber-50"
                            title="Devolver ao Cliente"
                          >
                            <Undo2 className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDespublicar(v.id)}
                            disabled={despublicandoId === v.id}
                            className="text-slate-600 hover:bg-slate-100"
                            title="Despublicar de todas as plataformas"
                          >
                            {despublicandoId === v.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </Button>
                        </>
                      )}
                      {activeTab === 'rascunhos' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handlePublicar(v.id)}
                          className="text-green-600 hover:bg-green-50"
                          title="Publicar Veículo"
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                      )}
                      {activeTab === 'vendidos' &&
                        (() => {
                          const { permitido, diasUteisPassados } = prazoDesfazerVenda(v.data_venda)
                          const titulo = !v.data_venda
                            ? 'Desfazer Venda (venda antiga, sem data registrada)'
                            : permitido
                              ? `Desfazer Venda (${diasUteisPassados}/7 dias úteis)`
                              : `Prazo de 7 dias úteis já venceu (${diasUteisPassados} dias úteis)`
                          return (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDesfazerVenda(v)}
                              disabled={!permitido}
                              className="text-amber-600 hover:bg-amber-50 disabled:opacity-30"
                              title={titulo}
                            >
                              <RotateCcw className="w-4 h-4" />
                            </Button>
                          )
                        })()}
                      {activeTab === 'devolvidos' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleAtivar(v.id)}
                          className="text-green-600 hover:bg-green-50"
                          title="Ativar Veículo"
                        >
                          <Power className="w-4 h-4" />
                        </Button>
                      )}
                      {nivel === 'admin_master' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(v.id)}
                          className="text-red-600 hover:bg-red-50"
                          title="Excluir Veículo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {vehicles.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-slate-400">
                  Nenhum veículo encontrado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {totalCount > pageSize && (
          <div className="p-4 border-t flex items-center justify-between bg-slate-50">
            <span className="text-sm text-slate-500">
              Mostrando {page * pageSize + 1} a {Math.min((page + 1) * pageSize, totalCount)} de{' '}
              {totalCount} veículos
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => p + 1)}
                disabled={(page + 1) * pageSize >= totalCount}
              >
                Próxima
              </Button>
            </div>
          </div>
        )}
      </div>

      <VendaFechadaModal
        veiculoId={vendendoId}
        onCancel={() => setVendendoId(null)}
        onConcluido={() => {
          setVendendoId(null)
          loadVehicles()
        }}
      />
      <VehicleShareModal
        vehicle={shareVehicle}
        open={!!shareVehicle}
        onOpenChange={(open) => {
          if (!open) setShareVehicle(null)
        }}
      />
      <VehicleQuickViewModal
        vehicle={quickViewVehicle}
        open={!!quickViewVehicle}
        onOpenChange={(open) => {
          if (!open) setQuickViewVehicle(null)
        }}
      />
      {isModalOpen && (
        <VehicleFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          vehicleId={editingId}
          onSuccess={loadVehicles}
        />
      )}
      <AIContentReview open={showAIReview} onOpenChange={setShowAIReview} />
    </div>
  )
}
