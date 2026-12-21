import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { normalizeValue } from '@/lib/ml-normalize'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { VendaFechadaModal } from '@/components/admin/leads/VendaFechadaModal'
import {
  CheckCircle2,
  XCircle,
  Trash,
  Car,
  Bot,
  Activity,
  Zap,
  AlertTriangle,
  FileText,
  Search,
  MessageSquare,
  Sparkles,
} from 'lucide-react'
import { LeadHistorico } from './LeadHistorico'
import { FichaDadosCliente } from './FichaDadosCliente'
import { IniciarComIaDialog } from './IniciarComIaDialog'
import {
  FichaAgenda,
  FichaDados,
  FichaNotaDetalhe,
  FichaObservacoes,
  FichaTags,
  FichaTarefas,
} from './FichaLeadSecoes'
import { getUltimaPausaIa } from '@/services/leads'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  FAIXAS_ORCAMENTO,
  INTENCOES,
  PAGAMENTOS_LEAD,
  normalizarPagamento,
  querFinanciar,
  type Opcao,
} from '@/lib/negociacao'

// Painel "Gestão do Lead" — extraído da COLUMN 3 de Leads.tsx (15/09/2026)
// pra ficar disponível também no Conversador (Conversas.tsx), que não tinha
// nada disso. Motivo: Adriana reportou "não encontrei a opção de editar
// lead" porque essa tela é a que ela mais usa no dia a dia e não tinha o
// painel. Ver docs/leads-e-sdr.md.
//
// "Perdido" não muda o status direto — chama onPerdido() pra quem estiver
// usando o componente abrir o MotivoPerdaModal antes (mesmo fluxo do
// drag-and-drop no Kanban). Antes esse botão pulava o motivo.
interface LeadManagementPanelProps {
  lead: any
  veiculosMap: Record<string, any>
  onFieldUpdate: (field: string, value: any) => void
  onPerdido: () => void
  onDelete: () => void
  // Celular: a tela abre o painel numa gaveta e troca a largura fixa por w-full.
  className?: string
}

