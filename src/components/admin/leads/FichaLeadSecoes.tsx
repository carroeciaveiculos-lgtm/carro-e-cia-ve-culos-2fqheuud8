import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CalendarClock, CalendarCheck, Tag as IconeTag, ListTodo, Megaphone } from 'lucide-react'
import { ETAPAS_LEAD, etapaDoLead } from '@/lib/lead-etapas'
import { getCanalBadge } from '@/lib/lead-canal'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import { useLeadTags } from '@/hooks/use-lead-tags'
import { usePermissoes } from '@/hooks/use-permissoes'
import type { Tag } from '@/lib/lead-tags'
import { getCampanhaDoLead } from '@/services/funil'
import { adicionarTagAoLead, removerTagDoLead, mensagemErroTag } from '@/services/tags'
import { Button } from '@/components/ui/button'
import {
  ReagendarModal,
  type AgendamentoParaReagendar,
} from '@/components/admin/agendamentos/ReagendarModal'
import { TagChip } from './TagChip'
import { MiniaturaAnuncio } from './MiniaturaAnuncio'
import {
  EVENTO_FOLLOWUPS,
  dataDoFollowup,
  listarFollowupsDoLead,
  marcarFollowupConcluido,
} from '@/services/followups'

// Blocos da ficha do lead no estilo da tela "Editar Lead" do Skalo (09/12/2026).
// Campos que ainda não têm coluna no banco aparecem desligados, com a dica "Em breve".

const cartao = 'bg-card p-4 rounded-xl border shadow-sm space-y-3'
const tituloCartao = 'text-xs font-bold text-muted-foreground uppercase block border-b pb-2'

// Canais que o operador pode escolher (o Skalo tem 33; estes são os que a loja usa).
// O valor é o texto que fica em leads.origem; getCanalBadge reconhece todos.
const CANAIS: { value: string; label: string }[] = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'facebook_ads', label: 'Meta Ads (Facebook)' },
  { value: 'instagram_ads', label: 'Meta Ads (Instagram)' },
  { value: 'google_ads', label: 'Google Ads' },
  { value: 'olx', label: 'OLX' },
  { value: 'webmotors', label: 'Webmotors' },
  { value: 'napista', label: 'NaPista' },
  { value: 'mercadolivre', label: 'Mercado Livre' },
  { value: 'icarros', label: 'iCarros' },
  { value: 'site', label: 'Site da loja' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'manual', label: 'Cadastro manual' },
  { value: 'indicacao', label: 'Indicação' },
  { value: 'cliente_de_porta', label: 'Cliente de porta' },
  { value: 'ligacao', label: 'Ligação' },
]

function CampoSalvaAoSair({
  rotulo,
  valor,
  onSalvar,
  placeholder,
  desligado,
  dica,
  mascara,
}: {
  rotulo: string
  valor: string | null | undefined
  onSalvar?: (novo: string | null) => void
  placeholder?: string
  desligado?: boolean
  dica?: string
  mascara?: (texto: string) => string
}) {
  const [texto, setTexto] = useState(valor ?? '')
  useEffect(() => {
    setTexto(valor ?? '')
  }, [valor])

  return (
    <div title={desligado ? `Em breve — ${dica ?? ''}` : undefined}>
      <Label className="text-xs text-muted-foreground mb-1 block">{rotulo}</Label>
      <Input
        value={texto}
        disabled={desligado}
        placeholder={placeholder}
        className="h-8 text-sm bg-muted/50"
        onChange={(e) => setTexto(mascara ? mascara(e.target.value) : e.target.value)}
        onBlur={() => {
          const limpo = texto.trim()
          if (limpo !== (valor ?? '')) onSalvar?.(limpo === '' ? null : limpo)
        }}
      />
    </div>
  )
}

const mascaraCpf = (t: string) => {
  const d = t.replace(/\D/g, '').slice(0, 11)
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2')
}

