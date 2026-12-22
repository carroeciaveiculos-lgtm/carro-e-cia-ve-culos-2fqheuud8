import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { CriarLeadDialog } from '@/components/admin/compra-venda/CriarLeadDialog'
import { dataBr, nomeCliente, PainelFicha } from '@/components/admin/compra-venda/PainelFicha'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import {
  acharNoEstoque,
  acharPares,
  chavePar,
  estadoAutorizacao,
  type CarroEstoque,
  type Ficha,
  type Lado,
  type Par,
} from '@/lib/compra-venda'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { emReais } from '@/lib/negociacao'
import { cn } from '@/lib/utils'
import {
  getAndamentos,
  getEstoqueParaPares,
  getQuadro,
  type Andamento,
} from '@/services/compra-venda'

const COLUNAS: { lado: Lado; titulo: string; vazio: string }[] = [
  { lado: 'comprar', titulo: 'Quem quer comprar', vazio: 'Ninguém procurando carro ainda.' },
  { lado: 'vender', titulo: 'Quem quer vender', vazio: 'Nenhum carro de cliente ainda.' },
]

const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

// Kanban que liga quem quer comprar a quem quer vender (pedido da Dryka, 22/12/2026). O carro do
// vendedor fica com ele, por isso não entra no Estoque. Nenhuma mensagem sai daqui para o cliente.
export default function CompraVenda() {
  const { toast } = useToast()
  const [fichas, setFichas] = useState<Ficha[]>([])
  const [estoque, setEstoque] = useState<CarroEstoque[]>([])
  const [andamentos, setAndamentos] = useState<Andamento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)
  const [busca, setBusca] = useState('')
  const [abertaId, setAbertaId] = useState<string | null>(null)
  const [criar, setCriar] = useState<{ aberto: boolean; lado: Lado | null }>({
    aberto: false,
    lado: null,
  })

  const carregar = useCallback(async () => {
    setCarregando(true)
    const [quadro, historico, carros] = await Promise.all([
      getQuadro(),
      getAndamentos(),
      getEstoqueParaPares(),
    ])
    const erro = quadro.error || historico.error || carros.error
    setFalhou(!!erro)
    if (erro) {
      toast({
        title: 'Não foi possível carregar o quadro',
        description: mensagemErroAmigavel(erro),
        variant: 'destructive',
      })
    } else {
      setFichas(quadro.data)
      setAndamentos(historico.data)
      setEstoque(carros.data)
    }
    setCarregando(false)
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const porPar = useMemo(() => {
    const mapa: Record<string, Andamento[]> = {}
    for (const a of andamentos) (mapa[chavePar(a.comprador_id, a.vendedor_id)] ??= []).push(a)
    return mapa
  }, [andamentos])

  const paresPorFicha = useMemo(() => {
    const mapa: Record<string, Par[]> = {}
    for (const par of acharPares(fichas)) {
      // "Não serve" tira o par da lista; se alguém registrar outra coisa depois, ele volta.
      if (porPar[chavePar(par.comprador.id, par.vendedor.id)]?.[0]?.situacao === 'nao_serve')
        continue
      ;(mapa[par.comprador.id] ??= []).push(par)
      ;(mapa[par.vendedor.id] ??= []).push(par)
    }
    return mapa
  }, [fichas, porPar])

  const estoquePorFicha = useMemo(
    () => Object.fromEntries(fichas.map((f) => [f.id, acharNoEstoque(f, estoque)])),
    [fichas, estoque],
  )

  const visiveis = useMemo(() => {
    const termo = semAcento(busca.trim())
    const passa = (f: Ficha) =>
      !termo ||
      semAcento([nomeCliente(f), f.marca, f.modelo, f.versao, f.ano].join(' ')).includes(termo)
    const peso = (f: Ficha) =>
      paresPorFicha[f.id]?.some((p) => p.forte) ? 2 : paresPorFicha[f.id] ? 1 : 0
    // Com par primeiro; dentro disso, mais novos em cima (ordem que vem do banco).
    return fichas.filter(passa).sort((a, b) => peso(b) - peso(a))
  }, [fichas, busca, paresPorFicha])

  const aberta = fichas.find((f) => f.id === abertaId) ?? null

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold">Compra e Venda</h1>
          <p className="text-sm text-muted-foreground">
            Liga quem procura um carro a quem quer vender. O carro fica com o dono.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" onClick={carregar} aria-label="Atualizar quadro">
            <RefreshCw className={cn('h-4 w-4', carregando && 'animate-spin')} />
          </Button>
          <Button onClick={() => setCriar({ aberto: true, lado: null })}>
            <Plus className="h-4 w-4 mr-1" /> Criar lead
          </Button>
        </div>
      </div>

      <Input
        className="max-w-sm"
        placeholder="Buscar por cliente ou carro"
        aria-label="Buscar por cliente ou carro"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />

      {/* No celular as colunas ficam lado a lado e deslizam, senão "vender" some embaixo de "comprar". */}
      <div className="grid gap-4 items-start grid-flow-col auto-cols-[88%] overflow-x-auto snap-x pb-2 md:grid-flow-row md:auto-cols-auto md:grid-cols-2 md:overflow-visible">
        {COLUNAS.map(({ lado, titulo, vazio }) => {
          const cards = visiveis.filter((f) => f.lado === lado)
          return (
            <section
              key={lado}
              aria-label={titulo}
              className="snap-start rounded-lg bg-muted/60 border p-3"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold">
                  {titulo}{' '}
                  <span className="text-muted-foreground font-normal">({cards.length})</span>
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Criar em ${titulo}`}
                  onClick={() => setCriar({ aberto: true, lado })}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              {cards.length === 0 && (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  {carregando
                    ? 'Carregando...'
                    : falhou
                      ? 'Não carregou. Use o botão de atualizar.'
                      : busca
                        ? 'Nada encontrado nesta coluna.'
                        : vazio}
                </p>
              )}
              <ul className="space-y-2">
                {cards.map((f) => {
                  const pares = paresPorFicha[f.id] ?? []
                  const fortes = pares.filter((p) => p.forte).length
                  const naLoja = estoquePorFicha[f.id]?.length ?? 0
                  const estado = estadoAutorizacao(f)
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => setAbertaId(f.id)}
                        className={cn(
                          'w-full text-left rounded-lg border bg-card p-3 space-y-1 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          fortes > 0 && 'border-primary border-2',
                        )}
                      >
                        <span className="block font-semibold break-words">
                          {f.marca} {f.modelo} {lado === 'vender' && f.ano}
                        </span>
                        <span className="block text-sm">{nomeCliente(f)}</span>
                        <span className="block text-sm text-muted-foreground">
                          {lado === 'comprar'
                            ? [
                                f.ano ? `A partir de ${f.ano}` : 'Qualquer ano',
                                f.valor ? `até ${emReais(f.valor)}` : 'valor não informado',
                              ].join(' · ')
                            : `Quer receber ${emReais(f.valor)}`}
                        </span>
                        <span className="flex flex-wrap gap-x-3 text-sm pt-1">
                          {fortes > 0 && (
                            <span className="font-semibold text-primary">
                              {plural(fortes, 'par forte', 'pares fortes')}
                            </span>
                          )}
                          {pares.length > fortes && (
                            <span>
                              {plural(pares.length - fortes, 'par possível', 'pares possíveis')}
                            </span>
                          )}
                          {naLoja > 0 && <span>{naLoja} no estoque da loja</span>}
                          {estado === 'sem' ? (
                            <span className="text-amber-700 dark:text-amber-400">
                              Falta autorização
                            </span>
                          ) : estado === 'vencida' ? (
                            <span className="text-amber-700 dark:text-amber-400">
                              Autorização venceu em {dataBr(f.valida_ate!)}
                            </span>
                          ) : (
                            pares.length === 0 && (
                              <span className="text-muted-foreground">Sem par por enquanto</span>
                            )
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>

      <CriarLeadDialog
        open={criar.aberto}
        ladoInicial={criar.lado}
        onOpenChange={(aberto) => setCriar((c) => ({ ...c, aberto }))}
        onCriado={carregar}
      />
      <PainelFicha
        ficha={aberta}
        pares={aberta ? (paresPorFicha[aberta.id] ?? []) : []}
        noEstoque={aberta ? (estoquePorFicha[aberta.id] ?? []) : []}
        andamentos={porPar}
        onFechar={() => setAbertaId(null)}
        onMudou={carregar}
      />
    </div>
  )
}
