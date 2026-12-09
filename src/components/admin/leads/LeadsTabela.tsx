import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getOriginIcon } from '@/lib/lead-origin'
import { getCanalBadge } from '@/lib/lead-canal'
import { etapaDoLead } from '@/lib/lead-etapas'
import { cn } from '@/lib/utils'
import type { Tag } from '@/lib/lead-tags'
import { TagChip } from './TagChip'

// Visão "Lista" do Super Gestor de Leads (como no Skalo): uma linha por lead.
// Só leitura; clicar na linha abre o lead (conversa + ficha).
const POR_PAGINA = 50

export function LeadsTabela({
  leads,
  usuariosMap,
  veiculosMap,
  tagsPorLead = {},
  mensagemNova = new Set<string>(),
  selecionando = false,
  selecionados = new Set<string>(),
  onAlternarSelecao,
  onSelectLead,
}: {
  leads: any[]
  usuariosMap: Record<string, string>
  veiculosMap: Record<string, any>
  tagsPorLead?: Record<string, Tag[]>
  mensagemNova?: Set<string>
  selecionando?: boolean
  selecionados?: Set<string>
  onAlternarSelecao?: (id: string) => void
  onSelectLead: (lead: any) => void
}) {
  const [limite, setLimite] = useState(POR_PAGINA)
  const visiveis = leads.slice(0, limite)

  return (
    <div className="flex-1 overflow-auto p-4 bg-muted/30">
      <div className="rounded-xl border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              {selecionando && <TableHead className="w-8" />}
              <TableHead>Nome</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead>Contato</TableHead>
              <TableHead>Veículo</TableHead>
              <TableHead>Etapa</TableHead>
              <TableHead>Canal</TableHead>
              <TableHead>Responsável</TableHead>
              <TableHead className="text-right">Nota</TableHead>
              <TableHead>Entrada</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visiveis.length === 0 && (
              <TableRow>
                <TableCell colSpan={10} className="text-center text-muted-foreground py-10">
                  Nenhum lead com esses filtros.
                </TableCell>
              </TableRow>
            )}
            {visiveis.map((lead) => {
              const etapa = etapaDoLead(lead.status)
              const canal = getCanalBadge(lead.origem, lead.source)
              const veic = lead.veiculo_id ? veiculosMap[lead.veiculo_id] : null
              const veiculo =
                lead.carro_modelo ||
                lead.veiculo_interesse ||
                (veic ? `${veic.marca} ${veic.modelo}` : '')
              return (
                <TableRow
                  key={lead.id}
                  className="cursor-pointer"
                  onClick={() => (selecionando ? onAlternarSelecao?.(lead.id) : onSelectLead(lead))}
                >
                  {selecionando && (
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selecionados.has(lead.id)}
                        readOnly
                        aria-label="Selecionar lead"
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <div className="flex items-center gap-1.5 font-semibold">
                      {getOriginIcon(lead.origem || lead.source)}
                      <span className="truncate max-w-[200px]">{lead.nome || 'Sem nome'}</span>
                      {mensagemNova.has(lead.id) && (
                        <Badge className="text-[9px] px-1.5 h-4 bg-green-600 text-white">
                          Nova mensagem
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(tagsPorLead[lead.id] ?? []).map((t) => (
                        <TagChip key={t.id} tag={t} />
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{lead.telefone || '—'}</TableCell>
                  <TableCell className="text-muted-foreground max-w-[200px] truncate">
                    {veiculo || '—'}
                  </TableCell>
                  <TableCell>
                    <Badge className={cn('text-[10px] h-5 font-medium', etapa.badge)}>
                      {etapa.title}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge className={cn('text-[10px] h-5 font-medium', canal.className)}>
                      {canal.label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {lead.responsavel_id
                      ? usuariosMap[lead.responsavel_id] || '—'
                      : 'Sem responsável'}
                  </TableCell>
                  <TableCell className="text-right font-semibold">{lead.ai_score ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {lead.created_at
                      ? new Date(lead.created_at).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {leads.length > limite && (
          <div className="p-3 border-t flex justify-center">
            <Button variant="outline" size="sm" onClick={() => setLimite((l) => l + POR_PAGINA)}>
              Carregar mais ({leads.length - limite} restantes)
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
