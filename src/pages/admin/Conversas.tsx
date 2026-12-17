import { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Search,
  Bot,
  Headphones,
  MessageSquare,
  RefreshCw,
  FileText,
  MessageSquarePlus,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { getOriginIcon } from '@/lib/lead-origin'
import { ETAPAS_LEAD, etapaDoLead } from '@/lib/lead-etapas'
import { useAuth } from '@/hooks/use-auth'
import { useCrmTheme } from '@/hooks/use-crm-theme'
import { NovaConversaDialog } from '@/components/admin/leads/NovaConversaDialog'
import { buscarLeadPorId } from '@/services/nova-conversa'
import { ChaveGeralClara } from '@/components/admin/leads/ChaveGeralClara'
import { TemaToggle } from '@/components/admin/leads/TemaToggle'
import { ConversationPanel } from '@/components/admin/leads/ConversationPanel'
import { LeadManagementPanel } from '@/components/admin/leads/LeadManagementPanel'
import { MotivoPerdaModal } from '@/components/admin/leads/MotivoPerdaModal'
import { buscarTodasAsPaginas } from '@/services/leads'
import { temMensagemNova, conversaArquivada } from '@/lib/lead-nao-lida'
import { useLeadTags } from '@/hooks/use-lead-tags'
import { TagChip } from '@/components/admin/leads/TagChip'
import { TemplatesDialog } from '@/components/admin/leads/TemplatesDialog'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'

// Fase 4 do plano "Clara ponta a ponta" — tela dedicada às conversas,
// separada do Kanban de leads (docs/leads-e-sdr.md). Reaproveita o
// ConversationPanel extraído de Leads.tsx. Referência visual: capturas do
// Venda.IA (13/08/2026) — abas "Atendendo" x "IA", lista à esquerda + chat.
// Quantas conversas a lista mostra de início; "Carregar mais" abre outras 50.
const POR_PAGINA = 50

export default function Conversas() {
  const { user } = useAuth()
  const { tema, alternar: alternarTema } = useCrmTheme()
  const [tab, setTab] = useState<'ia' | 'humano'>('ia')
  const { tagsPorLead } = useLeadTags()
  const [templatesAberto, setTemplatesAberto] = useState(false)
  const isMobile = useIsMobile()
  const [dadosAbertos, setDadosAbertos] = useState(false)
  const [usuariosMap, setUsuariosMap] = useState<Record<string, string>>({})
  const [soMinhas, setSoMinhas] = useState(false)
  const [vendedorFilter, setVendedorFilter] = useState('todos')
  const [etapaFilter, setEtapaFilter] = useState('todas')
  const [ocultarPerdidas, setOcultarPerdidas] = useState(false)
  const [verArquivadas, setVerArquivadas] = useState(false)
  const [limite, setLimite] = useState(POR_PAGINA)
  const [atualizando, setAtualizando] = useState(false)
  const [leads, setLeads] = useState<any[]>([])
  const [veiculosMap, setVeiculosMap] = useState<Record<string, any>>({})
  const [leadIdPendenteMotivo, setLeadIdPendenteMotivo] = useState<string | null>(null)
  const [ultimaMsgPorLead, setUltimaMsgPorLead] = useState<
    Record<string, { texto: string; em: string; sender: string }>
  >({})
  const [search, setSearch] = useState('')
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Link vindo de outra tela (ex.: "Ir para a conversa" em Agendamentos):
  // /admin/conversas?lead_id=<id> já abre a conversa daquele lead, na aba
  // certa (IA ou Atendendo). Roda uma vez só, depois que os leads carregam,
  // para não brigar com o clique da pessoa na lista.
  const [searchParams] = useSearchParams()
  const [claraParada, setClaraParada] = useState(false)
  const [novaConversaAberta, setNovaConversaAberta] = useState(false)
  // Lead aberto pelo "Iniciar nova conversa": aparece na lista mesmo sem mensagem.
  const [leadNovoId, setLeadNovoId] = useState<string | null>(null)
  const leadIdDoLink = searchParams.get('lead_id')
  const linkJaAplicado = useRef(false)

  useEffect(() => {
    if (!leadIdDoLink || linkJaAplicado.current || leads.length === 0) return
    linkJaAplicado.current = true
    const lead = leads.find((l) => l.id === leadIdDoLink)
    if (!lead) return
    setTab(lead.ai_enabled === false ? 'humano' : 'ia')
    setSelectedLeadId(lead.id)
  }, [leadIdDoLink, leads])

  useEffect(() => {
    loadInitialData()

    const leadsChannel = supabase
      .channel('conversas-leads-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setLeads((prev) =>
            prev.some((l) => l.id === payload.new.id) ? prev : [payload.new, ...prev],
          )
        } else if (payload.eventType === 'UPDATE') {
          setLeads((prev) => prev.map((l) => (l.id === payload.new.id ? payload.new : l)))
        } else if (payload.eventType === 'DELETE') {
          setLeads((prev) => prev.filter((l) => l.id !== payload.old.id))
        }
      })
      .subscribe()

    const messagesChannel = supabase
      .channel('conversas-messages-changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversation_history' },
        (payload) => {
          const msg = payload.new as any
          if (msg.sender === 'internal_note') return
          setUltimaMsgPorLead((prev) => ({
            ...prev,
            [msg.lead_id]: { texto: msg.message_text, em: msg.created_at, sender: msg.sender },
          }))
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(leadsChannel)
      supabase.removeChannel(messagesChannel)
    }
  }, [])

  const loadInitialData = async (silencioso = false) => {
    if (!silencioso) setLoading(true)
    const [{ data: leadsData }, { data: veicsData }, { data: mensagensData }, { data: usersData }] =
      await Promise.all([
        buscarTodasAsPaginas<any>(() =>
          supabase.from('leads').select('*').order('updated_at', { ascending: false }).order('id'),
        ),
        supabase.from('veiculos').select('*'),
        // 09/12/2026: antes era `.limit(1000)` e só 87 dos 256 leads com conversa apareciam na
        // lista (o resto ficava fora das 1.000 mensagens mais recentes). Agora busca todas as páginas.
        buscarTodasAsPaginas<any>(() =>
          supabase
            .from('conversation_history')
            .select('lead_id, message_text, sender, created_at')
            .neq('sender', 'internal_note')
            .order('created_at', { ascending: false })
            .order('id'),
        ),
        supabase.from('usuarios').select('id, nome'),
      ])
    if (usersData) {
      const uMap: Record<string, string> = {}
      usersData.forEach((u) => (uMap[u.id] = u.nome))
      setUsuariosMap(uMap)
    }

    if (leadsData) setLeads(leadsData)
    if (veicsData) {
      const vMap: Record<string, any> = {}
      veicsData.forEach((v) => (vMap[v.id] = v))
      setVeiculosMap(vMap)
    }
    if (mensagensData) {
      const map: Record<string, { texto: string; em: string; sender: string }> = {}
      // Vem ordenado do mais recente pro mais antigo — a primeira ocorrência
      // de cada lead_id já é a última mensagem dele.
      for (const m of mensagensData) {
        if (!map[m.lead_id]) {
          map[m.lead_id] = { texto: m.message_text, em: m.created_at, sender: m.sender }
        }
      }
      setUltimaMsgPorLead(map)
    }
    setLoading(false)
  }

  const updateLeadField = async (field: string, value: any) => {
    if (!selectedLeadId) return
    setLeads((prev) => prev.map((l) => (l.id === selectedLeadId ? { ...l, [field]: value } : l)))
    await supabase
      .from('leads')
      .update({ [field]: value })
      .eq('id', selectedLeadId)
  }

  const handleDeleteLead = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este lead permanentemente?')) return
    await supabase.from('leads').delete().eq('id', id)
    if (selectedLeadId === id) setSelectedLeadId(null)
  }

  const leadsComAtividade = useMemo(() => {
    return (
      leads
        // Só quem já trocou mensagem... e o lead aberto por link (`?lead_id=`, vindo do botão do card do
        // Kanban), mesmo sem nenhuma mensagem, para a equipe poder iniciar a conversa por template.
        .filter((l) => ultimaMsgPorLead[l.id] || l.id === leadIdDoLink || l.id === leadNovoId)
        .map((l) => ({
          ...l,
          _ultimaMsg: ultimaMsgPorLead[l.id] ?? {
            texto: 'Nenhuma mensagem ainda. Envie um template para começar.',
            em: l.created_at,
            sender: 'bot',
          },
        }))
        .sort((a, b) => new Date(b._ultimaMsg.em).getTime() - new Date(a._ultimaMsg.em).getTime())
    )
  }, [leads, ultimaMsgPorLead, leadIdDoLink, leadNovoId])

  const naoLida = (lead: any) => temMensagemNova(lead, ultimaMsgPorLead[lead.id])

  // Filtros do Skalo: vendedor, etapa, ocultar perdidas e "Minhas". Valem para as duas abas,
  // então os números das abas já mostram o resultado dos filtros.
  const passaNosFiltros = (l: any) => {
    if (soMinhas && l.responsavel_id !== user?.id) return false
    if (vendedorFilter === 'sem' && l.responsavel_id) return false
    if (
      vendedorFilter !== 'todos' &&
      vendedorFilter !== 'sem' &&
      l.responsavel_id !== vendedorFilter
    )
      return false
    if (etapaFilter !== 'todas' && etapaDoLead(l.status).id !== etapaFilter) return false
    if (ocultarPerdidas && l.status === 'perdido') return false
    // Arquivadas ficam fora da lista normal; "Ver arquivadas" mostra só elas.
    if (conversaArquivada(l, ultimaMsgPorLead[l.id]) !== verArquivadas) return false
    return true
  }

  const comFiltros = useMemo(
    () => leadsComAtividade.filter(passaNosFiltros),
    [
      leadsComAtividade,
      soMinhas,
      vendedorFilter,
      etapaFilter,
      ocultarPerdidas,
      verArquivadas,
      ultimaMsgPorLead,
      user?.id,
    ],
  )

  const filtrados = useMemo(() => {
    let list = comFiltros.filter((l) =>
      tab === 'humano' ? l.ai_enabled === false : l.ai_enabled !== false,
    )
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        (l) =>
          l.nome?.toLowerCase().includes(q) ||
          l.telefone?.includes(q) ||
          // 14/12/2026: código curto do lead (8 primeiros caracteres do id), usado nos alertas
          // do WhatsApp da equipe, que não levam nome nem telefone do cliente.
          (q.length >= 6 && l.id?.toLowerCase().startsWith(q.trim())) ||
          l.carro_modelo?.toLowerCase().includes(q) ||
          l.veiculo_interesse?.toLowerCase().includes(q) ||
          // por enquanto só a última mensagem de cada conversa; busca em todo o texto fica para depois
          l._ultimaMsg?.texto?.toLowerCase().includes(q),
      )
    }
    return list
  }, [comFiltros, tab, search])

  const countHumano = comFiltros.filter((l) => l.ai_enabled === false).length
  const countIa = comFiltros.filter((l) => l.ai_enabled !== false).length
  const totalNaoLidas = comFiltros.filter(naoLida).length

  const filtrosAtivos =
    (soMinhas ? 1 : 0) +
    (vendedorFilter !== 'todos' ? 1 : 0) +
    (etapaFilter !== 'todas' ? 1 : 0) +
    (ocultarPerdidas ? 1 : 0) +
    (verArquivadas ? 1 : 0)

  const atualizar = async () => {
    setAtualizando(true)
    await loadInitialData(true)
    setAtualizando(false)
  }

  // Abre a conversa de um lead vindo do "Iniciar nova conversa" (novo ou já existente).
  const abrirLeadDaNovaConversa = async (id: string) => {
    let lead = leads.find((l) => l.id === id)
    if (!lead) {
      const { data } = await buscarLeadPorId(id)
      if (!data) return
      lead = data
      setLeads((prev) => (prev.some((l) => l.id === id) ? prev : [data, ...prev]))
    }
    setLeadNovoId(id)
    setTab(lead.ai_enabled === false ? 'humano' : 'ia')
    setSelectedLeadId(id)
  }

  const selectedLead = leads.find((l) => l.id === selectedLeadId) || null

  if (loading) {
    return <div className="flex h-full items-center justify-center">Carregando conversas...</div>
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-card text-foreground">
      {/* Lista de conversas — no celular ocupa a tela toda e some quando uma
          conversa é aberta (volta pelo botão de seta do chat). */}
      <div
        className={cn(
          'w-full md:w-[340px] md:min-w-[300px] border-r flex-col bg-muted/40 shrink-0 h-full',
          selectedLead ? 'hidden md:flex' : 'flex',
        )}
      >
        <div className="p-3 border-b bg-card shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-lg flex items-center gap-2 min-w-0">
              <MessageSquare className="w-5 h-5 text-blue-600 shrink-0" /> Conversas
              {totalNaoLidas > 0 && (
                <Badge
                  className="h-5 px-1.5 text-[10px] bg-blue-600 text-white"
                  title="Conversas com mensagem do cliente ainda não lida"
                >
                  {totalNaoLidas} não {totalNaoLidas === 1 ? 'lida' : 'lidas'}
                </Badge>
              )}
            </h2>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={atualizar}
                disabled={atualizando}
                title="Atualizar conversas"
                aria-label="Atualizar conversas"
              >
                <RefreshCw className={cn('w-4 h-4', atualizando && 'animate-spin')} />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setTemplatesAberto(true)}
                title="Ver templates do WhatsApp"
                aria-label="Ver templates do WhatsApp"
              >
                <FileText className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setNovaConversaAberta(true)}
                title="Iniciar nova conversa"
                aria-label="Iniciar nova conversa"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </Button>
              <TemaToggle tema={tema} onAlternar={alternarTema} />
            </div>
          </div>

          <div
            className={cn(
              'flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs',
              claraParada && 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300',
            )}
          >
            <span className="min-w-0 truncate">
              {claraParada
                ? 'A Clara está PARADA para todos os leads.'
                : 'Clara (IA) para todos os leads:'}
            </span>
            <ChaveGeralClara onMudou={(c) => setClaraParada(!c.ativa)} />
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, telefone, veículo ou mensagem"
              className="pl-9 h-8 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center border rounded-md p-1 bg-muted">
            <button
              onClick={() => setTab('humano')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-semibold transition-colors',
                tab === 'humano' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground',
              )}
            >
              <Headphones className="w-3.5 h-3.5" /> Atendendo
              {countHumano > 0 && (
                <Badge className="h-4 px-1.5 text-[10px] bg-slate-700 text-white">
                  {countHumano}
                </Badge>
              )}
            </button>
            <button
              onClick={() => setTab('ia')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-semibold transition-colors',
                tab === 'ia'
                  ? 'bg-card shadow-sm text-blue-700 dark:text-blue-300'
                  : 'text-muted-foreground',
              )}
            >
              <Bot className="w-3.5 h-3.5" /> VENDA.IA (Clara)
              {countIa > 0 && (
                <Badge className="h-4 px-1.5 text-[10px] bg-blue-600 text-white">{countIa}</Badge>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Select value={vendedorFilter} onValueChange={setVendedorFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Vendedor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os vendedores</SelectItem>
                <SelectItem value="sem">Sem responsável</SelectItem>
                {Object.entries(usuariosMap)
                  .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
                  .map(([id, nome]) => (
                    <SelectItem key={id} value={id}>
                      {nome}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Select value={etapaFilter} onValueChange={setEtapaFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Etapa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as etapas</SelectItem>
                {ETAPAS_LEAD.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Switch checked={soMinhas} onCheckedChange={setSoMinhas} />
              Minhas
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Switch checked={ocultarPerdidas} onCheckedChange={setOcultarPerdidas} />
              Ocultar perdidas
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Switch checked={verArquivadas} onCheckedChange={setVerArquivadas} />
              Ver arquivadas
            </label>
          </div>
          {filtrosAtivos > 0 && (
            <button
              className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
              onClick={() => {
                setSoMinhas(false)
                setVendedorFilter('todos')
                setEtapaFilter('todas')
                setOcultarPerdidas(false)
                setVerArquivadas(false)
              }}
            >
              Limpar filtros ({filtrosAtivos})
            </button>
          )}
        </div>

        {/* O !block desfaz o display:table interno do ScrollArea, que fazia o
            texto longo (truncate) empurrar o cartão para fora da tela no celular. */}
        <ScrollArea className="flex-1 [&_[data-radix-scroll-area-viewport]>div]:!block">
          <div className="p-2 space-y-1.5">
            {filtrados.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-8">
                Nenhuma conversa aqui.
              </p>
            )}
            {filtrados.slice(0, limite).map((lead) => {
              const unread = naoLida(lead)
              const etapa = etapaDoLead(lead.status)
              const vendedor = lead.responsavel_id ? usuariosMap[lead.responsavel_id] : null
              return (
                <div
                  key={lead.id}
                  onClick={() => setSelectedLeadId(lead.id)}
                  className={cn(
                    'p-2.5 rounded-lg cursor-pointer border transition-all flex gap-2.5 items-start',
                    selectedLeadId === lead.id
                      ? 'bg-blue-50 border-blue-300 dark:bg-blue-950/40 dark:border-blue-800 shadow-sm'
                      : 'bg-card hover:border-ring/40',
                  )}
                >
                  <Avatar className="h-9 w-9 border shrink-0">
                    <AvatarFallback className="bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold text-xs">
                      {lead.nome?.substring(0, 2).toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between items-start gap-2">
                      <span
                        className={cn(
                          'text-sm truncate',
                          unread ? 'font-bold' : 'font-semibold text-foreground/80',
                        )}
                      >
                        {lead.nome || 'Sem Nome'}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {new Date(lead._ultimaMsg.em).toLocaleString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      {getOriginIcon(lead.origem || lead.source)}
                      <p
                        className={cn(
                          'text-xs truncate',
                          unread ? 'text-foreground font-medium' : 'text-muted-foreground',
                        )}
                      >
                        {lead._ultimaMsg.texto}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 text-[10px] text-muted-foreground">
                      <span className={cn('rounded px-1.5 py-0.5 font-medium', etapa.badge)}>
                        {etapa.title}
                      </span>
                      <span className="truncate">{vendedor || 'Sem vendedor'}</span>
                    </div>
                    {(tagsPorLead[lead.id] ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {tagsPorLead[lead.id].map((t) => (
                          <TagChip key={t.id} tag={t} />
                        ))}
                      </div>
                    )}
                  </div>
                  {unread && <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />}
                </div>
              )
            })}
            {filtrados.length > limite && (
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => setLimite((l) => l + POR_PAGINA)}
              >
                Carregar mais ({filtrados.length - limite} restantes)
              </Button>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Painel de chat */}
      <div className={cn('flex-1 min-w-0 h-full', selectedLead ? 'flex' : 'hidden md:flex')}>
        <ConversationPanel
          lead={selectedLead}
          onLeadUpdated={() => loadInitialData(true)}
          onBack={isMobile ? () => setSelectedLeadId(null) : undefined}
          onAbrirDados={isMobile ? () => setDadosAbertos(true) : undefined}
        />
      </div>

      {/* Gestão do lead (14/09/2026) — antes só existia em Leads.tsx; sem
          isso aqui a Adriana não achava a opção de editar o lead nessa tela,
          que é a que ela mais usa no dia a dia. */}
      {selectedLead && !isMobile && (
        <LeadManagementPanel
          lead={selectedLead}
          veiculosMap={veiculosMap}
          onFieldUpdate={updateLeadField}
          onPerdido={() => setLeadIdPendenteMotivo(selectedLead.id)}
          onDelete={() => handleDeleteLead(selectedLead.id)}
        />
      )}

      {/* Celular: dados do lead numa gaveta por cima do chat. */}
      {selectedLead && isMobile && (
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
      )}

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
      <TemplatesDialog aberto={templatesAberto} onClose={() => setTemplatesAberto(false)} />
      <NovaConversaDialog
        open={novaConversaAberta}
        onOpenChange={setNovaConversaAberta}
        onAbrir={abrirLeadDaNovaConversa}
      />
    </div>
  )
}
