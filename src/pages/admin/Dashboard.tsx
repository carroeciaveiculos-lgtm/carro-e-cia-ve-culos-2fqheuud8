import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { usePermissoes } from '@/hooks/use-permissoes'
import { ConciliarVendasDialog } from '@/components/admin/vendas/ConciliarVendasDialog'
import { MinhaListaDeHoje } from '@/components/admin/dashboard/MinhaListaDeHoje'
import { supabase } from '@/lib/supabase/client'
import { ModuleCard } from '@/components/admin/ModuleCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
import {
  getLeadsParaDashboard,
  getPaginasPublicadas,
  getResumoSync,
  getVeiculosParaDashboard,
  type ResumoSyncPlataforma,
} from '@/services/dashboard'
import {
  PERIODOS,
  PERIODO_PADRAO,
  calcularMetricasEstoque,
  calcularMetricasLeads,
  lerDataBanco,
  situacaoSync,
  type LeadDashboard,
  type PeriodoDashboard,
  type VeiculoDashboard,
} from '@/lib/dashboard-metricas'
import {
  Car,
  Target,
  Monitor,
  Banknote,
  FileText,
  Users,
  Clock,
  TrendingUp,
  AlertTriangle,
  CameraOff,
  Settings,
  Activity,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Link2,
} from 'lucide-react'

