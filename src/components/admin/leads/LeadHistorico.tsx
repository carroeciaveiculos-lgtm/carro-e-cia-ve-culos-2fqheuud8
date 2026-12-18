import { useEffect, useState } from 'react'
import { getEventosDoLead, type LeadEvento } from '@/services/leads'

// Linha do tempo do lead (08/12/2026). Os textos de `descricao` já vêm em português do banco.
const ROTULO: Record<string, string> = {
  criado: 'Criado',
  etapa: 'Etapa',
  temperatura: 'Temperatura',
  ia: 'IA',
  anuncio: 'Anúncio',
}

export function LeadHistorico({ leadId }: { leadId: string }) {
  const [eventos, setEventos] = useState<LeadEvento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setFalhou(false)
    getEventosDoLead(leadId).then(({ data, error }) => {
      if (!ativo) return
      if (error) setFalhou(true)
      setEventos(data ?? [])
      setCarregando(false)
    })
    return () => {
      ativo = false
    }
  }, [leadId])

  return (
    <div className="p-4 rounded-xl border bg-muted">
      <h4 className="font-bold text-sm mb-2 text-foreground">Histórico do lead</h4>
      {carregando ? (
        <p className="text-xs text-muted-foreground">Carregando...</p>
      ) : falhou ? (
        <p className="text-xs text-red-600 dark:text-red-300">
          Não foi possível carregar o histórico.
        </p>
      ) : eventos.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum evento registrado ainda.</p>
      ) : (
        <ul className="space-y-2">
          {eventos.map((e) => (
            <li key={e.id} className="text-xs border-l-2 border-border pl-2">
              <p className="text-foreground">
                <span className="font-semibold">{ROTULO[e.tipo] ?? 'Evento'}:</span>{' '}
                {e.descricao ?? '—'}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {new Date(e.created_at).toLocaleString('pt-BR', {
                  timeZone: 'America/Sao_Paulo',
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
                {e.feito_por ? ` · ${e.feito_por}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