export function LeadManagementPanel({
  lead,
  veiculosMap,
  onFieldUpdate: onFieldUpdateBruto,
  onPerdido,
  onDelete,
  className,
}: LeadManagementPanelProps) {
  const navigate = useNavigate()
  const [iniciarIaAberto, setIniciarIaAberto] = useState(false)
  const { toast } = useToast()

  const [isVeiculoModalOpen, setIsVeiculoModalOpen] = useState(false)
  // "Venda fechada" pede o carro vendido antes de gravar (15/12/2026), como o
  // "Perdido" pede o motivo. Vale para o botão e para a troca de etapa.
  const [vendaAberta, setVendaAberta] = useState(false)
  const onFieldUpdate = (field: string, value: any) => {
    if (field === 'status' && value === 'fechado' && lead?.status !== 'fechado') {
      setVendaAberta(true)
      return
    }
    onFieldUpdateBruto(field, value)
  }
  const [searchVeiculo, setSearchVeiculo] = useState('')
  const [veiculosBusca, setVeiculosBusca] = useState<any[]>([])
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const [hasSimulation, setHasSimulation] = useState(false)
  const [vendedores, setVendedores] = useState<{ id: string; nome: string }[]>([])
  const [pausaIa, setPausaIa] = useState<{ por: string; em: string } | null>(null)

  // "Pausada por <quem> em <data>" no Status da IA (vem do histórico do lead).
  useEffect(() => {
    setPausaIa(null)
    if (!lead?.id || lead.ai_enabled !== false) return
    let ativo = true
    getUltimaPausaIa(lead.id).then((p) => {
      if (ativo) setPausaIa(p)
    })
    return () => {
      ativo = false
    }
  }, [lead?.id, lead?.ai_enabled])

  // Lista de quem pode ser responsável pelo lead. Antes não havia nenhum
  // jeito de preencher leads.responsavel_id (0 de 117 leads tinham dono em
  // 28/09/2026), o que deixava o ROI por vendedor e o aviso ao responsável
  // sem efeito.
  useEffect(() => {
    supabase
      .from('usuarios')
      .select('id, nome')
      .eq('ativo', true)
      .order('nome')
      .then(({ data }) => setVendedores(data || []))
  }, [])

  const linkedVeiculo = lead?.veiculo_id ? veiculosMap[lead.veiculo_id] : null
  // Carro que o sistema reconheceu pelo texto do anúncio (só quando um único combina).
  const interesseNoEstoque = lead?.veiculo_interesse_id
    ? veiculosMap[lead.veiculo_interesse_id]
    : null

  useEffect(() => {
    const checkSimulation = async () => {
      if (!lead?.telefone) {
        setHasSimulation(false)
        return
      }
      const cleanPhone = lead.telefone.replace(/\D/g, '')
      const { data } = await supabase
        .from('simulacoes')
        .select('id')
        .eq('cliente_telefone', cleanPhone)
        .maybeSingle()
      setHasSimulation(!!data)
    }
    checkSimulation()
  }, [lead?.id, lead?.telefone])

  useEffect(() => {
    if (!isVeiculoModalOpen) return
    const fetchVeiculos = async () => {
      let q = supabase.from('veiculos').select('*').eq('status', 'disponivel')
      if (searchVeiculo)
        q = q.ilike('busca_normalizada', `%${normalizeValue(searchVeiculo) || ''}%`)
      const { data } = await q.limit(20)
      if (data) setVeiculosBusca(data)
    }
    fetchVeiculos()
  }, [isVeiculoModalOpen, searchVeiculo])

  const generateAndSendProposal = async () => {
    if (!lead || !linkedVeiculo || !lead.telefone) {
      toast({ title: 'Vincule um veículo e telefone para gerar proposta.', variant: 'destructive' })
      return
    }
    setIsGeneratingPdf(true)
    try {
      const { data, error } = await supabase.functions.invoke('gerar-pdf-proposta', {
        body: { veiculo: linkedVeiculo, cliente: lead },
      })
      if (error) throw error
      if (data?.url) {
        const cleanPhone = lead.telefone.replace(/\D/g, '')
        await supabase.functions.invoke('send-whatsapp', {
          body: {
            action: 'document',
            to: cleanPhone,
            documentUrl: data.url,
            filename: `Proposta_${linkedVeiculo.modelo.replace(/\s+/g, '_')}.pdf`,
            text: `Olá ${lead.nome}, segue a proposta do ${linkedVeiculo.modelo}!`,
            leadId: lead.id,
            origem: 'atendente',
          },
        })
        toast({ title: 'Proposta enviada por WhatsApp!' })
      }
    } catch (err: any) {
      toast({ title: 'Erro ao gerar proposta', description: err.message, variant: 'destructive' })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  if (!lead) return null

  return (
    <div className={cn('w-[30%] min-w-[320px] bg-muted flex flex-col h-full shrink-0', className)}>
      <ScrollArea className="flex-1 p-4">
        <div className="flex gap-2 mb-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => navigate(`/admin/conversas?lead_id=${lead.id}`)}
          >
            <MessageSquare className="w-4 h-4 mr-1" /> Abrir Conversa
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={!lead.telefone}
            title={lead.telefone ? undefined : 'Este lead não tem telefone cadastrado.'}
            onClick={() => setIniciarIaAberto(true)}
          >
            <Sparkles className="w-4 h-4 mr-1" /> Iniciar com IA
          </Button>
          <IniciarComIaDialog
            lead={lead}
            open={iniciarIaAberto}
            onOpenChange={setIniciarIaAberto}
          />
        </div>
        {lead.status === 'agendamento' && (
          <Button
            size="sm"
            className="w-full mb-2 bg-indigo-600 hover:bg-indigo-700"
            onClick={() => onFieldUpdate('status', 'visita')}
          >
            <Car className="w-4 h-4 mr-1" /> Cliente chegou
          </Button>
        )}
        <div className="flex gap-2 mb-4">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/60"
            onClick={() => onFieldUpdate('status', 'fechado')}
          >
            <CheckCircle2 className="w-4 h-4 mr-1" /> Venda Fechada
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/60 border-red-200 dark:border-red-800 flex-1"
            onClick={onPerdido}
          >
            <XCircle className="w-4 h-4 mr-1" /> Perdido
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-muted-foreground hover:bg-muted px-2"
            onClick={onDelete}
          >
            <Trash className="w-4 h-4" />
          </Button>
        </div>

        <div className="bg-card p-3 rounded-xl border shadow-sm flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-blue-600 dark:text-blue-300" />
            <span className="text-sm font-semibold text-foreground">Assistente Clara (IA)</span>
          </div>
          <Switch
            checked={lead.ai_enabled ?? true}
            onCheckedChange={(v) => {
              onFieldUpdate('ai_enabled', v)
              // O banco já apaga a marca de pausa ao mexer no botão; aqui só reflete na tela na hora.
              if (lead.ai_desligada_auto_em) onFieldUpdate('ai_desligada_auto_em', null)
            }}
          />
        </div>
        {/* 11/11/2026: pausa automática (atendente respondeu por texto). Mexer no botão acima já
            apaga a marca (gatilho no banco); "Manter desligada" apaga só a marca, sem religar. */}
        {lead.ai_enabled === false && lead.ai_desligada_auto_em && (
          <div className="-mt-3 mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-300">
            <p className="mb-2">
              Clara <strong>pausada</strong> porque um atendente respondeu por texto. Se o cliente
              escrever e ficar 2 h sem resposta, ela volta sozinha.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-amber-300 dark:border-amber-800 bg-card text-xs"
              onClick={() => onFieldUpdate('ai_desligada_auto_em', null)}
            >
              Manter desligada
            </Button>
          </div>
        )}

        <div className="mb-4">
          <FichaDados
            lead={lead}
            vendedores={vendedores}
            onFieldUpdate={onFieldUpdate}
            onPerdido={onPerdido}
            pausaIa={pausaIa}
          />
        </div>

        {/* AI Qualification Widget */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-4 rounded-xl shadow-md mb-4 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 p-2 opacity-20">
            <Zap className="w-16 h-16" />
          </div>
          <h4 className="text-xs font-bold text-slate-300 uppercase mb-3 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" /> Esquenta Lead (IA)
          </h4>
          <div className="flex items-center gap-4">
            <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
              <svg className="w-full h-full transform -rotate-90">
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  stroke="currentColor"
                  strokeWidth="6"
                  fill="none"
                  className="text-foreground"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  stroke="currentColor"
                  strokeWidth="6"
                  fill="none"
                  strokeDasharray="175.93"
                  strokeDashoffset={
                    175.93 -
                    (175.93 *
                      (lead.ai_score ||
                        (lead.temperatura === 'quente'
                          ? 90
                          : lead.temperatura === 'morno'
                            ? 60
                            : 30))) /
                      100
                  }
                  className={cn(
                    'transition-all duration-1000',
                    lead.temperatura === 'quente'
                      ? 'text-red-500'
                      : lead.temperatura === 'morno'
                        ? 'text-amber-500'
                        : 'text-blue-500',
                  )}
                />
              </svg>
              <span className="absolute text-sm font-bold">
                {lead.ai_score ||
                  (lead.temperatura === 'quente' ? 90 : lead.temperatura === 'morno' ? 60 : 30)}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] text-slate-300 line-clamp-2 leading-tight">
                {lead.ai_summary ||
                  'Nota calculada pelo sistema: veículo de interesse, mensagens trocadas, e-mail, visita agendada e origem em anúncio.'}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <FichaNotaDetalhe lead={lead} />
          <FichaDadosCliente lead={lead} />
          <FichaAgenda leadId={lead.id} />
          <div className="bg-card p-4 rounded-xl border shadow-sm space-y-3">
            <div className="flex justify-between items-center border-b pb-2">
              <Label className="text-xs font-bold text-muted-foreground uppercase">
                Veículo de Interesse
              </Label>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-xs text-blue-600 dark:text-blue-300 px-2 hover:bg-blue-50 dark:hover:bg-blue-950/60"
                onClick={() => setIsVeiculoModalOpen(true)}
              >
                <Search className="w-3 h-3" />
              </Button>
            </div>
            {linkedVeiculo ? (
              <div>
                <p className="font-bold text-sm text-foreground">
                  {linkedVeiculo.marca} {linkedVeiculo.modelo}
                </p>
                <p className="text-xs text-muted-foreground mb-3">
                  {linkedVeiculo.ano_fabricacao}/{linkedVeiculo.ano_modelo}
                </p>
                <Button
                  className="w-full bg-slate-800 hover:bg-slate-900"
                  size="sm"
                  onClick={generateAndSendProposal}
                  disabled={isGeneratingPdf}
                >
                  <FileText className="w-4 h-4 mr-2" /> Gerar Proposta PDF Automática
                </Button>
              </div>
            ) : (
              <p className="text-sm font-medium text-foreground">
                {lead.carro_modelo || lead.veiculo_interesse || 'Não especificado'}
                {interesseNoEstoque && (
                  <span className="block text-xs font-normal text-muted-foreground mt-1">
                    No estoque: {interesseNoEstoque.marca} {interesseNoEstoque.modelo}{' '}
                    {interesseNoEstoque.ano_modelo}. Se não for este, escolha o carro certo no botão
                    acima.
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="bg-card p-4 rounded-xl border shadow-sm space-y-4">
            <Label className="text-xs font-bold text-muted-foreground uppercase block border-b pb-2">
              Ficha de Negociação (Auto-fill IA)
            </Label>
            <div className="space-y-3">
              <SelectFicha
                rotulo="O que o cliente quer"
                vazio="Não identificada"
                opcoes={INTENCOES}
                valor={lead.intencao || ''}
                onChange={(v) => onFieldUpdate('intencao', v)}
              />
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Cidade</Label>
                <Input
                  aria-label="Cidade do cliente"
                  value={lead.cidade || ''}
                  onChange={(e) => onFieldUpdate('cidade', e.target.value || null)}
                  placeholder="Só a cidade. Ex: Uberaba"
                  maxLength={80}
                  className="h-8 text-sm bg-muted focus-visible:ring-blue-500"
                />
              </div>
              <SelectFicha
                rotulo="Faixa de orçamento"
                vazio="Não informada"
                opcoes={FAIXAS_ORCAMENTO}
                valor={lead.faixa_orcamento || ''}
                onChange={(v) => onFieldUpdate('faixa_orcamento', v)}
              />
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Carro na Troca</Label>
                <Input
                  value={lead.trade_in_car || ''}
                  onChange={(e) => onFieldUpdate('trade_in_car', e.target.value)}
                  placeholder="Ex: Honda Civic 2020"
                  className="h-8 text-sm bg-muted focus-visible:ring-blue-500"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Valor de Entrada</Label>
                <Input
                  value={lead.faixa_preco || ''}
                  onChange={(e) => onFieldUpdate('faixa_preco', e.target.value)}
                  placeholder="Ex: R$ 20.000"
                  className="h-8 text-sm bg-muted focus-visible:ring-blue-500"
                />
              </div>
              <SelectFicha
                rotulo="Forma de pagamento"
                vazio="Não informada"
                opcoes={PAGAMENTOS_LEAD}
                valor={normalizarPagamento(lead.forma_pagamento || lead.payment_method)}
                onChange={(v) => onFieldUpdate('forma_pagamento', v)}
              />
            </div>
          </div>

          <FichaObservacoes lead={lead} onFieldUpdate={onFieldUpdate} />
          <FichaTags leadId={lead.id} />
          <FichaTarefas leadId={lead.id} />

          <div
            className={cn(
              'p-4 rounded-xl border transition-colors',
              querFinanciar(lead) && !hasSimulation
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-100 dark:border-blue-800',
            )}
          >
            <h4
              className={cn(
                'font-bold text-sm mb-2 flex items-center gap-2',
                querFinanciar(lead) && !hasSimulation
                  ? 'text-red-800 dark:text-red-300 animate-pulse'
                  : 'text-blue-800 dark:text-blue-300',
              )}
            >
              {querFinanciar(lead) && !hasSimulation && (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              Simulador de Financiamento
            </h4>
            {querFinanciar(lead) && !hasSimulation && (
              <p className="text-xs text-red-600 dark:text-red-300 mb-3 font-medium">
                Lead interessado em financiamento, mas sem simulação iniciada!
              </p>
            )}
            <Button
              className={cn(
                'w-full',
                querFinanciar(lead) && !hasSimulation
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white',
              )}
              size="sm"
              onClick={() =>
                navigate(
                  `/admin/financiamento?lead_id=${lead.id}&veiculo_id=${lead.veiculo_id || ''}`,
                )
              }
            >
              Abrir Simulador Completo
            </Button>
          </div>
          <LeadHistorico leadId={lead.id} />
        </div>
      </ScrollArea>

      <VendaFechadaModal
        leadId={vendaAberta ? lead.id : null}
        veiculoSugeridoId={lead.veiculo_id || lead.veiculo_interesse_id}
        onCancel={() => setVendaAberta(false)}
        onConcluido={(veiculoId) => {
          setVendaAberta(false)
          // Já gravado pelo modal; isto atualiza a tela (gravar de novo não muda nada).
          onFieldUpdateBruto('status', 'fechado')
          if (veiculoId) onFieldUpdateBruto('veiculo_id', veiculoId)
        }}
      />

      <Dialog open={isVeiculoModalOpen} onOpenChange={setIsVeiculoModalOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Pesquisar no Estoque</DialogTitle>
          </DialogHeader>
          <div className="p-2 pb-0">
            <Input
              placeholder="Buscar por modelo ou marca..."
              value={searchVeiculo}
              onChange={(e) => setSearchVeiculo(e.target.value)}
            />
          </div>
          <ScrollArea className="flex-1 mt-2">
            <div className="grid grid-cols-2 gap-3 p-2">
              {veiculosBusca.map((v) => (
                <div
                  key={v.id}
                  className="border rounded-lg p-2 flex items-center gap-3 hover:bg-muted cursor-pointer"
                  onClick={() => {
                    onFieldUpdate('veiculo_id', v.id)
                    setIsVeiculoModalOpen(false)
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">
                      {v.marca} {v.modelo}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {v.ano_fabricacao}/{v.ano_modelo} - {v.placa}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  )
}

const NENHUM = '__nenhum__'

// Lista da ficha com a opção de limpar. Um valor antigo fora da lista continua aparecendo.
function SelectFicha({
  rotulo,
  vazio,
  opcoes,
  valor,
  onChange,
}: {
  rotulo: string
  vazio: string
  opcoes: Opcao[]
  valor: string
  onChange: (v: string | null) => void
}) {
  const foraDaLista = valor && !opcoes.some((o) => o.id === valor)
  return (
    <div>
      <Label className="text-xs text-muted-foreground mb-1 block">{rotulo}</Label>
      <Select value={valor || NENHUM} onValueChange={(v) => onChange(v === NENHUM ? null : v)}>
        <SelectTrigger aria-label={rotulo} className="h-8 text-sm bg-muted">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NENHUM}>{vazio}</SelectItem>
          {opcoes.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.rotulo}
            </SelectItem>
          ))}
          {foraDaLista && <SelectItem value={valor}>{valor}</SelectItem>}
        </SelectContent>
      </Select>
    </div>
  )
}
