import { useState, useEffect, useMemo, useRef } from 'react'
import { pushAtivoNesteAparelho } from '@/services/push-avisos'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Label } from '@/components/ui/label'
import {
  Search,
  Target,
  Kanban,
  List,
  SlidersHorizontal,
  Tags,
  Maximize2,
  Minimize2,
  CheckSquare,
  RefreshCw,
  Upload,
  Plus,
} from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/use-auth'
import { usePermissoes } from '@/hooks/use-permissoes'
import { useCrmTheme } from '@/hooks/use-crm-theme'
import { KanbanBoard } from '@/components/admin/leads/KanbanBoard'
import { GerenciarTagsDialog } from '@/components/admin/leads/GerenciarTagsDialog'
import { useLeadTags } from '@/hooks/use-lead-tags'
import { useUltimasMensagens } from '@/hooks/use-ultimas-mensagens'
import { temMensagemNova } from '@/lib/lead-nao-lida'
import { BarraSelecao } from '@/components/admin/leads/BarraSelecao'
import { LeadsTabela } from '@/components/admin/leads/LeadsTabela'
import { TemaToggle } from '@/components/admin/leads/TemaToggle'
import { ConversationPanel } from '@/components/admin/leads/ConversationPanel'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { MotivoPerdaModal } from '@/components/admin/leads/MotivoPerdaModal'
import { VendaFechadaModal } from '@/components/admin/leads/VendaFechadaModal'
import { AgendamentoManualModal } from '@/components/admin/leads/AgendamentoManualModal'
import { NovoLeadDialog } from '@/components/admin/leads/NovoLeadDialog'
import { ImportarLeadsDialog } from '@/components/admin/leads/ImportarLeadsDialog'
import { LeadManagementPanel } from '@/components/admin/leads/LeadManagementPanel'
import { getOriginIcon } from '@/lib/lead-origin'
import { getCanalBadge } from '@/lib/lead-canal'
import { etapaDoLead } from '@/lib/lead-etapas'
import { buscarTodasAsPaginas } from '@/services/leads'
import { buscarLeadPorId } from '@/services/nova-conversa'
import { mensagemErroAmigavel } from '@/lib/friendly-error'

// Agrupa valores de `tipo` por significado — 'compra' (ML/site) e 'comprador'
// (Clara) representam a mesma coisa com nomes diferentes por origem (ver
// docs/leads-e-sdr.md). 'interesse' é valor legado, mesmo sentido.
const TIPO_FILTROS: Record<string, string[]> = {
  comprar: ['compra', 'comprador', 'interesse'],
  vendedor: ['vendedor'],
  troca: ['troca'],
  consignacao: ['consignacao'],
  financiamento: ['financiamento'],
  seguro_auto: ['seguro_auto'],
  consorcio: ['consorcio'],
}

// Botão que ainda não tem função: aparece (como no Skalo), desligado e com a dica "Em breve".
// O <span> leva o title porque botão desabilitado não mostra dica em todos os navegadores.
function BotaoEmBreve({
  icone,
  children,
  dica,
}: {
  icone: React.ReactNode
  children: React.ReactNode
  dica: string
}) {
  return (
    <span title={`Em breve — ${dica}`}>
      <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled>
        {icone}
        <span className="hidden xl:inline">{children}</span>
      </Button>
    </span>
  )
}

