// Etapas do funil de leads (as mesmas 6 colunas do Skalo).
// Pipeline de 12/08/2026: "Negociando/Propostas" saiu; "Agendamentos" e "Visitas" entraram
// (ver docs/leads-e-sdr.md). Extraído do KanbanBoard em 09/12/2026 para o Kanban, a tabela,
// o Conversador e a ficha usarem a mesma lista.
// 18/12/2026 (pedido da Dryka): "Perdido" passou para antes de "Vendas" (Vendas é a última coluna).

export interface EtapaLead {
  id: string
  title: string
  /** Cabeçalho da coluna do Kanban. */
  color: string
  /** Selo pequeno (tabela, lista, ficha). */
  badge: string
}

export const ETAPAS_LEAD: EtapaLead[] = [
  {
    id: 'novo',
    title: 'Lead',
    color:
      'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200',
    badge: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200',
  },
  {
    id: 'em_contato',
    title: 'Em Contato',
    color:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  },
  {
    id: 'agendamento',
    title: 'Agendamentos',
    color:
      'border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-900 dark:bg-purple-950/50 dark:text-purple-200',
    badge: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200',
  },
  {
    id: 'visita',
    title: 'Visitas',
    color:
      'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200',
    badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
  },
  {
    id: 'perdido',
    title: 'Perdido',
    color:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200',
    badge: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200',
  },
  {
    id: 'fechado',
    title: 'Vendas',
    color:
      'border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/50 dark:text-green-200',
    badge: 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-200',
  },
]

/** Lead sem etapa válida (status vazio ou desconhecido) cai nesta coluna, como no Skalo. */
export const ETAPA_SEM_ETAPA: EtapaLead = {
  id: '__sem_etapa__',
  title: 'Sem etapa',
  color: 'border-border bg-muted text-muted-foreground',
  badge: 'bg-muted text-muted-foreground',
}

const IDS = new Set(ETAPAS_LEAD.map((e) => e.id))

export function etapaDoLead(status?: string | null): EtapaLead {
  return ETAPAS_LEAD.find((e) => e.id === status) ?? ETAPA_SEM_ETAPA
}

export function temEtapaValida(status?: string | null): boolean {
  return !!status && IDS.has(status)
}
