import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  chavePar,
  estadoAutorizacao,
  precoFinal,
  SITUACOES_PAR,
  type acharNoEstoque,
  type Ficha,
  type Par,
  type SituacaoPar,
} from '@/lib/compra-venda'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { emReais } from '@/lib/negociacao'
import {
  atualizarFicha,
  autorizarFicha,
  cancelarAutorizacao,
  mudarSituacaoFicha,
  registrarAndamento,
  type Andamento,
} from '@/services/compra-venda'
import { PERGUNTA_AUTORIZACAO, SeletorForma } from './Autorizacao'
import { CamposCarro, dadosDoCarro, errosDoCarro, valoresDaFicha } from './CamposCarro'

export const nomeCliente = (f: Ficha) =>
  f.pode_abrir
    ? f.cliente_nome || 'Sem nome'
    : f.responsavel_nome
      ? `Cliente de ${f.responsavel_nome}`
      : 'Cliente sem responsável'

export const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

function Detalhes({ ficha }: { ficha: Ficha }) {
  const vende = ficha.lado === 'vender'
  const linhas: [string, string | null][] = [
    [vende ? 'Ano' : 'A partir de', ficha.ano?.toString() ?? 'Qualquer ano'],
    ...(vende
      ? ([
          ['Quilometragem', ficha.km != null ? `${ficha.km.toLocaleString('pt-BR')} km` : null],
          ['Dono quer receber', emReais(ficha.valor)],
          [
            'Preço ao comprador',
            ficha.valor != null && ficha.comissao_pct != null
              ? `${emReais(precoFinal(ficha.valor, ficha.comissao_pct))} (comissão de ${ficha.comissao_pct.toLocaleString('pt-BR')}%)`
              : null,
          ],
          ['Pode trazer o carro', ficha.disponibilidade],
          ['Pendências', ficha.pendencias],
        ] as [string, string | null][])
      : ([['Valor máximo', emReais(ficha.valor) || 'Não informado']] as [string, string][])),
  ]
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {linhas.map(
        ([rotulo, valor]) =>
          valor && (
            <div key={rotulo} className="contents">
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className="break-words min-w-0">{valor}</dd>
            </div>
          ),
      )}
    </dl>
  )
}

interface CartaoParProps {
  par: Par
  outra: Ficha
  historico: Andamento[]
  /** Vendedor só registra se um dos dois clientes for dele. */
  podeRegistrar: boolean
  onRegistrado: () => void
}

function CartaoPar({ par, outra, historico, podeRegistrar, onRegistrado }: CartaoParProps) {
  const { toast } = useToast()
  const [situacao, setSituacao] = useState<SituacaoPar | ''>('')
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const faltaMotivo = situacao === 'nao_serve' && !observacao.trim()

  const registrar = async () => {
    if (!situacao || faltaMotivo) return
    setSalvando(true)
    const { error } = await registrarAndamento(
      par.comprador.id,
      par.vendedor.id,
      situacao,
      observacao.trim() || null,
    )
    setSalvando(false)
    if (error) {
      toast({
        title: 'Não foi possível registrar',
        description: error.code === 'P0001' ? error.message : mensagemErroAmigavel(error),
        variant: 'destructive',
      })
      return
    }
    setSituacao('')
    setObservacao('')
    toast({ title: 'Andamento registrado' })
    onRegistrado()
  }

  return (
    <li className="rounded-lg border p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">
          {nomeCliente(outra)} · {outra.marca} {outra.modelo}
        </span>
        <Badge variant={par.forte ? 'default' : 'outline'}>
          {par.forte ? 'Par forte' : 'Par possível'}
        </Badge>
      </div>
      <Detalhes ficha={outra} />
      <p className="text-xs text-muted-foreground">{par.motivos.join(' · ')}</p>
      {!outra.pode_abrir && (
        <p className="text-sm">
          {outra.responsavel_nome
            ? `Combine com ${outra.responsavel_nome}, que atende este cliente.`
            : 'Peça ao gerente para definir quem atende este cliente.'}
        </p>
      )}
      {historico.length > 0 && (
        <ul className="text-xs space-y-1 border-l-2 pl-3">
          {historico.map((h) => (
            <li key={h.id}>
              {new Date(h.registrado_em).toLocaleDateString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
              })}
              : {SITUACOES_PAR.find((s) => s.id === h.situacao)?.rotulo}
              {h.usuarios?.nome && ` (${h.usuarios.nome})`}
              {h.observacao && `. ${h.observacao}`}
            </li>
          ))}
        </ul>
      )}
      {podeRegistrar && (
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Select value={situacao} onValueChange={(v) => setSituacao(v as SituacaoPar)}>
            <SelectTrigger aria-label="Andamento do par">
              <SelectValue placeholder="Registrar andamento" />
            </SelectTrigger>
            <SelectContent>
              {SITUACOES_PAR.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="Observação"
            placeholder={
              situacao === 'nao_serve' ? 'Por que não serve? *' : 'Observação (o colega também vê)'
            }
            maxLength={300}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
          <Button onClick={registrar} disabled={!situacao || faltaMotivo || salvando}>
            Registrar
          </Button>
          {situacao === 'vendido' && (
            <p className="text-xs text-muted-foreground sm:col-span-3">
              Os dois cards saem do quadro. A venda em si é registrada em Leads (CRM).
            </p>
          )}
        </div>
      )}
    </li>
  )
}

interface PainelFichaProps {
  ficha: Ficha | null
  pares: Par[]
  noEstoque: ReturnType<typeof acharNoEstoque>
  andamentos: Record<string, Andamento[]>
  onFechar: () => void
  onMudou: () => void
}

