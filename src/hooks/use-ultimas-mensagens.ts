import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { ultimasMensagensPorLead, type UltimaMsg } from '@/lib/lead-nao-lida'

// Última mensagem de cada lead (as 1000 mais recentes, igual ao Conversador), mantida ao vivo.
export function useUltimasMensagens() {
  const [mapa, setMapa] = useState<Record<string, UltimaMsg>>({})

  useEffect(() => {
    let ativo = true
    supabase
      .from('conversation_history')
      .select('lead_id, message_text, sender, created_at')
      .neq('sender', 'internal_note')
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => {
        if (ativo && data) setMapa(ultimasMensagensPorLead(data as any))
      })

    const canal = supabase
      .channel('leads-ultimas-mensagens')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversation_history' },
        (payload) => {
          const msg = payload.new as any
          if (msg.sender === 'internal_note') return
          setMapa((prev) => ({
            ...prev,
            [msg.lead_id]: { texto: msg.message_text, em: msg.created_at, sender: msg.sender },
          }))
        },
      )
      .subscribe()

    return () => {
      ativo = false
      supabase.removeChannel(canal)
    }
  }, [])

  return mapa
}
