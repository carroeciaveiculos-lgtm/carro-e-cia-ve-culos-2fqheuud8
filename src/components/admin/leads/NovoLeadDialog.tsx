import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { usePermissoes } from '@/hooks/use-permissoes'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { CANAIS_LEAD } from '@/lib/lead-canal'
import { ETAPAS_LEAD, etapaDoLead } from '@/lib/lead-etapas'
import { FAIXAS_ORCAMENTO, INTENCOES, PAGAMENTOS_LEAD, type Opcao } from '@/lib/negociacao'
import { normalizarTelefoneBr } from '@/lib/telefone-br'
import {
  criarLeadManual,
  procurarLeadPorTelefone,
  type LeadComTelefone,
  type LeadGravado,
} from '@/services/lead-manual'

const NENHUM = '__nenhum__'
const OUTRO_CARRO = '__outro__'

const VAZIO = {
  nome: '',
  telefone: '',
  origem: '',
  intencao: '',
  etapa: 'novo',
  claraAtende: true,
  responsavelId: '',
  telefoneSecundario: '',
  email: '',
  instagram: '',
  cidade: '',
  veiculo: '',
  veiculoTexto: '',
  faixaOrcamento: '',
  formaPagamento: '',
  carroTroca: '',
  carroMarca: '',
  carroModelo: '',
  carroAno: '',
  carroKm: '',
  observacoes: '',
}
type Campos = typeof VAZIO
type CampoTexto = Exclude<keyof Campos, 'claraAtende'>

const AVISO_ETAPA: Record<string, string> = {
  agendamento: 'Ao salvar, abre o formulário da visita (dia, hora e carro).',
  fechado: 'Ao salvar, abre o registro da venda (carro, valor e pagamento).',
  perdido: 'Ao salvar, a tela pede o motivo da perda.',
}

const limpo = (v: string) => v.trim() || null

function Campo({
  rotulo,
  id,
  obrigatorio,
  erro,
  children,
}: {
  rotulo: string
  id: string
  obrigatorio?: boolean
  erro?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio && <span className="text-red-600"> *</span>}
      </Label>
      {children}
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-xs font-bold text-muted-foreground uppercase mb-2">{titulo}</legend>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

interface NovoLeadDialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Coluna do Kanban em que clicaram no "+". */
  etapaInicial?: string
  vendedores: { id: string; nome: string }[]
  veiculosMap: Record<string, any>
  onAbrirLead: (leadId: string) => void
  /** Já gravado. `etapa` é a escolhida; agendamento, venda e perda ainda pedem os dados delas. */
  onCriado: (lead: LeadGravado, etapa: string) => void
}

