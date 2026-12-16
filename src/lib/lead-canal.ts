// Rótulo e cor do canal de origem do lead (Kanban, tabela e Conversador).
// Extraído do KanbanBoard em 09/12/2026 para as telas não divergirem.
// Cores já com variante para o tema escuro.

export interface CanalBadge {
  label: string
  className: string
}

export function getCanalBadge(origem?: string | null, source?: string | null): CanalBadge {
  const o = (origem || source || '').toLowerCase()
  if (o.includes('whatsapp') || o.includes('wpp'))
    return {
      label: 'WhatsApp',
      className: 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300',
    }
  if (o.includes('facebook_ads') || o.includes('instagram_ads'))
    return {
      label: 'Meta Ads',
      className: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    }
  if (o.includes('instagram'))
    return {
      label: 'Instagram',
      className: 'bg-pink-100 text-pink-700 dark:bg-pink-950/50 dark:text-pink-300',
    }
  if (o.includes('facebook'))
    return {
      label: 'Facebook',
      className: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
    }
  if (o.includes('mercado livre') || o.includes('mercadolivre'))
    return {
      label: 'Mercado Livre',
      className: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/50 dark:text-yellow-300',
    }
  if (o.includes('webmotors'))
    return {
      label: 'Webmotors',
      className: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
    }
  // 07/12/2026: leads de portal que agora entram pelo e-mail e pela API.
  if (o.includes('napista'))
    return {
      label: 'NaPista',
      className: 'bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300',
    }
  if (o === 'olx')
    return {
      label: 'OLX',
      className: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
    }
  if (o.includes('icarros'))
    return {
      label: 'iCarros',
      className: 'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300',
    }
  if (o.includes('meta_lead_ads'))
    return {
      label: 'Meta Lead Ads',
      className: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    }
  if (o.includes('google_ads'))
    return {
      label: 'Google Ads',
      className: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
    }
  if (o.includes('manual')) return { label: 'Manual', className: 'bg-muted text-muted-foreground' }
  if (o === 'site_compartilhamento')
    return {
      label: 'Compartilhamento',
      className: 'bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300',
    }
  if (o === 'site_simulador')
    return {
      label: 'Simulador',
      className: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    }
  if (o.includes('site') || !o || o === '/' || o.startsWith('/'))
    return { label: 'Site', className: 'bg-muted text-muted-foreground' }
  return { label: origem || source || 'Outro', className: 'bg-muted text-muted-foreground' }
}
