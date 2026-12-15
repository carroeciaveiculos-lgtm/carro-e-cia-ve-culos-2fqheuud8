import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { Tag } from '@/lib/lead-tags'
import { TagChip } from './TagChip'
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
  MessageCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
  tagsPorLead = {},
  mensagemNova = new Set<string>(),
  selecionando = false,
  selecionados = new Set<string>(),
  onAlternarSelecao,
}: any) {
  const navigate = useNavigate()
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
    <div className="flex h-full gap-3 md:gap-4 p-3 md:p-4 overflow-x-auto snap-x snap-mandatory md:snap-none bg-muted/30 w-full animate-fade-in">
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
            className="flex flex-col shrink-0 w-[85vw] max-w-[300px] md:w-[300px] snap-center bg-muted/60 rounded-xl border shadow-sm h-full overflow-hidden transition-colors"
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
            <div className="flex-1 min-h-0 overflow-y-auto p-2">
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
                      draggable={!selecionando}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('leadId', lead.id)
                        e.currentTarget.style.opacity = '0.5'
                      }}
                      onDragEnd={(e) => {
                        e.currentTarget.style.opacity = '1'
                      }}
                      onClick={() =>
                        selecionando ? onAlternarSelecao?.(lead.id) : onSelectLead(lead)
                      }
                      className={cn(
                        'bg-card text-card-foreground p-3 rounded-lg shadow-sm border-y border-r border-l-4 cursor-grab active:cursor-grabbing transition-all hover:shadow-md group flex flex-col',
                        lead.temperatura === 'quente'
                          ? 'border-l-red-500'
                          : lead.temperatura === 'morno'
                            ? 'border-l-amber-500'
                            : 'border-l-blue-500',
                        selecionados.has(lead.id) && 'ring-2 ring-primary bg-primary/5',
                        selectedLeadId === lead.id
                          ? 'ring-2 ring-blue-500'
                          : 'hover:border-ring/40',
                      )}
                    >
                      <div className="flex justify-between items-start mb-1.5 gap-2">
                        <div className="flex items-start gap-1 min-w-0">
                          <span className="mt-0.5">
                            {getOriginIcon(lead.origem || lead.source)}
                          </span>
                          <span className="font-bold text-sm break-words min-w-0" title={lead.nome}>
                            {lead.nome || 'Sem Nome'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {lead.telefone && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                navigate(`/admin/conversas?lead_id=${lead.id}`)
                              }}
                              title={
                                mensagemNova.has(lead.id)
                                  ? 'Cliente enviou mensagem nova: abrir conversa'
                                  : 'Abrir conversa no WhatsApp'
                              }
                              aria-label="Abrir conversa no WhatsApp"
                              className="relative rounded-full p-1 text-green-600 hover:bg-green-100 dark:hover:bg-green-950/60"
                            >
                              <MessageCircle className="w-4 h-4" />
                              {mensagemNova.has(lead.id) && (
                                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-card" />
                              )}
                            </button>
                          )}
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
                        {mensagemNova.has(lead.id) && (
                          <Badge className="text-[9px] px-1.5 h-4 font-medium bg-green-600 text-white flex gap-1">
                            <MessageCircle className="w-2.5 h-2.5" /> Nova mensagem
                          </Badge>
                        )}
                        {lead.ai_enabled !== false && (
                          <Badge className="text-[9px] px-1.5 h-4 font-medium bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 flex gap-1">
                            <Bot className="w-2.5 h-2.5" /> IA Ativa
                          </Badge>
                        )}
                      </div>

                      {(tagsPorLead[lead.id] ?? []).length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap mb-2">
                          {(tagsPorLead[lead.id] as Tag[]).map((t) => (
                            <TagChip key={t.id} tag={t} />
                          ))}
                        </div>
                      )}

                      {thumb && (
                        <div className="w-full h-28 mb-2 bg-muted rounded flex items-center justify-center overflow-hidden">
                          <img
                            src={thumb}
                            alt="Veículo"
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                      )}

                      <div className="text-xs font-medium flex items-start gap-1.5 mb-1.5">
                        <Car className="w-3.5 h-3.5 shrink-0 mt-0.5 text-muted-foreground" />
                        <span className="break-words min-w-0">
                          {lead.carro_modelo ||
                            lead.veiculo_interesse ||
                            'Veículo não especificado'}
                        </span>
                      </div>

                      {valorLead > 0 && (
                        <div className="text-xs text-green-700 dark:text-green-400 font-semibold flex items-center gap-1.5 mb-1">
                          <DollarSign className="w-3.5 h-3.5 shrink-0" />
                          {formatCurrency(valorLead)}
                        </div>
                      )}

                      {lead.telefone && (
                        <div className="text-[11px] text-muted-foreground flex items-start gap-1.5 mb-1">
                          <Phone className="w-3.5 h-3.5 shrink-0 mt-px" />
                          <span className="break-words min-w-0">{lead.telefone}</span>
                        </div>
                      )}

                      {agendamento && (
                        <div
                          className={cn(
                            'text-[11px] flex items-start gap-1.5 flex-wrap mb-1',
                            agendamentoAtrasado
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-purple-600 dark:text-purple-400',
                          )}
                        >
                          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-px" />
                          <span className="break-words min-w-0">
                            Agendamento: {formatDateCurta(agendamento.data_hora)}
                          </span>
                          {agendamentoAtrasado && (
                            <Badge className="text-[9px] px-1 h-4 bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 shrink-0">
                              Atrasado
                            </Badge>
                          )}
                        </div>
                      )}

                      <div className="border-t mt-2 pt-2 space-y-1 text-[11px] text-muted-foreground">
                        <div className="flex items-start gap-1.5">
                          <User className="w-3.5 h-3.5 shrink-0 mt-px" />
                          <span className="break-words min-w-0">{respName}</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0 mt-px" />
                          <span>Entrada: {formatDate(lead.created_at)}</span>
                        </div>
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
            </div>
          </div>
        )
      })}
    </div>
  )
}
