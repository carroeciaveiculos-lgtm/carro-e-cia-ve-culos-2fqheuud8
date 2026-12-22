import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Link2,
  Megaphone,
  RefreshCw,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  PRAZO_RESPOSTA_HUMANA_H,
  horaBrasilia,
  leadsSemClara,
  novosSemRespostaHumana,
  tempoDesde,
  visitasHojeEAmanha,
  type TarefaLead,
  type TarefaVisita,
} from '@/lib/lista-do-dia'
import {
  getDadosListaDoDia,
  getFechadosSemCarro,
  getForaDoEstoqueNaOlx,
  type DadosListaDoDia,
} from '@/services/lista-do-dia'

const MAX_ITENS = 5

interface Props {
  /** admin_master ou gerente: vê a equipe toda e as pendências de venda e portais. */
  ehGestao: boolean
  vendidosSemData: number | null
  portaisComProblema: string[]
  /** Só vem para administrador; sem ela, o link "Conciliar vendas" não aparece. */
  onLigarVendas?: () => void
  /** Muda quando o botão de atualizar do painel é clicado. */
  recarregarChave: number
}

type Cor = 'vermelho' | 'laranja' | 'azul' | 'cinza'
const CORES: Record<Cor, string> = {
  vermelho: 'bg-red-100 text-red-700',
  laranja: 'bg-orange-100 text-orange-700',
  azul: 'bg-blue-100 text-blue-700',
  cinza: 'bg-slate-100 text-slate-700',
}

function LinhaTarefa({
  icone,
  titulo,
  explicacao,
  total,
  cor,
  children,
}: {
  icone: React.ReactNode
  titulo: string
  explicacao: string
  total: number
  cor: Cor
  children?: React.ReactNode
}) {
  const [aberta, setAberta] = useState(false)
  const temLista = total > 0 && Boolean(children)
  return (
    <li className="py-3">
      <button
        type="button"
        onClick={() => temLista && setAberta((v) => !v)}
        className={`w-full flex items-center gap-3 text-left ${temLista ? 'cursor-pointer' : 'cursor-default'}`}
        aria-expanded={temLista ? aberta : undefined}
      >
        <span className="shrink-0 text-slate-500">{icone}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-slate-800">{titulo}</span>
          <span className="block text-xs text-slate-500">{explicacao}</span>
        </span>
        <span
          className={`shrink-0 min-w-8 text-center rounded-full px-2.5 py-0.5 text-sm font-bold ${
            total > 0 ? CORES[cor] : 'bg-green-50 text-green-700'
          }`}
        >
          {total}
        </span>
        {temLista &&
          (aberta ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ))}
      </button>
      {aberta && temLista && <div className="mt-2 ml-8">{children}</div>}
    </li>
  )
}

function ListaLeads({ itens }: { itens: TarefaLead[] }) {
  return (
    <ul className="space-y-1">
      {itens.slice(0, MAX_ITENS).map((t) => (
        <li key={t.leadId} className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
          <Link
            to={`/admin/crm?lead_id=${t.leadId}`}
            className="font-mono font-semibold text-blue-600 hover:underline"
          >
            #{t.codigo}
          </Link>
          <span>{t.origem}</span>
          <span className="text-slate-400">·</span>
          <span>{tempoDesde(t.desde)}</span>
          {t.detalhe && <span className="text-slate-400">({t.detalhe})</span>}
        </li>
      ))}
      {itens.length > MAX_ITENS && (
        <li className="text-xs text-slate-500">
          e mais {itens.length - MAX_ITENS}.{' '}
          <Link to="/admin/crm" className="text-blue-600 hover:underline">
            Abrir Leads
          </Link>
        </li>
      )}
    </ul>
  )
}

function ListaVisitas({ itens }: { itens: TarefaVisita[] }) {
  return (
    <ul className="space-y-1">
      {itens.slice(0, MAX_ITENS).map((v) => (
        <li key={v.id} className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
          <span className="font-semibold">
            {v.amanha ? 'Amanhã' : 'Hoje'} {horaBrasilia(v.quando)}
          </span>
          <span>{v.tipo}</span>
          {v.leadId && (
            <Link
              to={`/admin/crm?lead_id=${v.leadId}`}
              className="font-mono font-semibold text-blue-600 hover:underline"
            >
              #{v.codigo}
            </Link>
          )}
        </li>
      ))}
      <li className="text-xs">
        <Link to="/admin/agendamentos" className="text-blue-600 hover:underline">
          Abrir Agendamentos
        </Link>
      </li>
    </ul>
  )
}