// Cadastro manual completo, no modelo do Skalo (pedido da Adriana, 22/12/2026). O CPF fica de fora
// de propósito (LGPD): só é preenchido na ficha, quando for necessário.
export function NovoLeadDialog({
  open,
  onOpenChange,
  etapaInicial,
  vendedores,
  veiculosMap,
  onAbrirLead,
  onCriado,
}: NovoLeadDialogProps) {
  const { toast } = useToast()
  const { podeAtribuir } = usePermissoes()
  const base = useId()
  const [campos, setCampos] = useState<Campos>(VAZIO)
  const [mostrarErros, setMostrarErros] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [repetido, setRepetido] = useState<LeadComTelefone | null>(null)

  useEffect(() => {
    if (!open) return
    setCampos({ ...VAZIO, etapa: etapaInicial || 'novo' })
    setMostrarErros(false)
    setRepetido(null)
  }, [open, etapaInicial])

  const mudar = (campo: keyof Campos, valor: string | boolean) =>
    setCampos((c) => ({ ...c, [campo]: valor }))

  const telefone = normalizarTelefoneBr(campos.telefone)

  // Confere o número assim que ele fica completo, sem esperar o "Salvar".
  useEffect(() => {
    setRepetido(null)
    if (!open || !telefone) return
    let vivo = true
    const espera = setTimeout(() => {
      // Se a consulta falhar aqui, o "Salvar" confere de novo e mostra o erro.
      procurarLeadPorTelefone(telefone).then(({ data }) => vivo && setRepetido(data))
    }, 400)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [open, telefone])

  const veiculos = useMemo(
    () =>
      Object.values(veiculosMap)
        .filter((v: any) => v?.status === 'disponivel')
        .map((v: any) => ({
          id: v.id as string,
          nome: [v.marca, v.modelo, v.ano_modelo].filter(Boolean).join(' '),
          detalhe: [v.versao, v.placa].filter(Boolean).join(' · '),
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [veiculosMap],
  )

  const carroDoCliente = campos.intencao === 'venda' || campos.intencao === 'consignacao'
  const emailInvalido = !!campos.email.trim() && !/^\S+@\S+\.\S+$/.test(campos.email.trim())
  const secundario = normalizarTelefoneBr(campos.telefoneSecundario)

  const erros: Partial<Record<CampoTexto, string>> = {
    ...(!campos.nome.trim() && { nome: 'Informe o nome.' }),
    ...(!telefone && { telefone: 'Digite o DDD e o número. Ex.: 34 99999-8888.' }),
    ...(!campos.origem && { origem: 'Escolha por onde o cliente chegou.' }),
    ...(!campos.intencao && { intencao: 'Escolha o que o cliente quer.' }),
    ...(campos.telefoneSecundario.trim() &&
      !secundario && { telefoneSecundario: 'Confira o número, com DDD.' }),
    ...(emailInvalido && { email: 'Confira o e-mail.' }),
  }
  const erro = (campo: CampoTexto) => (mostrarErros ? erros[campo] : undefined)

  const abrirRepetido = () => {
    if (!repetido) return
    onOpenChange(false)
    onAbrirLead(repetido.leadId)
  }

  const salvar = async () => {
    setMostrarErros(true)
    if (Object.keys(erros).length > 0 || !telefone || salvando) return
    setSalvando(true)
    try {
      const achado = await procurarLeadPorTelefone(telefone)
      if (achado.error) throw achado.error
      setRepetido(achado.data)
      if (achado.data?.ativo) return

      const doEstoque = carroDoCliente ? undefined : veiculos.find((v) => v.id === campos.veiculo)
      const digitado = !carroDoCliente && campos.veiculo === OUTRO_CARRO
      const doCliente = (v: string) => (carroDoCliente ? limpo(v) : null)
      const { data, error } = await criarLeadManual({
        nome: campos.nome.trim(),
        telefone,
        origem: campos.origem,
        intencao: campos.intencao,
        etapa: campos.etapa,
        claraAtende: campos.claraAtende,
        responsavelId: podeAtribuir ? campos.responsavelId || null : null,
        telefoneSecundario: secundario,
        email: limpo(campos.email),
        instagram: limpo(campos.instagram),
        cidade: limpo(campos.cidade),
        veiculoId: doEstoque?.id ?? null,
        veiculoInteresse: doEstoque?.nome ?? (digitado ? limpo(campos.veiculoTexto) : null),
        faixaOrcamento: carroDoCliente ? null : campos.faixaOrcamento || null,
        formaPagamento: carroDoCliente ? null : campos.formaPagamento || null,
        carroTroca: campos.intencao === 'troca' ? limpo(campos.carroTroca) : null,
        carroMarca: doCliente(campos.carroMarca),
        carroModelo: doCliente(campos.carroModelo),
        carroAno: doCliente(campos.carroAno),
        carroKm: doCliente(campos.carroKm),
        observacoes: limpo(campos.observacoes),
      })
      if (error || !data) throw error
      toast({ title: 'Lead cadastrado' })
      onOpenChange(false)
      onCriado(data, campos.etapa)
    } catch (e) {
      toast({
        title: 'Não foi possível cadastrar o lead',
        description: mensagemErroAmigavel(e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Funções (não componentes) para o campo não perder o foco a cada letra.
  const texto = (
    campo: CampoTexto,
    rotulo: string,
    extra: { obrigatorio?: boolean; placeholder?: string; max?: number; tipo?: string } = {},
  ) => (
    <Campo rotulo={rotulo} id={base + campo} obrigatorio={extra.obrigatorio} erro={erro(campo)}>
      <Input
        id={base + campo}
        type={extra.tipo}
        placeholder={extra.placeholder}
        maxLength={extra.max ?? 100}
        aria-invalid={!!erro(campo)}
        value={campos[campo]}
        onChange={(e) => mudar(campo, e.target.value)}
      />
    </Campo>
  )

  const lista = (
    campo: CampoTexto,
    rotulo: string,
    opcoes: Opcao[],
    { obrigatorio = false, vazio = 'Não informado' } = {},
  ) => (
    <Campo rotulo={rotulo} id={base + campo} obrigatorio={obrigatorio} erro={erro(campo)}>
      <Select value={campos[campo]} onValueChange={(v) => mudar(campo, v === NENHUM ? '' : v)}>
        <SelectTrigger id={base + campo} aria-invalid={!!erro(campo)}>
          <SelectValue placeholder={obrigatorio ? 'Escolha' : vazio} />
        </SelectTrigger>
        <SelectContent>
          {!obrigatorio && <SelectItem value={NENHUM}>{vazio}</SelectItem>}
          {opcoes.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  )

  return (
    <Dialog open={open} onOpenChange={(v) => !salvando && onOpenChange(v)}>
      <DialogContent className="sm:max-w-[640px] max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo lead</DialogTitle>
          <DialogDescription>
            Só os campos com * são obrigatórios. Peça ao cliente apenas o que for usar no
            atendimento.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            salvar()
          }}
        >
          <Secao titulo="Contato">
            {texto('nome', 'Nome', { obrigatorio: true })}
            {texto('telefone', 'Telefone (WhatsApp)', {
              obrigatorio: true,
              placeholder: '34 99999-8888',
              tipo: 'tel',
              max: 25,
            })}
            {repetido && (
              <div
                role="alert"
                className="sm:col-span-2 text-sm rounded-md border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2"
              >
                {repetido.ativo
                  ? repetido.possoAbrir
                    ? 'Este telefone já é de um lead em atendimento. Continue por ele, para a conversa não ficar dividida.'
                    : 'Este telefone já é de um lead de outro vendedor. Peça ao gerente para transferir, se for o caso.'
                  : `Este telefone já é de um lead antigo, na etapa "${etapaDoLead(repetido.status).title}". Você pode abrir o antigo ou cadastrar de novo.`}
                {repetido.possoAbrir && (
                  <button
                    type="button"
                    className="block font-semibold underline mt-1"
                    onClick={abrirRepetido}
                  >
                    Abrir o lead que já existe
                  </button>
                )}
              </div>
            )}
            {lista(
              'origem',
              'Canal de origem',
              CANAIS_LEAD.map((c) => ({ id: c.value, rotulo: c.label })),
              { obrigatorio: true },
            )}
            {lista('intencao', 'O que o cliente quer', INTENCOES, { obrigatorio: true })}
            {texto('telefoneSecundario', 'Telefone secundário', { tipo: 'tel', max: 25 })}
            {texto('email', 'E-mail', { tipo: 'email' })}
            {texto('instagram', 'Instagram', { placeholder: '@usuario' })}
            {texto('cidade', 'Cidade', { placeholder: 'Ex.: Uberaba', max: 80 })}
          </Secao>

          {carroDoCliente ? (
            <Secao titulo="Carro do cliente">
              {texto('carroMarca', 'Marca', { placeholder: 'Ex.: Honda' })}
              {texto('carroModelo', 'Modelo', { placeholder: 'Ex.: Civic EXL' })}
              {texto('carroAno', 'Ano', { placeholder: 'Ex.: 2020', max: 9 })}
              {texto('carroKm', 'Quilometragem', { placeholder: 'Ex.: 45.000', max: 15 })}
            </Secao>
          ) : (
            <Secao titulo="Negociação">
              {lista(
                'veiculo',
                'Carro de interesse',
                [
                  { id: OUTRO_CARRO, rotulo: 'Outro carro (escrever)' },
                  ...veiculos.map((v) => ({
                    id: v.id,
                    rotulo: v.detalhe ? `${v.nome} (${v.detalhe})` : v.nome,
                  })),
                ],
                { vazio: 'Ainda não sabe' },
              )}
              {campos.veiculo === OUTRO_CARRO &&
                texto('veiculoTexto', 'Qual carro?', {
                  placeholder: 'Marca, modelo e ano',
                  max: 80,
                })}
              {campos.intencao === 'troca' &&
                texto('carroTroca', 'Carro que ele dá na troca', {
                  placeholder: 'Ex.: Honda Civic 2020',
                })}
              {lista('faixaOrcamento', 'Faixa de orçamento', FAIXAS_ORCAMENTO)}
              {lista('formaPagamento', 'Forma de pagamento', PAGAMENTOS_LEAD)}
            </Secao>
          )}

          <Secao titulo="Atendimento">
            <div>
              {lista(
                'etapa',
                'Etapa',
                ETAPAS_LEAD.map((e) => ({ id: e.id, rotulo: e.title })),
                { obrigatorio: true },
              )}
              {AVISO_ETAPA[campos.etapa] && (
                <p className="text-xs text-muted-foreground mt-1">{AVISO_ETAPA[campos.etapa]}</p>
              )}
            </div>
            {podeAtribuir ? (
              lista(
                'responsavelId',
                'Responsável',
                vendedores.map((v) => ({ id: v.id, rotulo: v.nome })),
                { vazio: 'Sem dono' },
              )
            ) : (
              <p className="text-sm text-muted-foreground self-center">O lead fica com você.</p>
            )}
            <div className="sm:col-span-2 flex items-start gap-3 rounded-md border p-3">
              <Switch
                id={base + 'clara'}
                checked={campos.claraAtende}
                onCheckedChange={(v) => mudar('claraAtende', v)}
              />
              <div className="space-y-0.5">
                <Label htmlFor={base + 'clara'}>Clara atende este lead</Label>
                <p className="text-xs text-muted-foreground">
                  {campos.claraAtende
                    ? 'Ela responde quando o cliente escrever no WhatsApp. Nenhuma mensagem sai ao salvar: para chamar o cliente, use "Iniciar com IA" na ficha.'
                    : 'Só a equipe responde. Use quando o cliente já está com um vendedor.'}
                </p>
              </div>
            </div>
            <div className="sm:col-span-2">
              <Campo rotulo="Observações" id={base + 'observacoes'}>
                <Textarea
                  id={base + 'observacoes'}
                  rows={3}
                  maxLength={1000}
                  placeholder="O que ajuda no atendimento. Não escreva CPF nem dados de documento."
                  value={campos.observacoes}
                  onChange={(e) => mudar('observacoes', e.target.value)}
                />
              </Campo>
            </div>
          </Secao>

          <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando || !!repetido?.ativo}>
              {salvando ? 'Salvando...' : 'Salvar lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