export function FichaDados({
  lead,
  vendedores,
  onFieldUpdate,
  onPerdido,
  pausaIa,
}: {
  lead: any
  vendedores: { id: string; nome: string }[]
  onFieldUpdate: (field: string, value: any) => void
  onPerdido: () => void
  pausaIa: { por: string; em: string } | null
}) {
  const { podeAtribuir } = usePermissoes()
  const [campanha, setCampanha] = useState<string | null>(null)
  useEffect(() => {
    let ativo = true
    setCampanha(null)
    getCampanhaDoLead(lead).then((nome) => {
      if (ativo) setCampanha(nome)
    })
    return () => {
      ativo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id, lead.anuncio_id, lead.campanha_id])
  const origemAtual = (lead.origem || lead.source || '') as string
  const canalConhecido = CANAIS.some((c) => c.value === origemAtual)
  const etapa = etapaDoLead(lead.status)
  const nomeResponsavel = vendedores.find((v) => v.id === lead.responsavel_id)?.nome

  return (
    <div className={cartao}>
      <Label className={tituloCartao}>Dados do lead</Label>

      {(lead.anuncio_titulo || lead.anuncio_texto || lead.anuncio_thumbnail_url) && (
        <div className="text-xs text-indigo-700 dark:text-indigo-300 flex items-start gap-2 bg-indigo-50 dark:bg-indigo-950/30 rounded-md p-2">
          {lead.anuncio_thumbnail_url ? (
            <MiniaturaAnuncio
              imagem={lead.anuncio_thumbnail_url}
              titulo={lead.anuncio_titulo}
              texto={lead.anuncio_texto}
              video={lead.anuncio_video_url}
              className="h-14 w-14"
            />
          ) : (
            <Megaphone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>
            Origem: anúncio{lead.anuncio_titulo ? `: ${lead.anuncio_titulo}` : ''}
            {lead.anuncio_thumbnail_url && (
              <span className="block text-muted-foreground mt-0.5">
                Toque na imagem para ampliar.
              </span>
            )}
          </span>
        </div>
      )}

      {campanha && (
        <p className="text-xs text-muted-foreground">
          Campanha: <span className="font-medium text-foreground">{campanha}</span>
        </p>
      )}

      <CampoSalvaAoSair
        rotulo="Nome"
        valor={lead.nome}
        onSalvar={(v) => v && onFieldUpdate('nome', v)}
      />
      <CampoSalvaAoSair
        rotulo="CPF"
        valor={lead.cpf}
        placeholder="000.000.000-00"
        mascara={mascaraCpf}
        onSalvar={(v) => onFieldUpdate('cpf', v)}
      />
      <CampoSalvaAoSair
        rotulo="Telefone"
        valor={lead.telefone}
        onSalvar={(v) => onFieldUpdate('telefone', v)}
      />
      <CampoSalvaAoSair
        rotulo="Telefone secundário"
        valor={lead.telefone_secundario}
        placeholder="(00) 00000-0000"
        onSalvar={(v) => onFieldUpdate('telefone_secundario', v)}
      />
      <CampoSalvaAoSair
        rotulo="Instagram"
        valor={lead.instagram}
        placeholder="@usuario"
        onSalvar={(v) => onFieldUpdate('instagram', v)}
      />
      <CampoSalvaAoSair
        rotulo="E-mail"
        valor={lead.email}
        onSalvar={(v) => onFieldUpdate('email', v)}
      />

      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Canal de origem</Label>
        <Select value={origemAtual || undefined} onValueChange={(v) => onFieldUpdate('origem', v)}>
          <SelectTrigger className="h-8 text-sm">
            <SelectValue placeholder="Escolha o canal" />
          </SelectTrigger>
          <SelectContent>
            {!canalConhecido && origemAtual && (
              <SelectItem value={origemAtual}>{getCanalBadge(origemAtual).label}</SelectItem>
            )}
            {CANAIS.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Etapa</Label>
        <Select
          value={etapa.id === '__sem_etapa__' ? undefined : etapa.id}
          onValueChange={(v) => (v === 'perdido' ? onPerdido() : onFieldUpdate('status', v))}
        >
          <SelectTrigger className="h-8 text-sm">
            <SelectValue placeholder="Sem etapa" />
          </SelectTrigger>
          <SelectContent>
            {ETAPAS_LEAD.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Responsável</Label>
        {podeAtribuir ? (
          <Select
            value={lead.responsavel_id || 'nenhum'}
            onValueChange={(v) => onFieldUpdate('responsavel_id', v === 'nenhum' ? null : v)}
          >
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder="Escolha um vendedor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nenhum">Sem dono</SelectItem>
              {vendedores.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p
            className="h-8 flex items-center text-sm font-medium"
            title="Só gerente e administrador atribuem lead a um colaborador."
          >
            {nomeResponsavel || 'Sem dono'}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Temperatura</span>
        <span
          className="font-semibold capitalize"
          title="Definida pela nota: até 30 frio, de 31 a 50 morno, acima de 50 quente."
        >
          {lead.temperatura || '—'}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Status da IA</span>
        <span
          className={cn(
            'font-semibold text-right',
            lead.ai_enabled === false
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-green-700 dark:text-green-400',
          )}
        >
          {lead.ai_enabled === false
            ? pausaIa
              ? `Pausada por ${pausaIa.por} em ${new Date(pausaIa.em).toLocaleString('pt-BR', {
                  timeZone: 'America/Sao_Paulo',
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Pausada'
            : 'Ativa'}
        </span>
      </div>
    </div>
  )
}

// "O que formou essa nota", como no Skalo. A nota em si já aparece no medidor do painel.
export function FichaNotaDetalhe({ lead }: { lead: any }) {
  const linhas: { motivo: string; pontos: number }[] = Array.isArray(lead.score_detalhe)
    ? lead.score_detalhe
    : []
  if (linhas.length === 0) return null
  return (
    <div className={cartao}>
      <Label className={tituloCartao}>O que formou essa nota</Label>
      <ul className="space-y-1 text-xs">
        {linhas.map((l) => (
          <li key={l.motivo} className="flex justify-between gap-2">
            <span>{l.motivo}</span>
            <span
              className={
                l.pontos >= 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }
            >
              {l.pontos > 0 ? `+${l.pontos}` : l.pontos}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const formatarDataHora = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'

// Agendamento e visita do lead (vêm da tabela agendamentos_visita).
export function FichaAgenda({ leadId }: { leadId: string }) {
  const [itens, setItens] = useState<Omit<AgendamentoParaReagendar, 'nomeCliente'>[]>([])
  const [versao, setVersao] = useState(0)
  const [reagendando, setReagendando] = useState<AgendamentoParaReagendar | null>(null)

  useEffect(() => {
    let ativo = true
    supabase
      .from('agendamentos_visita')
      .select('id, data_hora, status, tipo, observacoes')
      .eq('lead_id', leadId)
      .order('data_hora', { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (ativo) setItens(data ?? [])
      })
    return () => {
      ativo = false
    }
  }, [leadId, versao])

  const proximo = itens.find((i) => i.status === 'agendado')
  // Sem horário em aberto, dá para reagendar a falta mais recente (a lista vem do mais novo).
  const reagendavel = proximo ?? (itens[0]?.status === 'nao_compareceu' ? itens[0] : undefined)
  const realizada = itens.find((i) => i.status === 'realizado' || i.status === 'compareceu')

  return (
    <div className={cartao}>
      <Label className={tituloCartao}>Agendamento e visita</Label>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CalendarClock className="w-3.5 h-3.5" /> Agendamento
        </span>
        <span className="font-medium">
          {proximo ? formatarDataHora(proximo.data_hora) : 'Nenhum'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CalendarCheck className="w-3.5 h-3.5" /> Visita
        </span>
        <span className="font-medium">
          {realizada ? formatarDataHora(realizada.data_hora) : 'Ainda não realizada'}
        </span>
      </div>
      {reagendavel && (
        <Button
          size="sm"
          variant="outline"
          className="w-full h-8 text-xs"
          onClick={() => setReagendando(reagendavel)}
        >
          <CalendarClock className="w-3.5 h-3.5 mr-1" /> Reagendar
        </Button>
      )}
      <ReagendarModal
        agendamento={reagendando}
        onFechar={() => setReagendando(null)}
        onConcluido={() => {
          setReagendando(null)
          setVersao((v) => v + 1)
        }}
      />
    </div>
  )
}

export function FichaObservacoes({
  lead,
  onFieldUpdate,
}: {
  lead: any
  onFieldUpdate: (field: string, value: any) => void
}) {
  const [texto, setTexto] = useState(lead.observacoes ?? '')
  useEffect(() => {
    setTexto(lead.observacoes ?? '')
  }, [lead.id, lead.observacoes])

  return (
    <div className={cartao}>
      <Label className={tituloCartao}>Observações</Label>
      <Textarea
        value={texto}
        rows={3}
        placeholder="Anotações da equipe sobre este lead"
        className="text-sm bg-muted/50"
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => {
          if (texto !== (lead.observacoes ?? '')) onFieldUpdate('observacoes', texto || null)
        }}
      />
    </div>
  )
}

// Tags: a tabela ainda não existe (Fase 2 do plano). O bloco aparece desligado.
export function FichaTags({ leadId }: { leadId: string }) {
  const { toast } = useToast()
  const { tags, tagsPorLead, disponivel, recarregar } = useLeadTags()
  const marcadas = new Set((tagsPorLead[leadId] ?? []).map((t) => t.id))

  const alternar = async (tag: Tag) => {
    const { error } = marcadas.has(tag.id)
      ? await removerTagDoLead(leadId, tag.id)
      : await adicionarTagAoLead(leadId, tag.id)
    if (error) {
      toast({ title: mensagemErroTag(error), variant: 'destructive' })
      return
    }
    recarregar()
  }

  if (!disponivel) return null
  return (
    <div className={cartao}>
      <Label className={tituloCartao}>Tags</Label>
      {tags.length === 0 ? (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <IconeTag className="w-3.5 h-3.5" /> Nenhuma tag criada. Use "Gerenciar Tags" no quadro.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => alternar(t)}
              title={marcadas.has(t.id) ? 'Clique para tirar' : 'Clique para marcar'}
              className={cn(
                'rounded transition-opacity',
                marcadas.has(t.id) ? 'ring-2 ring-foreground/60' : 'opacity-50 hover:opacity-100',
              )}
            >
              <TagChip tag={t} className="h-5 text-[11px] px-2" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// Tarefas do lead: os retornos (follow-ups) agendados pelo calendário da conversa. Desde
// 16/12/2026 o responsável é avisado na hora (sino + celular) e pode marcar como feito aqui.
export function FichaTarefas({ leadId }: { leadId: string }) {
  const { toast } = useToast()
  const [itens, setItens] = useState<
    { id: string; data_agendada: string; lembrete: string | null; concluido: boolean | null }[]
  >([])

  useEffect(() => {
    let ativo = true
    const carregar = () =>
      listarFollowupsDoLead(leadId).then(({ data }) => {
        if (ativo) setItens((data as any[]) ?? [])
      })
    carregar()
    window.addEventListener(EVENTO_FOLLOWUPS, carregar)
    return () => {
      ativo = false
      window.removeEventListener(EVENTO_FOLLOWUPS, carregar)
    }
  }, [leadId])

  const alternar = async (id: string, concluido: boolean) => {
    const { error } = await marcarFollowupConcluido(id, concluido)
    if (error) {
      toast({ title: 'Não foi possível atualizar o retorno', variant: 'destructive' })
      return
    }
    setItens((lista) => lista.map((i) => (i.id === id ? { ...i, concluido } : i)))
  }

  return (
    <div className={cartao}>
      <Label className={tituloCartao}>Tarefas</Label>
      {itens.length === 0 ? (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <ListTodo className="w-3.5 h-3.5" /> Nenhum retorno agendado. Use o calendário da conversa
          para agendar.
        </p>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {itens.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!i.concluido}
                  onChange={(e) => alternar(i.id, e.target.checked)}
                  title="Marcar como feito"
                />
                <span
                  className={cn('truncate', i.concluido && 'line-through text-muted-foreground')}
                >
                  {i.lembrete || 'Retorno de contato'}
                </span>
              </label>
              <span className="text-muted-foreground shrink-0">
                {formatarDataHora(dataDoFollowup(i.data_agendada).toISOString())}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
