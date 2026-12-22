// Rótulo e cor do canal de origem do lead (Kanban, tabela e Conversador).
// Extraído do KanbanBoard em 09/12/2026 para as telas não divergirem.
// Cores já com variante para o tema escuro.

export interface CanalBadge {
  label: string
  className: string
}

/**
 * Canais que a equipe pode escolher (cadastro manual e ficha do lead). O valor é o texto que fica
 * em leads.origem. Canal novo: acrescentar também em dashboard-metricas (ORIGENS), aviso-lead-novo
 * (ORIGENS) e na função canal_do_lead do banco, senão ele cai em "Outros" nos relatórios.
 */
export const CANAIS_LEAD: { value: string; label: string }[] = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'cliente_de_porta', label: 'Cliente de porta' },
  { value: 'ligacao', label: 'Ligação' },
  { value: 'indicacao', label: 'Indicação' },
  { value: 'cliente_antigo', label: 'Cliente antigo' },
  { value: 'prospeccao', label: 'Prospecção' },
  { value: 'feirao', label: 'Feirão' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'facebook_marketplace', label: 'Facebook Marketplace' },
  { value: 'site', label: 'Site da loja' },
  { value: 'olx', label: 'OLX' },
  { value: 'webmotors', label: 'Webmotors' },
  { value: 'napista', label: 'NaPista' },
  { value: 'mercadolivre', label: 'Mercado Livre' },
  { value: 'facebook_ads', label: 'Meta Ads (Facebook)' },
  { value: 'instagram_ads', label: 'Meta Ads (Instagram)' },
  { value: 'google_ads', label: 'Google Ads' },
]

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
  if (o === 'facebook_marketplace')
    return {
      label: 'Marketplace',
      className: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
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
  const daLista = CANAIS_LEAD.find((c) => c.value === o)
  if (daLista) return { label: daLista.label, className: 'bg-muted text-muted-foreground' }
  return { label: origem || source || 'Outro', className: 'bg-muted text-muted-foreground' }
}