export function PainelFicha({
  ficha,
  pares,
  noEstoque,
  andamentos,
  onFechar,
  onMudou,
}: PainelFichaProps) {
  const { toast } = useToast()
  const [editando, setEditando] = useState(false)
  const [valores, setValores] = useState(() => (ficha ? valoresDaFicha(ficha) : null))
  const [forma, setForma] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    setEditando(false)
    setForma('')
    setValores(ficha ? valoresDaFicha(ficha) : null)
  }, [ficha])

  if (!ficha) return null
  const estado = estadoAutorizacao(ficha)

  const executar = async (acao: () => Promise<{ error: unknown }>, titulo: string) => {
    setOcupado(true)
    const { error } = await acao()
    setOcupado(false)
    if (error) {
      toast({
        title: 'Não foi possível salvar',
        description: mensagemErroAmigavel(error),
        variant: 'destructive',
      })
      return false
    }
    toast({ title: titulo })
    onMudou()
    return true
  }

  const salvarEdicao = async () => {
    if (!valores || Object.keys(errosDoCarro(ficha.lado, valores)).length > 0) return
    const { lado: _lado, ...dados } = dadosDoCarro(ficha.lado, valores)
    if (await executar(() => atualizarFicha(ficha.id, dados), 'Ficha atualizada'))
      setEditando(false)
  }

  const encerrar = async () => {
    if (!window.confirm('Tirar este card do quadro? O lead continua no CRM.')) return
    if (await executar(() => mudarSituacaoFicha(ficha.id, 'encerrada'), 'Card retirado do quadro'))
      onFechar()
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="sm:max-w-[680px] max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {nomeCliente(ficha)} · {ficha.marca} {ficha.modelo} {ficha.versao}
          </DialogTitle>
          <DialogDescription>
            {ficha.lado === 'comprar' ? 'Quer comprar' : 'Quer vender. O carro fica com o dono.'}
          </DialogDescription>
        </DialogHeader>

        {editando && valores ? (
          <div className="space-y-3">
            <CamposCarro lado={ficha.lado} valores={valores} onChange={setValores} mostrarErros />
            <div className="flex gap-2">
              <Button onClick={salvarEdicao} disabled={ocupado}>
                Salvar
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setValores(valoresDaFicha(ficha))
                  setEditando(false)
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Detalhes ficha={ficha} />
        )}

        {ficha.pode_abrir && !editando && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link to={`/admin/crm?lead_id=${ficha.lead_id}`}>Abrir lead</Link>
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditando(true)}>
                Editar
              </Button>
              <Button size="sm" variant="outline" onClick={encerrar} disabled={ocupado}>
                Tirar do quadro
              </Button>
            </div>
            <div className="rounded-md border p-3 space-y-2 text-sm">
              <p className="font-medium">
                {estado === 'valida'
                  ? `Autorização válida até ${dataBr(ficha.valida_ate!)}`
                  : estado === 'vencida'
                    ? `Autorização venceu em ${dataBr(ficha.valida_ate!)}`
                    : 'Sem autorização: não entra na busca de pares'}
              </p>
              <p className="text-xs text-muted-foreground">
                Para {estado === 'sem' ? 'autorizar' : 'renovar'}, pergunte: "
                {PERGUNTA_AUTORIZACAO[ficha.lado]}"
              </p>
              <div className="flex flex-wrap gap-2">
                <div className="w-52">
                  <SeletorForma forma={forma} onChange={setForma} />
                </div>
                <Button
                  variant="outline"
                  disabled={!forma || ocupado}
                  onClick={() =>
                    executar(() => autorizarFicha(ficha.id, forma), 'Autorização por mais 90 dias')
                  }
                >
                  {estado === 'sem' ? 'Autorizar' : 'Renovar'}
                </Button>
                {estado !== 'sem' && (
                  <Button
                    variant="ghost"
                    disabled={ocupado}
                    onClick={() =>
                      executar(() => cancelarAutorizacao(ficha.id), 'Autorização cancelada')
                    }
                  >
                    Cliente cancelou
                  </Button>
                )}
              </div>
            </div>
          </>
        )}

        {noEstoque.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-semibold">No estoque da loja</h3>
            <ul className="space-y-2">
              {noEstoque.map(({ carro, motivos }) => (
                <li key={carro.id} className="rounded-lg border border-primary/40 p-3 text-sm">
                  <span className="font-medium">
                    {[carro.marca, carro.modelo, carro.versao, carro.ano_modelo]
                      .filter(Boolean)
                      .join(' ')}
                  </span>
                  {carro.preco_venda != null && ` · ${emReais(carro.preco_venda)}`}
                  <p className="text-xs text-muted-foreground">{motivos.join(' · ')}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="font-semibold">
            {ficha.lado === 'comprar' ? 'Carros de quem quer vender' : 'Quem procura este carro'}
          </h3>
          {pares.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum par por enquanto.</p>
          ) : (
            <ul className="space-y-3">
              {pares.map((par) => {
                const chave = chavePar(par.comprador.id, par.vendedor.id)
                return (
                  <CartaoPar
                    key={chave}
                    par={par}
                    outra={ficha.lado === 'comprar' ? par.vendedor : par.comprador}
                    historico={andamentos[chave] ?? []}
                    podeRegistrar={par.comprador.pode_abrir || par.vendedor.pode_abrir}
                    onRegistrado={onMudou}
                  />
                )
              })}
            </ul>
          )}
          {pares.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Só passe o nome ou o telefone de um ao outro se a pessoa autorizar na hora.
            </p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}
