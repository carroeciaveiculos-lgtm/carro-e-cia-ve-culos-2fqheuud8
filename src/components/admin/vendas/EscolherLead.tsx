import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MOTIVOS_SEM_LEAD } from '@/lib/negociacao'
import { lerDataBanco } from '@/lib/dashboard-metricas'
import { etapaDoLead } from '@/lib/lead-etapas'
import type { LeadCandidato } from '@/lib/vendas-pares'
import { buscarLeadsParaVenda } from '@/services/vendas-lead'
import { mensagemErroAmigavel } from '@/lib/friendly-error'

export interface EscolhaLead {
  lead: LeadCandidato | null
  motivoSemLead: string
  /** Escrito pela pessoa quando o motivo é "Outro motivo". */
  motivoTexto: string
}

export const ESCOLHA_VAZIA: EscolhaLead = { lead: null, motivoSemLead: '', motivoTexto: '' }

interface Props {
  escolha: EscolhaLead
  onChange: (e: EscolhaLead) => void
  /** Leads sugeridos (só sugestão: precisa clicar). */
  sugestoes?: LeadCandidato[]
}

export function EscolherLead({ escolha, onChange, sugestoes = [] }: Props) {
  const [busca, setBusca] = useState('')
  const [achados, setAchados] = useState<LeadCandidato[]>([])
  const [erro, setErro] = useState('')
  const [buscando, setBuscando] = useState(false)
  const termo = busca.trim()

  useEffect(() => {
    if (termo.length < 2) {
      setAchados([])
      setBuscando(false)
      return
    }
    let ativo = true
    setBuscando(true)
    const espera = setTimeout(async () => {
      const { data, error } = await buscarLeadsParaVenda(termo)
      if (!ativo) return
      setErro(error ? mensagemErroAmigavel(error) : '')
      setAchados(data || [])
      setBuscando(false)
    }, 350)
    return () => {
      ativo = false
      clearTimeout(espera)
    }
  }, [termo])

  if (escolha.lead) {
    return (
      <div className="flex items-center gap-2 border border-blue-500 bg-blue-50 dark:bg-blue-950/40 rounded-md px-3 py-2">
        <DadosLead lead={escolha.lead} />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange({ ...escolha, lead: null })}
        >
          Trocar
        </Button>
      </div>
    )
  }

  const lista = termo.length >= 2 ? achados : sugestoes
  return (
    <div className="space-y-2">
      <Input
        aria-label="Buscar lead"
        placeholder="Buscar lead por nome, telefone ou carro..."
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      {termo.length < 2 && sugestoes.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Leads que perguntaram por este modelo. Confira antes de escolher:
        </p>
      )}
      <div className="max-h-44 overflow-y-auto space-y-1">
        {lista.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => onChange({ ...ESCOLHA_VAZIA, lead: l })}
            className="w-full text-left border rounded-md px-3 py-2 hover:bg-muted"
          >
            <DadosLead lead={l} />
          </button>
        ))}
      </div>
      {termo.length >= 2 && !buscando && lista.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {erro || 'Nenhum lead encontrado entre os que você pode ver.'}
        </p>
      )}
      <div>
        <Label className="text-xs">Venda sem lead? Diga de onde veio o cliente</Label>
        <Select
          value={escolha.motivoSemLead}
          onValueChange={(v) => onChange({ ...escolha, lead: null, motivoSemLead: v })}
        >
          <SelectTrigger aria-label="Motivo da venda sem lead">
            <SelectValue placeholder="Escolha o motivo" />
          </SelectTrigger>
          <SelectContent>
            {MOTIVOS_SEM_LEAD.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {escolha.motivoSemLead === 'outro' && (
          <div className="mt-2">
            <Input
              aria-label="Qual foi o motivo?"
              placeholder="Qual foi o motivo? Ex.: feirão, parceiro da loja"
              maxLength={120}
              value={escolha.motivoTexto}
              onChange={(e) => onChange({ ...escolha, motivoTexto: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Obrigatório. Não escreva nome, CPF nem telefone.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function DadosLead({ lead }: { lead: LeadCandidato }) {
  const chegou = lerDataBanco(lead.created_at)?.toLocaleDateString('pt-BR')
  return (
    <span className="block flex-1 min-w-0 text-sm">
      <span className="font-medium">{lead.nome || 'Sem nome'}</span>
      <span className="text-muted-foreground">
        {lead.telefone ? ` · final ${lead.telefone.replace(/\D/g, '').slice(-4)}` : ''}
        {` · ${etapaDoLead(lead.status).title}`}
        {chegou ? ` · chegou em ${chegou}` : ''}
      </span>
      {lead.veiculo_interesse && (
        <span className="block text-xs text-muted-foreground truncate">
          Interesse: {lead.veiculo_interesse}
        </span>
      )}
    </span>
  )
}
