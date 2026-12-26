import { useEffect, useId, useState } from 'react'
import { CarFront, KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { usePermissoes } from '@/hooks/use-permissoes'
import { useToast } from '@/hooks/use-toast'
import type { Lado } from '@/lib/compra-venda'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { CANAIS_LEAD } from '@/lib/lead-canal'
import { PAGAMENTOS_LEAD, type Opcao } from '@/lib/negociacao'
import { normalizarTelefoneBr } from '@/lib/telefone-br'
import { criarFichas, getResponsaveis, type NovaFicha } from '@/services/compra-venda'
import { procurarLeadPorTelefone, type LeadComTelefone } from '@/services/lead-manual'
import { CampoAutorizacao } from './Autorizacao'
import {
  Campo,
  CamposCarro,
  CARRO_VAZIO,
  dadosDoCarro,
  errosDoCarro,
  type ValoresCarro,
} from './CamposCarro'

const SEM_DONO = '__sem__'
const LADOS: Lado[] = ['comprar', 'vender']

interface LadoForm {
  carro: ValoresCarro
  autorizado: boolean
  forma: string
}
const ladoVazio = (): LadoForm => ({ carro: { ...CARRO_VAZIO }, autorizado: false, forma: '' })
const CONTATO_VAZIO = { nome: '', telefone: '', origem: '', responsavel: '', pagamento: '' }

const nomeCarro = (c: ValoresCarro) =>
  [c.marca, c.modelo.trim(), c.versao.trim(), c.ano.trim()].filter(Boolean).join(' ')

export function CriarLeadDialog({
  open,
  onOpenChange,
  ladoInicial,
  onCriado,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Clicou no "+" de uma coluna: já pula a primeira pergunta. */
  ladoInicial: Lado | null
  onCriado: () => void
}) {
  const base = useId()
  const { toast } = useToast()
  const { podeAtribuir } = usePermissoes()
  const [lado, setLado] = useState<Lado | null>(null)
  const [osDois, setOsDois] = useState(false)
  const [contato, setContato] = useState(CONTATO_VAZIO)
  const [claraAtende, setClaraAtende] = useState(true)
  const [forms, setForms] = useState<Record<Lado, LadoForm>>({
    comprar: ladoVazio(),
    vender: ladoVazio(),
  })
  const [responsaveis, setResponsaveis] = useState<Opcao[]>([])
  const [repetido, setRepetido] = useState<LeadComTelefone | null>(null)
  const [usarExistente, setUsarExistente] = useState(false)
  const [mostrarErros, setMostrarErros] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    setLado(ladoInicial)
    setOsDois(false)
    setContato(CONTATO_VAZIO)
    setClaraAtende(true)
    setForms({ comprar: ladoVazio(), vender: ladoVazio() })
    setMostrarErros(false)
  }, [open, ladoInicial])

  useEffect(() => {
    if (!open || !podeAtribuir) return
    getResponsaveis().then(({ data }) =>
      setResponsaveis(data.map((u) => ({ id: u.id, rotulo: u.nome }))),
    )
  }, [open, podeAtribuir])

  const telefone = normalizarTelefoneBr(contato.telefone)

  // Confere o número assim que fica completo. Se falhar aqui, o "Salvar" confere de novo.
  useEffect(() => {
    setRepetido(null)
    setUsarExistente(false)
    if (!open || !telefone) return
    let vivo = true
    const espera = setTimeout(() => {
      procurarLeadPorTelefone(telefone).then(({ data }) => vivo && setRepetido(data))
    }, 400)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [open, telefone])

  const lados = lado ? (osDois ? LADOS : [lado]) : []
  const compra = lados.includes('comprar')

  const erros = {
    ...(!telefone && { telefone: 'Digite o DDD e o número. Ex.: 34 99999-8888.' }),
    ...(!usarExistente && !contato.nome.trim() && { nome: 'Informe o nome.' }),
    ...(!usarExistente && !contato.origem && { origem: 'Escolha por onde o cliente chegou.' }),
  } as Partial<Record<keyof typeof CONTATO_VAZIO, string>>
  const erro = (c: keyof typeof CONTATO_VAZIO) => (mostrarErros ? erros[c] : undefined)

  const temErro =
    Object.keys(erros).length > 0 ||
    lados.some(
      (l) =>
        Object.keys(errosDoCarro(l, forms[l].carro)).length > 0 ||
        (forms[l].autorizado && !forms[l].forma),
    )

  const mudarLado = (l: Lado, v: Partial<LadoForm>) =>
    setForms((f) => ({ ...f, [l]: { ...f[l], ...v } }))

  const salvar = async () => {
    setMostrarErros(true)
    if (temErro || !telefone || salvando) return
    setSalvando(true)
    try {
      const achado = await procurarLeadPorTelefone(telefone)
      if (achado.error) throw achado.error
      setRepetido(achado.data)
      const usar = usarExistente && achado.data?.possoAbrir ? achado.data.leadId : null
      if (achado.data?.ativo && !usar) return

      const fichas: NovaFicha[] = lados.map((l) => ({
        ...dadosDoCarro(l, forms[l].carro),
        autorizado: forms[l].autorizado,
        autorizacao_forma: forms[l].autorizado ? forms[l].forma : null,
      }))
      const procura = forms.comprar.carro
      const oferece = forms.vender.carro
      const soVende = !compra
      const { error } = await criarFichas(
        fichas,
        usar
          ? { leadId: usar }
          : {
              lead: {
                nome: contato.nome.trim(),
                telefone,
                origem: contato.origem,
                tipo: osDois ? 'troca' : soVende ? 'vendedor' : 'compra',
                intencao: osDois ? 'troca' : soVende ? 'venda' : 'compra',
                ai_enabled: claraAtende,
                responsavel_id: podeAtribuir ? contato.responsavel || null : null,
                veiculo_interesse: compra ? nomeCarro(procura) : null,
                forma_pagamento: compra ? contato.pagamento || null : null,
                trade_in_car: osDois ? nomeCarro(oferece) : null,
                carro_marca: soVende ? oferece.marca : null,
                carro_modelo: soVende ? oferece.modelo.trim() : null,
                carro_ano: soVende ? oferece.ano.trim() : null,
                carro_km: soVende ? oferece.km.trim() || null : null,
              },
            },
      )
      if (error) throw error
      toast({ title: 'Cliente no quadro' })
      onOpenChange(false)
      onCriado()
    } catch (e) {
      toast({
        title: 'Não foi possível cadastrar',
        description: mensagemErroAmigavel(e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Funções (não componentes) para o campo não perder o foco a cada letra.
  const texto = (
    campo: 'nome' | 'telefone',
    rotulo: string,
    extra: { placeholder?: string; tipo?: string; max?: number } = {},
  ) => (
    <Campo rotulo={rotulo} id={base + campo} obrigatorio erro={erro(campo)}>
      <Input
        id={base + campo}
        type={extra.tipo}
        placeholder={extra.placeholder}
        maxLength={extra.max ?? 100}
        aria-invalid={!!erro(campo)}
        value={contato[campo]}
        onChange={(e) => setContato((c) => ({ ...c, [campo]: e.target.value }))}
      />
    </Campo>
  )
  const lista = (
    campo: 'origem' | 'responsavel' | 'pagamento',
    rotulo: string,
    opcoes: Opcao[],
    vazio?: string,
  ) => (
    <Campo rotulo={rotulo} id={base + campo} obrigatorio={!vazio} erro={erro(campo)}>
      <Select
        value={contato[campo]}
        onValueChange={(v) => setContato((c) => ({ ...c, [campo]: v === SEM_DONO ? '' : v }))}
      >
        <SelectTrigger id={base + campo} aria-invalid={!!erro(campo)}>
          <SelectValue placeholder={vazio ?? 'Escolha'} />
        </SelectTrigger>
        <SelectContent>
          {vazio && <SelectItem value={SEM_DONO}>{vazio}</SelectItem>}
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
          <DialogTitle>
            {lado === 'comprar'
              ? 'Criar lead: quer comprar'
              : lado === 'vender'
                ? 'Criar lead: quer vender'
                : 'O que o cliente quer?'}
          </DialogTitle>
          <DialogDescription>
            {lado
              ? 'Os campos com * são obrigatórios. Nenhuma mensagem vai ao cliente ao salvar.'
              : 'Escolha para abrir o cadastro certo.'}
          </DialogDescription>
        </DialogHeader>

        {!lado ? (
          <div className="grid gap-3 sm:grid-cols-2 py-2">
            {(
              [
                ['comprar', 'Quer comprar', 'Procura um carro que ainda não temos', KeyRound],
                ['vender', 'Quer vender', 'O carro continua com ele', CarFront],
              ] as const
            ).map(([l, titulo, detalhe, Icone]) => (
              <button
                key={l}
                type="button"
                onClick={() => setLado(l)}
                className="rounded-lg border-2 p-5 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none"
              >
                <Icone className="h-6 w-6 text-primary mb-2" aria-hidden />
                <span className="block font-semibold">{titulo}</span>
                <span className="block text-sm text-muted-foreground">{detalhe}</span>
              </button>
            ))}
          </div>
        ) : (
          <form
            className="space-y-5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              salvar()
            }}
          >
            <fieldset className="space-y-3">
              <legend className="text-xs font-bold text-muted-foreground uppercase mb-2">
                Contato
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {texto('telefone', 'Telefone (WhatsApp)', {
                  placeholder: '34 99999-8888',
                  tipo: 'tel',
                  max: 25,
                })}
                {!usarExistente && texto('nome', 'Nome')}
                {repetido && (
                  <div
                    role="alert"
                    className="sm:col-span-2 text-sm rounded-md border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2"
                  >
                    {usarExistente
                      ? 'O carro vai ser ligado ao lead que já existe. Nome, etapa e responsável dele não mudam.'
                      : !repetido.possoAbrir
                        ? 'Este telefone já é de um lead de outro vendedor. Peça ao gerente para transferir, se for o caso.'
                        : repetido.ativo
                          ? 'Este telefone já é de um lead em atendimento.'
                          : 'Este telefone já é de um lead antigo. Você pode usar o antigo ou cadastrar de novo.'}
                    {repetido.possoAbrir && (
                      <button
                        type="button"
                        className="block font-semibold underline mt-1"
                        onClick={() => setUsarExistente((v) => !v)}
                      >
                        {usarExistente ? 'Voltar' : 'Usar o lead que já existe'}
                      </button>
                    )}
                  </div>
                )}
                {!usarExistente && (
                  <>
                    {lista(
                      'origem',
                      'Canal de origem',
                      CANAIS_LEAD.map((c) => ({ id: c.value, rotulo: c.label })),
                    )}
                    {podeAtribuir ? (
                      lista('responsavel', 'Responsável', responsaveis, 'Sem dono')
                    ) : (
                      <p className="text-sm text-muted-foreground self-center">
                        O lead fica com você.
                      </p>
                    )}
                    {compra &&
                      lista('pagamento', 'Forma de pagamento', PAGAMENTOS_LEAD, 'Não informado')}
                  </>
                )}
              </div>
            </fieldset>

            {lados.map((l) => (
              <fieldset key={l} className="space-y-3">
                <legend className="text-xs font-bold text-muted-foreground uppercase mb-2">
                  {l === 'comprar' ? 'Carro que ele procura' : 'Carro que ele vende'}
                </legend>
                <CamposCarro
                  lado={l}
                  valores={forms[l].carro}
                  onChange={(carro) => mudarLado(l, { carro })}
                  mostrarErros={mostrarErros}
                />
                <CampoAutorizacao
                  lado={l}
                  autorizado={forms[l].autorizado}
                  forma={forms[l].forma}
                  onChange={(autorizado, forma) => mudarLado(l, { autorizado, forma })}
                  mostrarErros={mostrarErros}
                />
              </fieldset>
            ))}

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Switch id={base + 'dois'} checked={osDois} onCheckedChange={setOsDois} />
                <Label htmlFor={base + 'dois'}>
                  {lado === 'comprar'
                    ? 'Ele também quer vender o carro dele'
                    : 'Ele também quer comprar outro carro'}
                </Label>
              </div>
              {!usarExistente && (
                <div className="flex items-center gap-3">
                  <Switch
                    id={base + 'clara'}
                    checked={claraAtende}
                    onCheckedChange={setClaraAtende}
                  />
                  <Label htmlFor={base + 'clara'}>Clara responde quando ele escrever</Label>
                </div>
              )}
            </div>

            {mostrarErros && temErro && (
              <p role="alert" className="text-sm text-red-600">
                Confira os campos marcados em vermelho.
              </p>
            )}
            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={salvando}
                onClick={() => (ladoInicial ? onOpenChange(false) : setLado(null))}
              >
                {ladoInicial ? 'Cancelar' : 'Voltar'}
              </Button>
              <Button type="submit" disabled={salvando || (!!repetido?.ativo && !usarExistente)}>
                {salvando ? 'Salvando...' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
