import { useState } from 'react'
import { cn } from '@/lib/utils'
import {
  Car,
  User,
  Flame,
  ThermometerSnowflake,
  ThermometerSun,
  Clock,
  Phone,
  Bot,
  CalendarClock,
  DollarSign,
  Plus,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { getOriginIcon } from '@/lib/lead-origin'
import { getCanalBadge } from '@/lib/lead-canal'
import { ETAPAS_LEAD, ETAPA_SEM_ETAPA, temEtapaValida } from '@/lib/lead-etapas'

// Quantos cards cada coluna mostra de início; "Carregar mais" abre outros 30 (como no Skalo).
const POR_COLUNA = 30

export function KanbanBoard({
  leads,
  onStatusChange,
  onSelectLead,
  onNovoLead,
  usuariosMap,
  selectedLeadId,
  veiculosMap = {},
  agendamentosMap = {},
  ocultarPerdidos = false,
}: any) {
  // Quantos cards cada coluna já liberou. Sem entrada = POR_COLUNA.
  const [limites, setLimites] = useState<Record<string, number>>({})

  const formatDateCurta = (dateString?: string) => {
    if (!dateString) return ''
    const d = new Date(dateString)
    return (
      d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) +
      ' às ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    )
  }

  const formatCurrency = (val: any) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0)

  const formatDate = (dateString?: string) => {
    if (!dateString) return ''
    const d = new Date(dateString)
    return (
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) +
      ' - ' +
      d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    )
  }

  const destaqueSoltar = ['ring-2', 'ring-primary/50', 'ring-inset']

  const handleDragOver = (e: React.DragEvent, aceitaSoltar: boolean) => {
    if (!aceitaSoltar) return
    e.preventDefault()
    e.currentTarget.classList.add(...destaqueSoltar)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.currentTarget.classList.remove(...destaqueSoltar)
  }

  const handleDrop = (e: React.DragEvent, colId: string, aceitaSoltar: boolean) => {
    if (!aceitaSoltar) return
    e.preventDefault()
    e.currentTarget.classList.remove(...destaqueSoltar)
    const leadId = e.dataTransfer.getData('leadId')
    if (leadId) onStatusChange(leadId, colId)
  }

  const getTemperatureBadge = (temp: string) => {
    if (temp === 'quente')
      return (
        <Badge className="bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-950/60 dark:text-red-300 text-[9px] px-1 h-4 flex gap-1">
          <Flame className="w-2.5 h-2.5" /> Quente
        </Badge>
      )
    if (temp === 'morno')
      return (
        <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300 text-[9px] px-1 h-4 flex gap-1">
          <ThermometerSun className="w-2.5 h-2.5" /> Morno
        </Badge>
      )
    return (
      <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-950/60 dark:text-blue-300 text-[9px] px-1 h-4 flex gap-1">
        <ThermometerSnowflake className="w-2.5 h-2.5" /> Frio
      </Badge>
    )
  }

  const semEtapa = leads.filter((l: any) => !temEtapaValida(l.status))
  // "Sem etapa" só aparece quando há lead nessa situação (não ocupa espaço à toa).
  const colunas = [
    ...(semEtapa.length > 0 ? [ETAPA_SEM_ETAPA] : []),
    ...ETAPAS_LEAD.filter((col) => !(ocultarPerdidos && col.id === 'perdido')),
  ]

  return (
    <div className="flex h-full gap-4 p-4 overflow-x-auto bg-muted/30 w-full animate-fade-in">
      {colunas.map((col) => {
        const ehSemEtapa = col.id === ETAPA_SEM_ETAPA.id
        const colLeads = ehSemEtapa ? semEtapa : leads.filter((l: any) => l.status === col.id)
        const totalValue = colLeads.reduce((acc: number, l: any) => {
          const veic = veiculosMap[l.veiculo_id]
          return acc + (Number(veic?.preco_venda) || Number(l.valor_veiculo) || 0)
        }, 0)
        const limite = limites[col.id] ?? POR_COLUNA
        const visiveis = colLeads.slice(0, limite)
        const restantes = colLeads.length - visiveis.length

        return (
          <div
            key={col.id}
            className="flex flex-col min-w-[280px] max-w-[280px] bg-muted/60 rounded-xl border shadow-sm h-full overflow-hidden transition-colors"
            onDragOver={(e) => handleDragOver(e, !ehSemEtapa)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, col.id, !ehSemEtapa)}
          >
            <div className={cn('p-3 border-b flex flex-col gap-1', col.color)}>
              <div className="flex justify-between items-center font-bold text-sm">
                <span className="uppercase tracking-wide">
                  {col.title} ({colLeads.length})
                </span>
                {!ehSemEtapa && onNovoLead && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 -mr-1 hover:bg-black/10 dark:hover:bg-white/10"
                    title={`Adicionar novo lead em "${col.title}"`}
                    aria-label={`Adicionar novo lead em ${col.title}`}
                    onClick={() => onNovoLead(col.id)}
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                )}
              </div>
              <span className="text-[10px] font-semibold opacity-70">
                Potencial: {formatCurrency(totalValue)}
              </span>
            </div>
            <ScrollArea className="flex-1 p-2">
              <div className="space-y-2 pb-4 min-h-[50px]">
                {visiveis.map((lead: any) => {
                  // Corrigido em 12/08/2026: usava lead.status === 'novo' como
                  // proxy (e ainda dizia "LUIZ"). Agora reflete
                  // leads.ai_enabled de verdade — o mesmo campo que separa as
                  // duas colunas da tela "Conversador" (Fase 4).
                  const respName = lead.responsavel_id
                    ? usuariosMap[lead.responsavel_id]
                    : lead.ai_enabled !== false
                      ? 'Clara (IA)'
                      : 'Sem Atendente'
                  const veic = veiculosMap[lead.veiculo_id]
                  const thumb = veic?.fotos?.[0]
                  const valorLead = Number(veic?.preco_venda) || Number(lead.valor_veiculo) || 0
                  const canal = getCanalBadge(lead.origem, lead.source)
                  const agendamento = agendamentosMap[lead.id]
                  const agendamentoAtrasado =
                    agendamento?.status === 'agendado' &&
                    new Date(agendamento.data_hora) < new Date()

                  return (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('leadId', lead.id)
                        e.currentTarget.style.opacity = '0.5'
                      }}
                      onDragEnd={(e) => {
                        e.currentTarget.style.opacity = '1'
                      }}
                      onClick={() => onSelectLead(lead)}
                      className={cn(
                        'bg-card text-card-foreground p-3 rounded-lg shadow-sm border-y border-r border-l-4 cursor-grab active:cursor-grabbing transition-all hover:shadow-md group flex flex-col',
                        lead.temperatura === 'quente'
                          ? 'border-l-red-500'
                          : lead.temperatura === 'morno'
                            ? 'border-l-amber-500'
                            : 'border-l-blue-500',
                        selectedLeadId === lead.id
                          ? 'ring-2 ring-blue-500'
                          : 'hover:border-ring/40',
                      )}
                    >
                      <div className="flex justify-between items-start mb-1.5 gap-2">
                        <div className="flex items-center gap-1 min-w-0">
                          {getOriginIcon(lead.origem || lead.source)}
                          <span className="font-bold text-sm truncate" title={lead.nome}>
                            {lead.nome || 'Sem Nome'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {lead.ai_score != null && (
                            <span
                              className="text-[10px] font-semibold text-muted-foreground"
                              title="Nota do lead (0 a 100)"
                            >
                              {lead.ai_score}
                            </span>
                          )}
                          {getTemperatureBadge(lead.temperatura)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap mb-2">
                        <Badge className={cn('text-[9px] px-1.5 h-4 font-medium', canal.className)}>
                          {canal.label}
                        </Badge>
                        {lead.ai_enabled !== false && (
                          <Badge className="text-[9px] px-1.5 h-4 font-medium bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 flex gap-1">
                            <Bot className="w-2.5 h-2.5" /> IA Ativa
                          </Badge>
                        )}
                      </div>

                      {thumb && (
                        <div className="w-full h-24 mb-2 bg-muted rounded overflow-hidden">
                          <img src={thumb} alt="Veículo" className="w-full h-full object-cover" />
                        </div>
                      )}

                      {lead.telefone && (
                        <div className="text-[10px] text-muted-foreground flex items-center gap-1 mb-1">
                          <Phone className="w-3 h-3 shrink-0" />
                          <span className="truncate">{lead.telefone}</span>
                        </div>
                      )}

                      {valorLead > 0 && (
                        <div className="text-[10px] text-green-700 dark:text-green-400 font-semibold flex items-center gap-1 mb-1">
                          <DollarSign className="w-3 h-3 shrink-0" />
                          {formatCurrency(valorLead)}
                        </div>
                      )}

                      {agendamento && (
                        <div
                          className={cn(
                            'text-[10px] flex items-center gap-1 mb-1',
                            agendamentoAtrasado
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-purple-600 dark:text-purple-400',
                          )}
                        >
                          <CalendarClock className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            Agendamento: {formatDateCurta(agendamento.data_hora)}
                          </span>
                          {agendamentoAtrasado && (
                            <Badge className="text-[8px] px-1 h-3.5 bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 shrink-0">
                              Atrasado
                            </Badge>
                          )}
                        </div>
                      )}

                      <div className="text-[10px] text-muted-foreground flex items-center justify-between gap-1 mb-2 mt-auto">
                        <div className="flex items-center gap-1 truncate">
                          <User className="w-3 h-3 shrink-0" />{' '}
                          <span className="truncate">{respName}</span>
                        </div>
                        <span className="text-[9px] text-muted-foreground shrink-0 font-medium bg-muted px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {formatDate(lead.created_at)}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-muted-foreground border-t pt-2 mt-2 bg-muted/50 -mx-3 -mb-3 px-3 pb-2 rounded-b-lg">
                        <span
                          className="flex items-center gap-1 truncate"
                          title={lead.carro_modelo || lead.veiculo_interesse}
                        >
                          <Car className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {lead.carro_modelo || lead.veiculo_interesse || 'Não especificado'}
                          </span>
                        </span>
                      </div>
                    </div>
                  )
                })}
                {restantes > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full text-xs"
                    onClick={() =>
                      setLimites((prev) => ({ ...prev, [col.id]: limite + POR_COLUNA }))
                    }
                  >
                    Carregar mais ({restantes} restantes)
                  </Button>
                )}
                {colLeads.length === 0 && (
                  <p className="text-[11px] text-muted-foreground text-center py-6">Nenhum lead</p>
                )}
              </div>
            </ScrollArea>
          </div>
        )
      })}
    </div>
  )
}