const ALL_MODULES = [
  { id: 'estoque', icon: Car, line1: 'Estoque e', line2: 'Integrador', route: '/admin/estoque' },
  { id: 'crm', icon: Target, line1: 'Gerenciador', line2: 'de Leads', route: '/admin/crm' },
  { id: 'site', icon: Monitor, line1: 'Gerenciador', line2: 'do Site', route: '/admin/conteudo' },
  {
    id: 'financiamento',
    icon: Banknote,
    line1: 'Simulador de',
    line2: 'Financiamentos',
    route: '/admin/financiamento',
  },
  {
    id: 'administrativo',
    icon: FileText,
    line1: 'Administrativo',
    line2: 'e NFs',
    route: '/admin/administrativo',
  },
  {
    id: 'marketing',
    icon: Activity,
    line1: 'Marketing e',
    line2: 'Automações',
    route: '/admin/marketing',
  },
  {
    id: 'configuracoes',
    icon: Settings,
    line1: 'Configurações',
    line2: 'Sistema e IA',
    route: '/admin/configuracoes',
  },
]

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [userName, setUserName] = useState('')
  const [userModules, setUserModules] = useState<string[]>([])
  const [periodo, setPeriodo] = useState<PeriodoDashboard>(PERIODO_PADRAO)
  const { podeAtribuir: ehGestao } = usePermissoes()
  const [conciliarAberto, setConciliarAberto] = useState(false)

  // Linhas brutas (buscadas uma vez); os números saem delas conforme o período.
  const [leads, setLeads] = useState<LeadDashboard[] | null>(null)
  const [veiculos, setVeiculos] = useState<VeiculoDashboard[] | null>(null)
  const [pagesPublished, setPagesPublished] = useState(0)
  const [syncSummary, setSyncSummary] = useState<ResumoSyncPlataforma[]>([])
  const [carregando, setCarregando] = useState(true)
  const [falhas, setFalhas] = useState<string[]>([])
  const [recarregarLista, setRecarregarLista] = useState(0)

  const carregar = async () => {
    setCarregando(true)
    const [rLeads, rVeiculos, rPaginas, rSync] = await Promise.all([
      getLeadsParaDashboard(),
      getVeiculosParaDashboard(),
      getPaginasPublicadas(),
      getResumoSync(),
    ])
    const erros: string[] = []
    if (rLeads.error) erros.push('leads')
    else setLeads(rLeads.data || [])
    if (rVeiculos.error) erros.push('estoque')
    else setVeiculos(rVeiculos.data || [])
    if (rPaginas.error) erros.push('páginas do site')
    else setPagesPublished(rPaginas.data)
    if (rSync.error) erros.push('sincronizações')
    else setSyncSummary(rSync.data || [])
    setFalhas(erros)
    setCarregando(false)
  }

  useEffect(() => {
    if (user) {
      supabase
        .from('usuarios')
        .select('nome, modulos')
        .eq('id', user.id)
        .single()
        .then(({ data }) => {
          if (data) {
            setUserName(data.nome)
            setUserModules(data.modulos || [])
          }
        })

      carregar()
    }
  }, [user])

  const ml = useMemo(() => (leads ? calcularMetricasLeads(leads, periodo) : null), [leads, periodo])
  const me = useMemo(
    () => (veiculos ? calcularMetricasEstoque(veiculos, periodo) : null),
    [veiculos, periodo],
  )
  const portaisComProblema = useMemo(
    () =>
      syncSummary
        .filter((s) => {
          const situacao = situacaoSync(s)
          return situacao === 'com_erro' || situacao === 'atrasado'
        })
        .map((s) => s.nome),
    [syncSummary],
  )
  const rotuloPeriodo = PERIODOS.find((p) => p.id === periodo)?.rotulo || ''
  const num = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString('pt-BR'))

  const handleModuleClick = (route: string, modulo: string) => {
    // O registro de acesso não segura mais a navegação (antes a tela esperava a gravação).
    void supabase
      .from('access_log')
      .insert({ usuario_id: user?.id, modulo: modulo, acao: 'acessou' })
    navigate(route)
  }

  const isAdminMaster =
    user?.email === 'lgacomerciodeveiculos@gmail.com' ||
    user?.email === 'adriana.araujo@kmzero.com.br'
  const visibleModules = ALL_MODULES.filter((m) => userModules.includes(m.id) || isAdminMaster)

  const exportCSV = () => {
    if (!ml || !me) return
    const rows: (string | number)[][] = [
      ['Métrica', 'Valor'],
      ['Período', rotuloPeriodo],
      ['Leads pendentes (agora)', ml.pendentes],
      ['Leads pendentes há mais de 24 h (agora)', ml.pendentesMais24h],
      ['Leads em atendimento (agora)', ml.emAtendimento],
      ['Leads recebidos no período', ml.leadsNoPeriodo],
      ['Leads fechados no período', ml.vendasNoPeriodo],
      ['Veículos vendidos no período', me.vendidosNoPeriodo],
      ['Conversão dos leads do período (%)', ml.conversaoPct.toFixed(1).replace('.', ',')],
      ['Estoque ativo', me.ativos],
      ['Estoque sem foto', me.semFoto],
      ['Estoque parado (+30 dias)', me.parados30d],
    ]
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
      .join('\n')
    // \uFEFF = marca UTF-8, para o Excel abrir os acentos certos.
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'relatorio_executivo.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const exportPDF = () => {
    window.print()
  }

  return (
    <div className="flex-1 p-4 md:p-8 bg-[#F4F6F8] print:bg-white print:p-0">
      <div className="max-w-6xl mx-auto space-y-8 print:space-y-4">
        <div className="flex justify-between items-center print:hidden mb-6">
          <h1 className="text-2xl font-bold text-slate-800">Visão Executiva</h1>
          <div className="flex gap-2">
            <button
              onClick={exportCSV}
              className="px-4 py-2 bg-white border border-slate-200 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
            >
              <FileText className="w-4 h-4" /> Exportar CSV
            </button>
            <button
              onClick={exportPDF}
              className="px-4 py-2 bg-blue-600 border border-transparent rounded-md text-sm font-medium text-white hover:bg-blue-700 flex items-center gap-2"
            >
              <FileText className="w-4 h-4" /> Exportar PDF
            </button>
          </div>
        </div>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 uppercase tracking-tight">
              Olá, {userName}.
            </h1>
            <p className="text-slate-500 text-sm">Resumo do seu centro de comando hoje</p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <label htmlFor="periodo-dashboard" className="text-sm text-slate-500">
              Período
            </label>
            <select
              id="periodo-dashboard"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as PeriodoDashboard)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              {PERIODOS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.rotulo}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                void carregar()
                setRecarregarLista((n) => n + 1)
              }}
              disabled={carregando}
              title="Atualizar números"
              className="h-9 w-9 flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${carregando ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {falhas.length > 0 && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 px-4 py-3 rounded-md text-sm border border-red-100">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Não foi possível carregar: {falhas.join(', ')}. Os números dessas partes não aparecem.
            Tente atualizar em alguns instantes.
          </div>
        )}

        <MinhaListaDeHoje
          ehGestao={ehGestao}
          vendidosSemData={me ? me.vendidosSemData : null}
          portaisComProblema={portaisComProblema}
          onLigarVendas={() => setConciliarAberto(true)}
          recarregarChave={recarregarLista}
        />

        {/* Dashboard de Indicadores */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-none shadow-sm bg-white overflow-hidden">
            <CardContent className="p-0">
              <div className="flex items-center p-4 gap-4 border-l-4 border-amber-500">
                <div className="p-3 bg-amber-50 text-amber-600 rounded-lg">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-medium">Leads Pendentes (agora)</p>
                  <h3 className="text-2xl font-bold text-slate-800">{num(ml?.pendentes)}</h3>
                  {ml && ml.pendentesMais24h > 0 && (
                    <p className="text-xs text-amber-700">
                      {num(ml.pendentesMais24h)} há mais de 24 h
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-white overflow-hidden">
            <CardContent className="p-0">
              <div className="flex items-center p-4 gap-4 border-l-4 border-blue-500">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-medium">Em Atendimento (agora)</p>
                  <h3 className="text-2xl font-bold text-slate-800">{num(ml?.emAtendimento)}</h3>
                  <p className="text-xs text-slate-400">em contato + agendamento</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-white overflow-hidden">
            <CardContent className="p-0">
              <div className="flex items-center p-4 gap-4 border-l-4 border-green-500">
                <div className="p-3 bg-green-50 text-green-600 rounded-lg">
                  <TrendingUp className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-medium">Vendas ({rotuloPeriodo})</p>
                  <h3 className="text-2xl font-bold text-slate-800">
                    {num(me?.vendidosNoPeriodo)}
                  </h3>
                  <p className="text-xs text-slate-400">
                    veículos vendidos · {num(ml?.vendasNoPeriodo)} leads fechados
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-white overflow-hidden">
            <CardContent className="p-0">
              <div className="flex items-center p-4 gap-4 border-l-4 border-slate-700">
                <div className="p-3 bg-slate-100 text-slate-700 rounded-lg">
                  <Car className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-medium">Estoque Ativo</p>
                  <h3 className="text-2xl font-bold text-slate-800">{num(me?.ativos)}</h3>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Últimas sincronizações por plataforma */}
        {syncSummary.length > 0 && (
          <Card className="shadow-sm border-none bg-white">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-slate-500" /> Sincronizações com Portais
              </CardTitle>
              <button
                onClick={() => navigate('/admin/portais')}
                className="text-xs text-blue-600 hover:underline font-medium"
              >
                Ver log completo →
              </button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {syncSummary.map((s) => {
                  const situacao = situacaoSync(s)
                  const estilo = {
                    ok: 'border-slate-100 bg-slate-50',
                    com_erro: 'border-red-200 bg-red-50',
                    atrasado: 'border-amber-200 bg-amber-50',
                    nunca: 'border-amber-200 bg-amber-50',
                  }[situacao]
                  return (
                    <div
                      key={s.platform}
                      className={`flex items-center gap-3 p-3 rounded-lg border ${estilo}`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.cor || '#999' }}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-700 truncate">{s.nome}</p>
                        <p className="text-[11px] text-slate-500">
                          {s.ultimaSincronizacao
                            ? `Última: ${lerDataBanco(s.ultimaSincronizacao)?.toLocaleString('pt-BR')}`
                            : 'Sem sincronizações registradas'}
                        </p>
                        {s.ultimaRodada && (
                          <p className="text-[11px] text-slate-500">
                            Robô conferiu: {lerDataBanco(s.ultimaRodada)?.toLocaleString('pt-BR')}
                          </p>
                        )}
                        {situacao === 'atrasado' && (
                          <p className="text-[11px] font-medium text-amber-700">
                            {s.ultimaRodada
                              ? 'O robô parou de rodar'
                              : 'Sem sincronizar há mais de 48 h'}
                          </p>
                        )}
                        {s.resultadoRodada === 'erro' && s.detalheRodada && (
                          <p
                            className="text-[11px] font-medium text-red-700 truncate"
                            title={s.detalheRodada}
                          >
                            Última rodada com erro
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span
                          className="flex items-center gap-1 text-green-600 font-medium"
                          title="Sucessos nas últimas 24 h"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> {s.sucessos24h}
                        </span>
                        {s.avisos24h > 0 && (
                          <span
                            className="flex items-center gap-1 text-amber-600 font-medium"
                            title="Avisos nas últimas 24 h"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" /> {s.avisos24h}
                          </span>
                        )}
                        <span
                          className="flex items-center gap-1 text-red-500 font-medium"
                          title="Erros nas últimas 24 h"
                        >
                          <XCircle className="w-3.5 h-3.5" /> {s.erros24h}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Funnel Health Dashboard */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="col-span-1 lg:col-span-2 shadow-sm border-none bg-white">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-slate-800">
                Leads por Origem ({rotuloPeriodo})
              </CardTitle>
              <p className="text-xs text-slate-500">
                Leads recebidos no período, incluindo o histórico importado do Skalo, sem os
                marcados como duplicados.
              </p>
            </CardHeader>
            <CardContent>
              {ml && ml.porOrigem.length === 0 ? (
                <p className="text-sm text-slate-500 py-12 text-center">
                  Nenhum lead recebido neste período.
                </p>
              ) : (
                <div className="h-[300px] w-full">
                  <ChartContainer
                    config={{
                      total: { label: 'Leads', color: 'hsl(var(--chart-1))' },
                      vendidos: { label: 'Fechados', color: 'hsl(var(--chart-2))' },
                    }}
                  >
                    <BarChart
                      data={ml?.porOrigem || []}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: '#64748b' }}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar
                        dataKey="total"
                        fill="hsl(var(--primary))"
                        radius={[4, 4, 0, 0]}
                        name="Leads"
                      />
                      <Bar
                        dataKey="vendidos"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        name="Fechados"
                      />
                    </BarChart>
                  </ChartContainer>
                </div>
              )}
            </CardContent>
          </Card>
          <Card className="col-span-1 shadow-sm border-none bg-white">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-slate-800">
                Conversão ({rotuloPeriodo})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center pt-6">
              <div className="relative w-48 h-48 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="96" cy="96" r="80" stroke="#f1f5f9" strokeWidth="16" fill="none" />
                  <circle
                    cx="96"
                    cy="96"
                    r="80"
                    stroke="#10b981"
                    strokeWidth="16"
                    fill="none"
                    strokeDasharray="502.65"
                    strokeDashoffset={502.65 - 502.65 * ((ml?.conversaoPct || 0) / 100)}
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center">
                  <span className="text-4xl font-bold text-slate-800">
                    {ml ? ml.conversaoPct.toFixed(1).replace('.', ',') : '—'}%
                  </span>
                  <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
                    Conversão
                  </span>
                </div>
              </div>
              <p className="text-center text-sm text-slate-500 mt-6">
                Dos {num(ml?.leadsNoPeriodo)} leads recebidos no período,
                <br />
                {num(ml?.fechadosDaCoorte)} já foram fechados.
              </p>
              {ml && ml.duplicadosIgnorados > 0 && (
                <p className="text-center text-[11px] text-slate-400 mt-2">
                  {num(ml.duplicadosIgnorados)} leads duplicados ficaram fora da conta.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Marketing Card */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl shadow-sm text-white p-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2 mb-2">
              <Activity className="w-6 h-6" /> Central de Redes Sociais
            </h2>
            <p className="text-blue-100 max-w-xl">
              Gere posts com Inteligência Artificial e gerencie suas redes sociais.
            </p>
          </div>
          <button
            onClick={() => handleModuleClick('/admin/central-social', 'central-social')}
            className="px-6 py-3 bg-white text-blue-700 font-semibold rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap"
          >
            Acessar
          </button>
        </div>

        {ehGestao && (
          <div className="flex justify-end print:hidden -mt-4">
            <button
              onClick={() => setConciliarAberto(true)}
              className="text-xs text-blue-600 hover:underline font-medium"
            >
              Conciliar vendas →
            </button>
            <ConciliarVendasDialog open={conciliarAberto} onOpenChange={setConciliarAberto} />
          </div>
        )}

        {/* Alertas de Qualidade de Estoque */}
        {me && (me.semFoto > 0 || me.parados30d > 0 || me.vendidosSemData > 0) && (
          <div className="flex flex-wrap gap-4">
            {me.semFoto > 0 && (
              <div className="flex items-center gap-2 bg-red-50 text-red-700 px-4 py-2 rounded-md text-sm border border-red-100 shadow-sm">
                <CameraOff className="w-4 h-4" /> <strong>{me.semFoto}</strong> veículos sem fotos.
              </div>
            )}
            {me.parados30d > 0 && (
              <div className="flex items-center gap-2 bg-orange-50 text-orange-700 px-4 py-2 rounded-md text-sm border border-orange-100 shadow-sm">
                <AlertTriangle className="w-4 h-4" /> <strong>{me.parados30d}</strong> veículos no
                estoque há mais de 30 dias.
              </div>
            )}
            {me.vendidosSemData > 0 && (
              <div className="flex items-center gap-2 bg-slate-100 text-slate-700 px-4 py-2 rounded-md text-sm border border-slate-200 shadow-sm">
                <AlertTriangle className="w-4 h-4" /> <strong>{me.vendidosSemData}</strong> veículos
                vendidos sem data de venda (não entram em "Vendas").
              </div>
            )}
          </div>
        )}

        <div>
          <h2 className="text-lg font-bold text-slate-800 mb-4">Acesso Rápido aos Módulos</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {visibleModules.map((m) => (
              <ModuleCard
                key={m.id}
                icon={m.icon}
                line1={m.line1}
                line2={m.line2}
                isNew={m.isNew}
                badgeText={
                  m.id === 'crm' && ml && ml.pendentes > 0
                    ? `${ml.pendentes} novos`
                    : m.id === 'site' && pagesPublished > 0
                      ? `${pagesPublished} online`
                      : undefined
                }
                onClick={() => handleModuleClick(m.route, m.id)}
              />
            ))}
            {ehGestao && (
              <ModuleCard
                icon={Link2}
                line1="Conciliar"
                line2="Vendas"
                onClick={() => setConciliarAberto(true)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