/** "Minha lista de hoje": o que cada pessoa precisa resolver agora (Fase A, 15/12/2026). */
export function MinhaListaDeHoje({
  ehGestao,
  vendidosSemData,
  portaisComProblema,
  onLigarVendas,
  recarregarChave,
}: Props) {
  const [dados, setDados] = useState<DadosListaDoDia | null>(null)
  const [fechadosSemCarro, setFechadosSemCarro] = useState<number | null>(null)
  const [foraDoEstoqueOlx, setForaDoEstoqueOlx] = useState<number | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)
  const [agora, setAgora] = useState(() => new Date())

  useEffect(() => {
    let ativo = true
    const carregar = async () => {
      setCarregando(true)
      const momento = new Date()
      const [r, f, o] = await Promise.all([
        getDadosListaDoDia(momento),
        ehGestao ? getFechadosSemCarro() : Promise.resolve({ data: null, error: null }),
        ehGestao ? getForaDoEstoqueNaOlx() : Promise.resolve({ data: null, error: null }),
      ])
      if (!ativo) return
      setAgora(momento)
      setFalhou(Boolean(r.error || f.error || o.error))
      if (!r.error) setDados(r.data)
      if (!f.error) setFechadosSemCarro(f.data)
      if (!o.error) setForaDoEstoqueOlx(o.data)
      setCarregando(false)
    }
    void carregar()
    return () => {
      ativo = false
    }
  }, [ehGestao, recarregarChave])

  const semClara = useMemo(
    () =>
      dados ? leadsSemClara(dados.leads, dados.mensagens, dados.leadsComNotaClara, agora) : [],
    [dados, agora],
  )
  const semResposta = useMemo(
    () => (dados ? novosSemRespostaHumana(dados.leads, dados.mensagens, agora) : []),
    [dados, agora],
  )
  const visitas = useMemo(
    () => (dados ? visitasHojeEAmanha(dados.visitas, agora) : []),
    [dados, agora],
  )

  const pendenciasVenda = (vendidosSemData ?? 0) + (fechadosSemCarro ?? 0)
  const total =
    semClara.length +
    semResposta.length +
    visitas.length +
    (ehGestao ? pendenciasVenda + portaisComProblema.length + (foraDoEstoqueOlx ?? 0) : 0)

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-blue-600" />
          {ehGestao ? 'Lista de hoje da equipe' : 'Minha lista de hoje'}
        </CardTitle>
        <p className="text-xs text-slate-500">
          {ehGestao
            ? 'O que a equipe precisa resolver agora, de todos os leads.'
            : 'O que você precisa resolver agora, nos leads que são seus.'}{' '}
          Clique numa linha para ver os leads.
        </p>
      </CardHeader>
      <CardContent>
        {carregando && !dados ? (
          <p className="text-sm text-slate-500 py-4">Carregando a lista…</p>
        ) : falhou && !dados ? (
          <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-md px-3 py-2">
            Não foi possível carregar a lista agora. Clique no botão de atualizar do painel.
          </p>
        ) : (
          <>
            {total === 0 && (
              <p className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-md px-3 py-2 mb-2">
                Tudo em dia por aqui.
              </p>
            )}
            <ul className="divide-y divide-slate-100">
              <LinhaTarefa
                icone={<AlertOctagon className="w-5 h-5 text-red-600" />}
                titulo="Leads sem atendimento da Clara"
                explicacao="Há mais de 30 min, nos últimos 7 dias. Prioridade máxima."
                total={semClara.length}
                cor="vermelho"
              >
                <ListaLeads itens={semClara} />
              </LinhaTarefa>
              <LinhaTarefa
                icone={<Clock className="w-5 h-5" />}
                titulo={`Leads novos sem resposta da equipe há mais de ${PRAZO_RESPOSTA_HUMANA_H} h`}
                explicacao="Na etapa Novo e sem nenhuma mensagem de uma pessoa da equipe."
                total={semResposta.length}
                cor="laranja"
              >
                <ListaLeads itens={semResposta} />
              </LinhaTarefa>
              <LinhaTarefa
                icone={<CalendarClock className="w-5 h-5" />}
                titulo="Visitas e avaliações de hoje e amanhã"
                explicacao="Agendamentos que não foram cancelados."
                total={visitas.length}
                cor="azul"
              >
                <ListaVisitas itens={visitas} />
              </LinhaTarefa>
              {ehGestao && (
                <LinhaTarefa
                  icone={<Link2 className="w-5 h-5" />}
                  titulo="Vendas para completar"
                  explicacao={`${vendidosSemData ?? 0} carro(s) vendido(s) sem data de venda · ${
                    fechadosSemCarro ?? 0
                  } lead(s) em Venda fechada sem o carro ligado.`}
                  total={pendenciasVenda}
                  cor="cinza"
                >
                  <div className="flex flex-wrap gap-3 text-xs">
                    {onLigarVendas && (
                      <button
                        type="button"
                        onClick={onLigarVendas}
                        className="text-blue-600 hover:underline"
                      >
                        Conciliar vendas
                      </button>
                    )}
                    <Link to="/admin/estoque" className="text-blue-600 hover:underline">
                      Abrir Estoque
                    </Link>
                  </div>
                </LinhaTarefa>
              )}
              {ehGestao && (
                <LinhaTarefa
                  icone={<RefreshCw className="w-5 h-5" />}
                  titulo="Portais com erro ou parados"
                  explicacao="Erro nas últimas 24 h ou o robô do portal parou de rodar."
                  total={portaisComProblema.length}
                  cor="laranja"
                >
                  <p className="text-xs text-slate-600">
                    {portaisComProblema.join(', ')}.{' '}
                    <Link to="/admin/portais" className="text-blue-600 hover:underline">
                      Abrir Portais
                    </Link>
                  </p>
                </LinhaTarefa>
              )}
              {ehGestao && (
                <LinhaTarefa
                  icone={<Megaphone className="w-5 h-5" />}
                  titulo="Vendidos ainda anunciados na OLX"
                  explicacao="Carro que saiu do estoque e continua no ar na OLX. A OLX não tira sozinha."
                  total={foraDoEstoqueOlx ?? 0}
                  cor="vermelho"
                >
                  <p className="text-xs text-slate-600">
                    Remova o anúncio em{' '}
                    <Link to="/admin/portais" className="text-blue-600 hover:underline">
                      Portais
                    </Link>
                    .
                  </p>
                </LinhaTarefa>
              )}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