export default function AdminLeads() {
  const { toast } = useToast()
  const { user } = useAuth()
  const { nivel, podeAtribuir } = usePermissoes()
  const { tema, alternar: alternarTema } = useCrmTheme()

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('kanban')
  const isMobile = useIsMobile()
  const [dadosAbertos, setDadosAbertos] = useState(false)
  const [leads, setLeads] = useState<any[]>([])
  const [selectedLead, setSelectedLead] = useState<any>(null)
  const [search, setSearch] = useState('')
  const [tipoFilter, setTipoFilter] = useState('todos')
  // Filtros locais (09/12/2026): aplicados sobre os leads já carregados.
  const [vendedorFilter, setVendedorFilter] = useState('todos')
  const [canalFilter, setCanalFilter] = useState('todos')
  const [temperaturaFilter, setTemperaturaFilter] = useState('todas')
  const [tagFilter, setTagFilter] = useState('todas')
  const [tagsAberto, setTagsAberto] = useState(false)
  const [selecionando, setSelecionando] = useState(false)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const ultimaPorLead = useUltimasMensagens()
  const {
    tags,
    tagsPorLead,
    disponivel: tagsDisponiveis,
    recarregar: recarregarTags,
  } = useLeadTags()
  // 08/12/2026 (pedido da Adriana): esconde SÓ os perdidos; desligado por padrão.
  const [ocultarPerdidos, setOcultarPerdidos] = useState(false)
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)
  // "Focar pipeline": o funil ocupa a tela toda (como no Skalo). Esc sai.
  const [focado, setFocado] = useState(false)
  const [novoLeadAberto, setNovoLeadAberto] = useState(false)
  const [importarAberto, setImportarAberto] = useState(false)
  const [etapaNovoLead, setEtapaNovoLead] = useState<string | undefined>(undefined)

  const [usuariosMap, setUsuariosMap] = useState<Record<string, string>>({})
  const [veiculosMap, setVeiculosMap] = useState<Record<string, any>>({})
  const [agendamentosMap, setAgendamentosMap] = useState<Record<string, any>>({})

  const [leadIdPendenteMotivo, setLeadIdPendenteMotivo] = useState<string | null>(null)
  const [leadIdPendenteVenda, setLeadIdPendenteVenda] = useState<string | null>(null)
  const leadDaVenda = leads.find((l) => l.id === leadIdPendenteVenda)
  // Lead arrastado para "Agendamentos" esperando os dados do agendamento (16/12/2026).
  const [leadIdPendenteAgendamento, setLeadIdPendenteAgendamento] = useState<string | null>(null)

  // Link vindo do Conversador ("Abrir no pipeline"): /admin/crm?lead_id=<id> já abre o lead.
  // Roda uma vez só, depois que os leads carregam.
  const [searchParams] = useSearchParams()
  const leadIdDoLink = searchParams.get('lead_id')
  const linkJaAplicado = useRef(false)
  useEffect(() => {
    if (!leadIdDoLink || linkJaAplicado.current || leads.length === 0) return
    linkJaAplicado.current = true
    const doLink = leads.find((l) => l.id === leadIdDoLink)
    if (doLink) setSelectedLead(doLink)
  }, [leadIdDoLink, leads])

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission()
      }
    }
  }, [])

  useEffect(() => {
    if (!focado) return
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocado(false)
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [focado])

  const playNotificationSound = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
      const osc = ctx.createOscillator()
      const gainNode = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, ctx.currentTime) // A5
      gainNode.gain.setValueAtTime(0.1, ctx.currentTime)
      osc.connect(gainNode)
      gainNode.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.15)
    } catch (e) {
      console.warn('Audio play failed', e)
    }
  }

  useEffect(() => {
    loadInitialData()

    const leadsChannel = supabase
      .channel('leads_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          playNotificationSound()
          toast({ title: 'Novo lead recebido!', description: payload.new.nome, variant: 'default' })
          // Aviso do sistema (fica guardado na central de notificações do Windows/Mac): sem nome
          // nem veículo do cliente (LGPD, 13/12/2026). Se o push já está ligado neste aparelho, ele
          // é quem avisa — não repete aqui.
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted' &&
            !pushAtivoNesteAparelho()
          ) {
            try {
              new Notification('Novo lead recebido', {
                body: 'Abra a tela de Leads para ver os detalhes.',
              })
            } catch {
              // iPhone e alguns navegadores não aceitam aviso direto da página: o toast acima já avisa
            }
          }
          // O lead cadastrado nesta tela já entrou na lista: não repetir o cartão.
          setLeads((prev) => [payload.new, ...prev.filter((l) => l.id !== payload.new.id)])
        } else if (payload.eventType === 'UPDATE') {
          setLeads((prev) => prev.map((l) => (l.id === payload.new.id ? payload.new : l)))
          setSelectedLead((curr) => (curr?.id === payload.new.id ? payload.new : curr))
        } else if (payload.eventType === 'DELETE') {
          setLeads((prev) => prev.filter((l) => l.id !== payload.old.id))
          setSelectedLead((curr) => (curr?.id === payload.old.id ? null : curr))
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(leadsChannel)
    }
  }, [])

  // silencioso = true no botão "Atualizar": recarrega sem trocar a tela por "Carregando".
  // Ao voltar da ficha para o quadro, as tags marcadas lá precisam aparecer nos cards.
  useEffect(() => {
    if (!selectedLead) recarregarTags()
  }, [selectedLead, recarregarTags])

  const loadInitialData = async (silencioso = false) => {
    try {
      if (!silencioso) setLoading(true)
      const [{ data: usersData }, { data: veicsData }, { data: agsData }] = await Promise.all([
        supabase.from('usuarios').select('id, nome'),
        supabase.from('veiculos').select('*'),
        // Pra badge de "Agendamento" + "Atrasado" no card do Kanban — pega
        // todos e mantém só o mais recente por lead no map abaixo (a lista
        // já vem ordenada, então o último visto por lead_id vence).
        supabase
          .from('agendamentos_visita')
          .select('lead_id, data_hora, status')
          .order('data_hora', { ascending: true }),
      ])

      if (usersData) {
        const uMap: Record<string, string> = {}
        usersData.forEach((u) => (uMap[u.id] = u.nome))
        setUsuariosMap(uMap)
      }

      if (veicsData) {
        const vMap: Record<string, any> = {}
        veicsData.forEach((v) => (vMap[v.id] = v))
        setVeiculosMap(vMap)
      }

      if (agsData) {
        const aMap: Record<string, any> = {}
        agsData.forEach((a) => {
          aMap[a.lead_id] = a
        })
        setAgendamentosMap(aMap)
      }

      await loadLeads()
    } catch (err: any) {
      toast({ title: 'Erro ao carregar', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const loadLeads = async () => {
    const montar = () => {
      let query = supabase
        .from('leads')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id')
      if (search)
        query = query.or(
          `nome.ilike.%${search}%,carro_modelo.ilike.%${search}%,telefone.ilike.%${search}%,email.ilike.%${search}%`,
        )
      if (tipoFilter !== 'todos') query = query.in('tipo', TIPO_FILTROS[tipoFilter] || [tipoFilter])
      return query
    }
    const { data } = await buscarTodasAsPaginas<any>(montar)
    if (data) setLeads(data)
  }

  const atualizarPipeline = async () => {
    setAtualizando(true)
    await loadInitialData(true)
    setAtualizando(false)
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads()
    }, 500)
    return () => clearTimeout(timer)
  }, [search, tipoFilter])

  const abrirLeadPorId = async (id: string) => {
    const { data, error } = await buscarLeadPorId(id)
    if (data) setSelectedLead(data)
    else
      toast({
        title: 'Não foi possível abrir o lead',
        description: error
          ? mensagemErroAmigavel(error)
          : 'Ele não está mais disponível para você.',
        variant: 'destructive',
      })
  }

  const updateLeadField = async (field: string, value: any) => {
    setSelectedLead((prev: any) => ({ ...prev, [field]: value }))
    await supabase
      .from('leads')
      .update({ [field]: value })
      .eq('id', selectedLead.id)
  }

  const handleDeleteLead = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este lead permanentemente?')) return
    try {
      await supabase.from('leads').delete().eq('id', id)
      toast({ title: 'Lead excluído' })
      if (selectedLead?.id === id) setSelectedLead(null)
    } catch (err: any) {
      toast({ title: 'Erro ao excluir', description: err.message, variant: 'destructive' })
    }
  }

  // Opções do filtro de canal: só os canais que existem nos leads carregados.
  const canaisDisponiveis = useMemo(() => {
    const rotulos = new Set<string>()
    leads.forEach((l) => rotulos.add(getCanalBadge(l.origem, l.source).label))
    return Array.from(rotulos).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [leads])

  // Leads cuja última mensagem é do cliente e ainda não foi vista por um humano.
  const mensagemNova = useMemo(
    () => new Set(leads.filter((l) => temMensagemNova(l, ultimaPorLead[l.id])).map((l) => l.id)),
    [leads, ultimaPorLead],
  )

  const alternarSelecao = (id: string) =>
    setSelecionados((prev) => {
      const novo = new Set(prev)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })

  const sairDaSelecao = () => {
    setSelecionando(false)
    setSelecionados(new Set())
  }

  // 10/12/2026: operador abre direto na "Minha fila" (só os leads dele). Uma vez só, para não
  // brigar com o filtro que a pessoa escolher depois.
  const filaMinhaAplicada = useRef(false)
  useEffect(() => {
    if (filaMinhaAplicada.current || nivel !== 'operador' || !user?.id) return
    filaMinhaAplicada.current = true
    setVendedorFilter(user.id)
  }, [nivel, user?.id])

  // Fila "Sem dono" (gerente e admin): leads ainda ativos que ninguém recebeu.
  const semDonoAtivos = useMemo(
    () =>
      leads.filter((l) => !l.responsavel_id && l.status !== 'fechado' && l.status !== 'perdido')
        .length,
    [leads],
  )

  const vendedoresDisponiveis = useMemo(
    () =>
      Object.entries(usuariosMap)
        .map(([id, nome]) => ({ id, nome }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [usuariosMap],
  )

  const leadsVisiveis = useMemo(
    () =>
      leads.filter((l) => {
        if (ocultarPerdidos && l.status === 'perdido') return false
        if (vendedorFilter === 'sem' && l.responsavel_id) return false
        if (vendedorFilter !== 'todos' && vendedorFilter !== 'sem') {
          if (l.responsavel_id !== vendedorFilter) return false
        }
        if (canalFilter !== 'todos' && getCanalBadge(l.origem, l.source).label !== canalFilter)
          return false
        if (temperaturaFilter !== 'todas' && l.temperatura !== temperaturaFilter) return false
        if (tagFilter !== 'todas' && !(tagsPorLead[l.id] ?? []).some((t) => t.id === tagFilter))
          return false
        return true
      }),
    [
      leads,
      ocultarPerdidos,
      vendedorFilter,
      canalFilter,
      temperaturaFilter,
      tagFilter,
      tagsPorLead,
    ],
  )

  // 18/12/2026 (pedido da Dryka): no Kanban, quem conversou por último fica no topo da coluna,
  // igual ao Conversador. Antes a ordem era a data de criação do lead e, com 30 cards por coluna,
  // conversas recentes de leads antigos ficavam escondidas atrás do "Carregar mais" (sobretudo em
  // Perdido). Lead sem mensagem usa a data de criação. A tabela continua por data de criação.
  const leadsKanban = useMemo(() => {
    const quando = (l: any) => {
      const t = new Date(ultimaPorLead[l.id]?.em ?? l.created_at).getTime()
      return Number.isNaN(t) ? 0 : t
    }
    return [...leadsVisiveis].sort((a, b) => quando(b) - quando(a))
  }, [leadsVisiveis, ultimaPorLead])

  // Quantos filtros do quadro "Filtros" estão ligados (para o número no botão).
  const filtrosAtivos =
    (tipoFilter !== 'todos' ? 1 : 0) +
    (vendedorFilter !== 'todos' ? 1 : 0) +
    (canalFilter !== 'todos' ? 1 : 0) +
    (temperaturaFilter !== 'todas' ? 1 : 0) +
    (tagFilter !== 'todas' ? 1 : 0) +
    (ocultarPerdidos ? 1 : 0)

  const limparFiltros = () => {
    setTipoFilter('todos')
    setTagFilter('todas')
    setVendedorFilter('todos')
    setCanalFilter('todos')
    setTemperaturaFilter('todas')
    setOcultarPerdidos(false)
  }

  if (loading)
    return <div className="flex h-full items-center justify-center">Carregando CRM...</div>

  return (
    <div
      className={cn(
        'flex flex-col w-full overflow-hidden bg-card text-foreground relative',
        focado ? 'fixed inset-0 z-[60] h-[100dvh]' : 'h-full',
      )}
    >
      <div
        className={cn(
          'px-4 pt-3 pb-2 bg-card justify-between items-center z-10 shrink-0',
          // Celular com um lead aberto: o chat precisa da tela toda.
          selectedLead ? 'hidden md:flex' : 'flex',
        )}
      >
        <div className="min-w-0">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Target className="w-5 h-5 text-blue-600" /> Super Gestor de Leads
          </h2>
          <p className="text-xs text-muted-foreground">
            {leadsVisiveis.length} {leadsVisiveis.length === 1 ? 'lead' : 'leads'} no funil
          </p>
        </div>
        <TemaToggle tema={tema} onAlternar={alternarTema} />
      </div>

      <div
        className={cn(
          'px-4 pb-3 border-b bg-card flex-wrap items-center gap-2 shadow-sm z-10 shrink-0',
          selectedLead ? 'hidden md:flex' : 'flex',
        )}
      >
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, telefone ou email"
            className="pl-9 h-8 text-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center border rounded-md p-1 bg-muted">
          <Button
            variant={viewMode === 'kanban' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 px-2 gap-1"
            onClick={() => {
              setViewMode('kanban')
              setSelectedLead(null)
            }}
          >
            <Kanban className="w-4 h-4" /> <span className="hidden lg:inline text-xs">Kanban</span>
          </Button>
          <Button
            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 px-2 gap-1"
            onClick={() => {
              setViewMode('list')
              setSelectedLead(null)
            }}
          >
            <List className="w-4 h-4" /> <span className="hidden lg:inline text-xs">Lista</span>
          </Button>
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 gap-1.5">
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden xl:inline">Filtros</span>
              {filtrosAtivos > 0 && (
                <Badge className="h-4 px-1.5 text-[10px] bg-blue-600 text-white">
                  {filtrosAtivos}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Tipo do lead</Label>
              <Select value={tipoFilter} onValueChange={setTipoFilter}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os tipos</SelectItem>
                  <SelectItem value="comprar">Quer comprar</SelectItem>
                  <SelectItem value="vendedor">Quer vender</SelectItem>
                  <SelectItem value="troca">Quer trocar</SelectItem>
                  <SelectItem value="consignacao">Quer consignar</SelectItem>
                  <SelectItem value="financiamento">Quer financiar</SelectItem>
                  <SelectItem value="seguro_auto">Seguro auto (Gabriel)</SelectItem>
                  <SelectItem value="consorcio">Consórcio (Adriana)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Vendedor</Label>
              <Select value={vendedorFilter} onValueChange={setVendedorFilter}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Vendedor" />
                </SelectTrigger>
                <SelectContent>
                  {podeAtribuir ? (
                    <>
                      <SelectItem value="todos">Todos os vendedores</SelectItem>
                      <SelectItem value="sem">Sem dono ({semDonoAtivos} ativos)</SelectItem>
                      {vendedoresDisponiveis.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.nome}
                        </SelectItem>
                      ))}
                    </>
                  ) : (
                    <SelectItem value={user?.id ?? 'todos'}>Minha fila</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Canal de origem</Label>
              <Select value={canalFilter} onValueChange={setCanalFilter}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Canal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os canais</SelectItem>
                  {canaisDisponiveis.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Temperatura</Label>
              <Select value={temperaturaFilter} onValueChange={setTemperaturaFilter}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Temperatura" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas</SelectItem>
                  <SelectItem value="quente">Quente</SelectItem>
                  <SelectItem value="morno">Morno</SelectItem>
                  <SelectItem value="frio">Frio</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {tagsDisponiveis && tags.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs">Tag</Label>
                <Select value={tagFilter} onValueChange={setTagFilter}>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Tag" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas</SelectItem>
                    {tags.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
              <Switch checked={ocultarPerdidos} onCheckedChange={setOcultarPerdidos} />
              Ocultar perdidos
            </label>
            {filtrosAtivos > 0 && (
              <Button variant="ghost" size="sm" className="w-full" onClick={limparFiltros}>
                Limpar filtros
              </Button>
            )}
          </PopoverContent>
        </Popover>

        {tagsDisponiveis ? (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            onClick={() => setTagsAberto(true)}
          >
            <Tags className="w-4 h-4" />
            Gerenciar Tags
          </Button>
        ) : (
          <BotaoEmBreve
            icone={<Tags className="w-4 h-4" />}
            dica="o recurso de tags ainda não foi ativado no banco."
          >
            Gerenciar Tags
          </BotaoEmBreve>
        )}

        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 hidden md:inline-flex"
          onClick={() => setFocado((v) => !v)}
          title={focado ? 'Sair do foco (Esc)' : 'Mostrar só o funil, em tela cheia'}
        >
          {focado ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          <span className="hidden xl:inline">{focado ? 'Sair do foco' : 'Focar pipeline'}</span>
        </Button>

        <Button
          variant={selecionando ? 'default' : 'outline'}
          size="sm"
          className="h-8 gap-1.5"
          onClick={() => (selecionando ? sairDaSelecao() : setSelecionando(true))}
        >
          <CheckSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Selecionar</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5"
          onClick={atualizarPipeline}
          disabled={atualizando}
          title="Recarregar os leads"
        >
          <RefreshCw className={cn('w-4 h-4', atualizando && 'animate-spin')} />
          <span className="hidden xl:inline">Atualizar</span>
        </Button>

        {podeAtribuir && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 hidden md:inline-flex"
            onClick={() => setImportarAberto(true)}
            title="Importar leads de uma planilha (CSV)"
          >
            <Upload className="w-4 h-4" />
            Importar
          </Button>
        )}

        <Button
          size="sm"
          className="h-8 gap-1.5 ml-auto bg-blue-600 hover:bg-blue-700 text-white"
          onClick={() => {
            setEtapaNovoLead(undefined)
            setNovoLeadAberto(true)
          }}
        >
          <Plus className="w-4 h-4" /> Novo Lead
        </Button>
      </div>

      <ImportarLeadsDialog
        open={importarAberto}
        onOpenChange={setImportarAberto}
        onImportado={loadLeads}
      />

      <NovoLeadDialog
        open={novoLeadAberto}
        onOpenChange={setNovoLeadAberto}
        etapaInicial={etapaNovoLead}
        vendedores={vendedoresDisponiveis}
        veiculosMap={veiculosMap}
        onAbrirLead={abrirLeadPorId}
        onCriado={(novo, etapa) => {
          setLeads((prev) => [novo, ...prev.filter((l) => l.id !== novo.id)])
          // Agendamento, venda e perda pedem os dados delas; cancelar deixa o lead na etapa "Lead".
          if (etapa === 'agendamento') setLeadIdPendenteAgendamento(novo.id)
          else if (etapa === 'fechado') setLeadIdPendenteVenda(novo.id)
          else if (etapa === 'perdido') setLeadIdPendenteMotivo(novo.id)
          else setSelectedLead(novo)
        }}
      />

      <MotivoPerdaModal
        open={!!leadIdPendenteMotivo}
        onCancel={() => setLeadIdPendenteMotivo(null)}
        onConfirm={async (motivo) => {
          const leadId = leadIdPendenteMotivo
          if (!leadId) return
          setLeads((prev) =>
            prev.map((l) =>
              l.id === leadId ? { ...l, status: 'perdido', motivo_perda: motivo } : l,
            ),
          )
          await supabase
            .from('leads')
            .update({ status: 'perdido', motivo_perda: motivo })
            .eq('id', leadId)
          setLeadIdPendenteMotivo(null)
        }}
      />

      <VendaFechadaModal
        leadId={leadIdPendenteVenda}
        veiculoSugeridoId={leadDaVenda?.veiculo_id || leadDaVenda?.veiculo_interesse_id}
        onCancel={() => setLeadIdPendenteVenda(null)}
        onConcluido={(veiculoId) => {
          const leadId = leadIdPendenteVenda
          setLeads((prev) =>
            prev.map((l) =>
              l.id === leadId
                ? { ...l, status: 'fechado', ...(veiculoId ? { veiculo_id: veiculoId } : {}) }
                : l,
            ),
          )
          setLeadIdPendenteVenda(null)
        }}
      />

      <AgendamentoManualModal
        lead={leads.find((l) => l.id === leadIdPendenteAgendamento) ?? null}
        veiculosMap={veiculosMap}
        onCancel={() => setLeadIdPendenteAgendamento(null)}
        onConcluido={async (agendamento) => {
          const leadId = leadIdPendenteAgendamento
          if (!leadId) return
          setLeads((prev) =>
            prev.map((l) => (l.id === leadId ? { ...l, status: 'agendamento' } : l)),
          )
          if (agendamento) {
            // O modal já gravou o agendamento e a etapa; só atualiza o selo do card.
            setAgendamentosMap((prev) => ({
              ...prev,
              [leadId]: { lead_id: leadId, ...agendamento },
            }))
          } else {
            // "Só mover o card": o lead já tinha agendamento ativo.
            await supabase.from('leads').update({ status: 'agendamento' }).eq('id', leadId)
          }
          setLeadIdPendenteAgendamento(null)
        }}
      />

      {selecionando && !selectedLead && (
        <BarraSelecao
          ids={[...selecionados]}
          vendedores={vendedoresDisponiveis}
          tags={tags}
          onCancelar={sairDaSelecao}
          onConcluido={() => {
            sairDaSelecao()
            loadInitialData(true)
            recarregarTags()
          }}
        />
      )}

      <div className="flex-1 overflow-hidden flex relative w-full">
        {!selectedLead && viewMode === 'kanban' && (
          <KanbanBoard
            leads={leadsKanban}
            ocultarPerdidos={ocultarPerdidos}
            tagsPorLead={tagsPorLead}
            mensagemNova={mensagemNova}
            selecionando={selecionando}
            selecionados={selecionados}
            onAlternarSelecao={alternarSelecao}
            veiculosMap={veiculosMap}
            usuariosMap={usuariosMap}
            agendamentosMap={agendamentosMap}
            onNovoLead={(etapa: string) => {
              setEtapaNovoLead(etapa)
              setNovoLeadAberto(true)
            }}
            onStatusChange={async (leadId: string, status: string) => {
              // "Perdido" pede o motivo antes de aplicar (pedido da Adriana,
              // 15/09/2026) -- ver MotivoPerdaModal. Cancelar não move o card.
              if (status === 'perdido') {
                setLeadIdPendenteMotivo(leadId)
                return
              }
              // "Agendamentos" pede os dados combinados com o cliente (16/12/2026);
              // o modal grava. Cancelar não move o card.
              if (status === 'agendamento') {
                if (leads.find((l) => l.id === leadId)?.status !== 'agendamento') {
                  setLeadIdPendenteAgendamento(leadId)
                }
                return
              }
              // "Venda fechada" pede o carro vendido (15/12/2026); o modal grava.
              if (status === 'fechado') {
                if (leads.find((l) => l.id === leadId)?.status !== 'fechado') {
                  setLeadIdPendenteVenda(leadId)
                }
                return
              }
              setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)))
              await supabase.from('leads').update({ status }).eq('id', leadId)
            }}
            onSelectLead={(l: any) => setSelectedLead(l)}
            selectedLeadId={undefined}
          />
        )}

        {!selectedLead && viewMode === 'list' && (
          <LeadsTabela
            leads={leadsVisiveis}
            usuariosMap={usuariosMap}
            veiculosMap={veiculosMap}
            tagsPorLead={tagsPorLead}
            mensagemNova={mensagemNova}
            selecionando={selecionando}
            selecionados={selecionados}
            onAlternarSelecao={alternarSelecao}
            onSelectLead={(l: any) => setSelectedLead(l)}
          />
        )}

        {selectedLead && (
          <>
            {/* COLUMN 1: Lead Inbox (20%) */}
            <div className="hidden md:flex w-[20%] min-w-[260px] max-w-[320px] border-r flex-col bg-muted/40 shrink-0 h-full">
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-2">
                  {leadsVisiveis.map((lead) => (
                    <div
                      key={lead.id}
                      onClick={() => setSelectedLead(lead)}
                      className={cn(
                        'p-3 rounded-lg cursor-pointer border transition-all',
                        selectedLead?.id === lead.id
                          ? 'bg-blue-50 border-blue-300 dark:bg-blue-950/40 dark:border-blue-800 shadow-sm'
                          : 'bg-card hover:border-ring/40',
                      )}
                    >
                      <div className="flex justify-between items-start mb-1 gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {getOriginIcon(lead.origem || lead.source)}
                          <span className="font-bold text-sm truncate">
                            {lead.nome || 'Sem Nome'}
                          </span>
                        </div>
                        <Badge
                          className={cn('text-[9px] px-1.5 h-4', etapaDoLead(lead.status).badge)}
                        >
                          {etapaDoLead(lead.status).title}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground line-clamp-1 mt-1 mb-1">
                        {lead.observacoes || lead.carro_modelo || 'Novo Lead'}
                      </div>
                      <div className="flex justify-between items-center text-[10px] text-muted-foreground mt-2 border-t pt-2">
                        <span>
                          {lead.responsavel_id ? usuariosMap[lead.responsavel_id] : 'Sem Vendedor'}
                        </span>
                        <span>
                          {new Date(lead.created_at).toLocaleDateString('pt-BR')}{' '}
                          {new Date(lead.created_at).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* COLUMN 2: Chat Timeline (50%) — extraído pra ConversationPanel (Fase 4) */}
            <div className="flex-1 min-w-0 md:min-w-[400px] border-r h-full flex">
              <ConversationPanel
                lead={selectedLead}
                onBack={() => setSelectedLead(null)}
                onLeadUpdated={loadLeads}
                onAbrirDados={isMobile ? () => setDadosAbertos(true) : undefined}
              />
            </div>

            {/* COLUMN 3: Lead Management (30%) — extraído pra LeadManagementPanel
                (15/09/2026) pra reaproveitar também no Conversador. */}
            {isMobile ? (
              // Celular: dados do lead numa gaveta por cima do chat (botão "Dados").
              <Sheet open={dadosAbertos} onOpenChange={setDadosAbertos}>
                <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
                  <SheetTitle className="sr-only">Dados do lead</SheetTitle>
                  <SheetDescription className="sr-only">Editar os dados do lead</SheetDescription>
                  <LeadManagementPanel
                    lead={selectedLead}
                    veiculosMap={veiculosMap}
                    onFieldUpdate={updateLeadField}
                    onPerdido={() => setLeadIdPendenteMotivo(selectedLead.id)}
                    onDelete={() => handleDeleteLead(selectedLead.id)}
                    className="w-full min-w-0 pt-[calc(env(safe-area-inset-top)+2.5rem)]"
                  />
                </SheetContent>
              </Sheet>
            ) : (
              <LeadManagementPanel
                lead={selectedLead}
                veiculosMap={veiculosMap}
                onFieldUpdate={updateLeadField}
                onPerdido={() => setLeadIdPendenteMotivo(selectedLead.id)}
                onDelete={() => handleDeleteLead(selectedLead.id)}
              />
            )}
          </>
        )}
      </div>
      <GerenciarTagsDialog
        aberto={tagsAberto}
        onClose={() => setTagsAberto(false)}
        tags={tags}
        onChanged={recarregarTags}
      />
    </div>
  )
}
