import { useEffect, useMemo, useState } from 'react'
import { Award, Info, Printer, RefreshCw, Tags, TrendingDown, Users } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { MiniaturaAnuncio } from '@/components/admin/leads/MiniaturaAnuncio'
import { MonitoramentoImpressao } from '@/components/admin/ads/MonitoramentoImpressao'
import { SaldoMetaCard } from '@/components/admin/ads/SaldoMetaCard'
import {
  getCriativosAds,
  getDesempenhoAds,
  getLeadsPorAnuncio,
  getPublicoAds,
  getUltimaColetaAds,
  type CriativoAds,
  type DesempenhoDiario,
  type PublicoDiario,
} from '@/services/ads-monitoramento'
import {
  EXPLICA_ETIQUETA,
  PADRAO_NOME,
  ROTULO_ETIQUETA,
  ROTULO_FORMATO,
  ROTULO_OBJETIVO,
  ROTULO_PLATAFORMA,
  compararTotais,
  inteiro,
  moeda,
  montarResumoCopy,
  pct,
  rotuloFormato,
  somarPorAnuncio,
  somarPorFormato,
  somarPorObjetivo,
  somarPublico,
  textoVariacao,
  type Etiqueta,
  type Formato,
  type LinhaGrupo,
  type Objetivo,
  type Plataforma,
} from '@/lib/ads-monitoramento'

// Aba Anúncios > Monitoramento (18/12/2026, Fase 2 do plano aprovado pela Dryka). Mostra qual
// anúncio, formato e público mais gera CONVERSA INICIADA no WhatsApp, com filtros e relatório
// para impressão para a copywriter (Adriana). Os números vêm da coleta diária (function
// ads-monitoramento-sync); aqui só se lê. Nenhum dado de cliente aparece na tela.
// 20/12/2026: Google Ads (seletor de plataforma; as duas nunca são somadas, cada uma conta a
// conversa do seu jeito), objetivo e padrão de nomes (Fase 3) e comparação com o período
// anterior (relatório semanal = 7 dias contra os 7 dias antes).

const FUSO = 'America/Sao_Paulo'
const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date())
const diasAtras = (dias: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(
    new Date(Date.now() - dias * 24 * 60 * 60 * 1000),
  )
const formatarDia = (iso: string) => iso.split('-').reverse().join('/')

const PERIODOS: Record<string, string> = {
  '7': 'Últimos 7 dias',
  '14': 'Últimos 14 dias',
  '30': 'Últimos 30 dias',
  '90': 'Últimos 90 dias',
}

const COR_ETIQUETA: Record<Etiqueta, string> = {
  vencedor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  em_teste: 'bg-slate-100 text-slate-700 border-slate-200',
  pouca_entrega: 'bg-amber-50 text-amber-800 border-amber-200',
  sem_conversa: 'bg-red-50 text-red-700 border-red-200',
}

function TabelaGrupo({
  titulo,
  descricao,
  linhas,
}: {
  titulo: string
  descricao: string
  linhas: LinhaGrupo[]
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{titulo}</CardTitle>
        <CardDescription>{descricao}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {linhas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem dados no período.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Grupo</TableHead>
                <TableHead className="text-right">Gasto</TableHead>
                <TableHead className="text-right">% do gasto</TableHead>
                <TableHead className="text-right">Conversas</TableHead>
                <TableHead className="text-right">% das conversas</TableHead>
                <TableHead className="text-right">Custo/conversa</TableHead>
                <TableHead className="text-right">CTR</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((l) => (
                <TableRow key={l.chave}>
                  <TableCell className="font-medium">{l.rotulo}</TableCell>
                  <TableCell className="text-right">{moeda(l.gasto)}</TableCell>
                  <TableCell className="text-right">{pct(l.pctGasto, 0)}</TableCell>
                  <TableCell className="text-right">{inteiro(l.conversas)}</TableCell>
                  <TableCell className="text-right">{pct(l.pctConversas, 0)}</TableCell>
                  <TableCell className="text-right">{moeda(l.custoConversa)}</TableCell>
                  <TableCell className="text-right">{pct(l.ctr, 2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

export function MonitoramentoCampanhas() {
  const [plataforma, setPlataforma] = useState<Plataforma>('meta')
  const [objetivo, setObjetivo] = useState<'todos' | Objetivo>('todos')
  const [anterior, setAnterior] = useState<DesempenhoDiario[]>([])
  const [periodo, setPeriodo] = useState('30')
  const [formato, setFormato] = useState<'todos' | Formato>('todos')
  const [campanha, setCampanha] = useState('todas')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [criativos, setCriativos] = useState<CriativoAds[]>([])
  const [desempenho, setDesempenho] = useState<DesempenhoDiario[]>([])
  const [publico, setPublico] = useState<PublicoDiario[]>([])
  const [leads, setLeads] = useState<Record<string, number>>({})
  const [ultimaColeta, setUltimaColeta] = useState<string | null>(null)
  const [previa, setPrevia] = useState(false)
  const [impressoEm, setImpressoEm] = useState(new Date())
  const [recarregar, setRecarregar] = useState(0)

  const ate = hojeBR()
  const desde = diasAtras(Number(periodo) - 1)
  // Período anterior de mesmo tamanho, para a comparação.
  const desdeAnterior = diasAtras(2 * Number(periodo) - 1)

  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      setCarregando(true)
      setErro(null)
      const [c, d, p, u] = await Promise.all([
        getCriativosAds(plataforma),
        getDesempenhoAds(plataforma, desdeAnterior, ate),
        getPublicoAds(plataforma, desde, ate),
        getUltimaColetaAds(plataforma),
      ])
      if (!vivo) return
      if (c.error || d.error || p.error) {
        setErro('Não foi possível carregar os números dos anúncios. Tente de novo em instantes.')
        setCarregando(false)
        return
      }
      const atual = (d.data ?? []).filter((x) => x.data >= desde)
      const antes = (d.data ?? []).filter((x) => x.data < desde)
      // Leads por anúncio só existem na Meta (id do anúncio no clique para WhatsApp).
      const ids = [...new Set(atual.map((x) => x.anuncio_id))]
      const fim = new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 24 * 60 * 60 * 1000)
      const l =
        plataforma === 'meta'
          ? await getLeadsPorAnuncio(
              ids,
              new Date(`${desde}T00:00:00-03:00`).toISOString(),
              fim.toISOString(),
            )
          : { data: {} as Record<string, number> }
      if (!vivo) return
      setCriativos(c.data ?? [])
      setDesempenho(atual)
      setAnterior(antes)
      setPublico(p.data ?? [])
      setLeads(l.data ?? {})
      setUltimaColeta(u.data)
      setCarregando(false)
    }
    carregar()
    return () => {
      vivo = false
    }
  }, [plataforma, desde, desdeAnterior, ate, recarregar])

  const campanhas = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const c of criativos)
      if (c.campanha_id) mapa.set(c.campanha_id, c.campanha_nome || c.campanha_id)
    return [...mapa.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [criativos])

  const dados = useMemo(() => {
    const geral = somarPorAnuncio(desempenho, criativos, leads)
    const linhas = geral.linhas.filter(
      (l) =>
        (formato === 'todos' || l.formato === formato) &&
        (objetivo === 'todos' || l.objetivo === objetivo) &&
        (campanha === 'todas' || l.campanha_id === campanha),
    )
    const idsFiltrados = new Set(linhas.map((l) => l.anuncio_id))
    const filtrado = somarPorAnuncio(
      desempenho.filter((d) => idsFiltrados.has(d.anuncio_id)),
      criativos,
      leads,
    )
    // As etiquetas comparam com a conta inteira do período, não só com o filtro.
    const etiquetaGeral = new Map(geral.linhas.map((l) => [l.anuncio_id, l.etiqueta]))
    for (const l of filtrado.linhas) l.etiqueta = etiquetaGeral.get(l.anuncio_id) ?? l.etiqueta
    const formatos = somarPorFormato(filtrado.linhas)
    const objetivos = somarPorObjetivo(filtrado.linhas)
    // Mesmos filtros aplicados ao período anterior.
    const anteriorFiltrado = somarPorAnuncio(anterior, criativos, {})
    const idsAntes = new Set(
      anteriorFiltrado.linhas
        .filter(
          (l) =>
            (formato === 'todos' || l.formato === formato) &&
            (objetivo === 'todos' || l.objetivo === objetivo) &&
            (campanha === 'todas' || l.campanha_id === campanha),
        )
        .map((l) => l.anuncio_id),
    )
    const totaisAntes = somarPorAnuncio(
      anterior.filter((d) => idsAntes.has(d.anuncio_id)),
      criativos,
      {},
    ).totais
    const comparacao = compararTotais(filtrado.totais, totaisAntes)
    // Público é da conta inteira (a Meta não cruza idade/posição por anúncio nesta coleta).
    const idadeSexo = somarPublico(publico, 'idade_sexo')
    const posicoes = somarPublico(publico, 'posicionamento')
    const resumo = montarResumoCopy(
      filtrado.linhas,
      formatos,
      idadeSexo,
      posicoes,
      filtrado.totais,
      objetivos,
    )
    return {
      linhas: filtrado.linhas,
      totais: filtrado.totais,
      comparacao,
      objetivos,
      formatos,
      idadeSexo,
      posicoes,
      resumo,
    }
  }, [desempenho, anterior, criativos, leads, publico, formato, objetivo, campanha])

  const textoFiltros = `${ROTULO_PLATAFORMA[plataforma]} · Período: ${formatarDia(desde)} a ${formatarDia(ate)} · Formato: ${
    formato === 'todos' ? 'Todos' : rotuloFormato(plataforma, formato)
  } · Objetivo: ${objetivo === 'todos' ? 'Todos' : ROTULO_OBJETIVO[objetivo]} · Campanha: ${
    campanha === 'todas' ? 'Todas' : (campanhas.find(([id]) => id === campanha)?.[1] ?? campanha)
  }`

  const abrirPrevia = () => {
    setImpressoEm(new Date())
    setPrevia(true)
  }
  const imprimir = () => {
    setImpressoEm(new Date())
    setTimeout(() => window.print(), 100)
  }

  useEffect(() => {
    if (!previa) return
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setPrevia(false)
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [previa])

  const { linhas, totais, comparacao, objetivos, formatos, idadeSexo, posicoes, resumo } = dados
  const ehGoogle = plataforma === 'google'
  const foraDoPadrao = linhas.filter((l) => !l.nomeNoPadrao)
  const formatosDaPlataforma: Formato[] = ehGoogle
    ? ['outro', 'imagem']
    : (Object.keys(ROTULO_FORMATO) as Formato[])
  const trocarPlataforma = (v: string) => {
    setPlataforma(v as Plataforma)
    setFormato('todos')
    setCampanha('todas')
  }
  const semDados = !carregando && !erro && desempenho.length === 0

  return (
    <div className="space-y-6">
      {!ehGoogle && <SaldoMetaCard />}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Monitoramento de Campanhas</CardTitle>
          <CardDescription>
            O que gera mais <strong>conversa iniciada no WhatsApp</strong>: anúncio, formato e
            público. Os números são copiados de cada plataforma uma vez por dia, de manhã cedo. Meta
            e Google ficam separados: cada uma conta a conversa do seu jeito, então não se somam.
            {ultimaColeta && (
              <>
                {' '}
                Última coleta:{' '}
                {new Date(ultimaColeta).toLocaleString('pt-BR', {
                  timeZone: FUSO,
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
                .
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Plataforma</span>
            <Select value={plataforma} onValueChange={trocarPlataforma}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ROTULO_PLATAFORMA) as Plataforma[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {ROTULO_PLATAFORMA[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Período</span>
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PERIODOS).map(([v, r]) => (
                  <SelectItem key={v} value={v}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Formato</span>
            <Select value={formato} onValueChange={(v) => setFormato(v as 'todos' | Formato)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {formatosDaPlataforma.map((f) => (
                  <SelectItem key={f} value={f}>
                    {rotuloFormato(plataforma, f)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Objetivo</span>
            <Select value={objetivo} onValueChange={(v) => setObjetivo(v as 'todos' | Objetivo)}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {(Object.keys(ROTULO_OBJETIVO) as Objetivo[]).map((o) => (
                  <SelectItem key={o} value={o}>
                    {ROTULO_OBJETIVO[o]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-muted-foreground">Campanha</span>
            <Select value={campanha} onValueChange={setCampanha}>
              <SelectTrigger className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas</SelectItem>
                {campanhas.map(([id, nome]) => (
                  <SelectItem key={id} value={id}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 ml-auto">
            <Button
              variant="outline"
              onClick={() => setRecarregar((x) => x + 1)}
              disabled={carregando}
            >
              <RefreshCw className="w-4 h-4 mr-2" /> Atualizar tela
            </Button>
            <Button onClick={abrirPrevia} disabled={carregando || semDados}>
              <Printer className="w-4 h-4 mr-2" /> Imprimir relatório
            </Button>
          </div>
        </CardContent>
      </Card>

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      {carregando ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : semDados ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Ainda não há números coletados para este período. A coleta roda uma vez por dia; depois
            da primeira rodada os anúncios aparecem aqui.
          </CardContent>
        </Card>
      ) : (
        !erro && (
          <>
            <div className="grid gap-4 grid-cols-2 md:grid-cols-5">
              {[
                ['Gasto', moeda(totais.gasto), textoVariacao(comparacao.gasto)],
                [
                  'Conversas iniciadas',
                  inteiro(totais.conversas),
                  textoVariacao(comparacao.conversas),
                ],
                [
                  'Custo por conversa',
                  moeda(totais.custoConversa),
                  textoVariacao(comparacao.custoConversa),
                ],
                [
                  ehGoogle ? 'CTR (cliques)' : 'CTR (cliques no link)',
                  pct(totais.ctr, 2),
                  textoVariacao(comparacao.ctr),
                ],
                [
                  'Leads no CRM',
                  ehGoogle ? '—' : inteiro(totais.leads),
                  ehGoogle ? 'só para anúncios da Meta' : '',
                ],
              ].map(([rotulo, valor, sub]) => (
                <Card key={rotulo}>
                  <CardContent className="pt-5">
                    <p className="text-xs text-muted-foreground">{rotulo}</p>
                    <p className="text-2xl font-semibold">{valor}</p>
                    {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
                  </CardContent>
                </Card>
              ))}
            </div>
            {ehGoogle && (
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <Info className="w-4 h-4 shrink-0" />
                No Google, "conversa iniciada" é a conversão "Conversation started" contada pelo
                próprio Google (pode vir fracionada e é arredondada por dia). Anúncios de texto da
                Pesquisa não têm imagem; na Performance Max cada linha é um grupo (um veículo) e a
                imagem é a primeira do grupo.
              </p>
            )}

            <Card className="border-indigo-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Award className="w-4 h-4 text-indigo-600" /> Resumo para a copywriter
                </CardTitle>
                <CardDescription>
                  Tirado só dos números do período, por regra fixa (sem opinião de IA).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {resumo.amostraPequena && (
                  <p className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-amber-900">
                    <Info className="w-4 h-4 mt-0.5 shrink-0" />
                    Amostra pequena ({inteiro(totais.conversas)} conversas): trate como pista, não
                    como regra.
                  </p>
                )}
                <div>
                  <p className="font-medium">
                    Seguir como padrão (menor custo por conversa, 3 conversas ou mais):
                  </p>
                  {resumo.melhores.length === 0 ? (
                    <p className="text-muted-foreground">
                      Nenhum anúncio com 3 conversas ou mais ainda.
                    </p>
                  ) : (
                    <ul className="list-disc pl-5">
                      {resumo.melhores.map((l) => (
                        <li key={l.anuncio_id}>
                          {l.nome} ({rotuloFormato(l.plataforma, l.formato)}):{' '}
                          {inteiro(l.conversas)} conversas a {moeda(l.custoConversa)} cada
                          {l.titulo ? `. Título: "${l.titulo}"` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="font-medium flex items-center gap-1">
                    <TrendingDown className="w-4 h-4 text-red-600" /> Rever ou evitar:
                  </p>
                  {resumo.piores.length === 0 ? (
                    <p className="text-muted-foreground">Nada a apontar no período.</p>
                  ) : (
                    <ul className="list-disc pl-5">
                      {resumo.piores.map((l) => (
                        <li key={l.anuncio_id}>
                          {l.nome} ({rotuloFormato(l.plataforma, l.formato)}): {moeda(l.gasto)}{' '}
                          gastos,{' '}
                          {l.conversas === 0
                            ? 'nenhuma conversa'
                            : `${inteiro(l.conversas)} conversas a ${moeda(l.custoConversa)} cada`}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <ul className="list-disc pl-5">
                  <li>
                    Objetivo com menor custo por conversa:{' '}
                    {resumo.melhorObjetivo
                      ? `${resumo.melhorObjetivo.rotulo} (${moeda(resumo.melhorObjetivo.custoConversa)} por conversa)`
                      : 'ainda sem conversas suficientes'}
                  </li>
                  <li>
                    Formato com menor custo por conversa:{' '}
                    {resumo.melhorFormato
                      ? `${resumo.melhorFormato.rotulo} (${moeda(resumo.melhorFormato.custoConversa)} por conversa)`
                      : 'ainda sem conversas suficientes'}
                  </li>
                  {!ehGoogle && (
                    <>
                      <li>
                        Público que mais conversou:{' '}
                        {resumo.publicoTop
                          ? `${resumo.publicoTop.rotulo}, ${pct(resumo.publicoTop.pctConversas, 0)} das conversas com ${pct(resumo.publicoTop.pctGasto, 0)} do gasto`
                          : 'sem dados'}
                      </li>
                      <li>
                        Posicionamento com menor custo por conversa:{' '}
                        {resumo.posicaoTop
                          ? `${resumo.posicaoTop.rotulo} (${moeda(resumo.posicaoTop.custoConversa)} por conversa)`
                          : 'ainda sem conversas suficientes'}
                      </li>
                    </>
                  )}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Ranking dos anúncios</CardTitle>
                <CardDescription>
                  Ordenado por conversas iniciadas. Toque na imagem para ampliar. "Leads no CRM"
                  conta os leads que você tem permissão de ver.
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Anúncio</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead className="text-right">Gasto</TableHead>
                      <TableHead className="text-right">Impressões</TableHead>
                      <TableHead className="text-right">Cliques</TableHead>
                      <TableHead className="text-right">CTR</TableHead>
                      <TableHead className="text-right">Conversas</TableHead>
                      <TableHead className="text-right">Custo/conversa</TableHead>
                      <TableHead className="text-right">Leads CRM</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhas.map((l) => (
                      <TableRow key={l.anuncio_id}>
                        <TableCell>
                          <div className="flex items-center gap-3 min-w-[260px]">
                            {l.imagem_url ? (
                              <MiniaturaAnuncio
                                imagem={l.imagem_url}
                                titulo={l.titulo}
                                texto={l.texto}
                                rotulo="Criativo do anúncio"
                              />
                            ) : (
                              <div className="h-12 w-12 shrink-0 rounded-md border bg-muted" />
                            )}
                            <div>
                              <p className="font-medium leading-tight">{l.nome}</p>
                              <p className="text-xs text-muted-foreground">
                                {rotuloFormato(l.plataforma, l.formato)} ·{' '}
                                {ROTULO_OBJETIVO[l.objetivo]}
                                {l.campanha_nome ? ` · ${l.campanha_nome}` : ''}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge variant="outline" className={COR_ETIQUETA[l.etiqueta]}>
                                {ROTULO_ETIQUETA[l.etiqueta]}
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs">
                              {EXPLICA_ETIQUETA[l.etiqueta]}
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="text-right">{moeda(l.gasto)}</TableCell>
                        <TableCell className="text-right">{inteiro(l.impressoes)}</TableCell>
                        <TableCell className="text-right">{inteiro(l.cliques)}</TableCell>
                        <TableCell className="text-right">{pct(l.ctr, 2)}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {inteiro(l.conversas)}
                        </TableCell>
                        <TableCell className="text-right">{moeda(l.custoConversa)}</TableCell>
                        <TableCell className="text-right">
                          {ehGoogle ? '—' : inteiro(l.leads)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <TabelaGrupo
                titulo="Por objetivo"
                descricao="Tirado do nome do anúncio e da campanha, com os filtros acima."
                linhas={objetivos}
              />
              <TabelaGrupo
                titulo="Por formato"
                descricao="Formatos lado a lado, com os filtros acima."
                linhas={formatos}
              />
            </div>
            {!ehGoogle && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Tags className="w-4 h-4" /> Padrão de nomes dos anúncios
                  </CardTitle>
                  <CardDescription>
                    Padrão: <code>{PADRAO_NOME}</code> (ex.: CEC_DEZ_Imagem_Venda_HB20X_2021). O
                    objetivo e o formato desta tela saem do nome; anúncio fora do padrão cai em "
                    {ROTULO_OBJETIVO.outros}" ou é adivinhado pela campanha.
                  </CardDescription>
                </CardHeader>
                <CardContent className="text-sm">
                  {foraDoPadrao.length === 0 ? (
                    <p className="text-muted-foreground">
                      Todos os anúncios do período seguem o padrão.
                    </p>
                  ) : (
                    <>
                      <p className="mb-1">
                        {inteiro(foraDoPadrao.length)} anúncio(s) fora do padrão no período:
                      </p>
                      <ul className="list-disc pl-5 text-muted-foreground">
                        {foraDoPadrao.map((l) => (
                          <li key={l.anuncio_id}>
                            {l.nome} (lido como: {ROTULO_OBJETIVO[l.objetivo]})
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </CardContent>
              </Card>
            )}
            {!ehGoogle && (
              <div className="grid gap-6 lg:grid-cols-2">
                <TabelaGrupo
                  titulo="Público: sexo e idade"
                  descricao="Conta inteira no período (não muda com os filtros de formato e campanha)."
                  linhas={idadeSexo}
                />
                <TabelaGrupo
                  titulo="Onde o anúncio apareceu"
                  descricao="Conta inteira no período (não muda com os filtros de formato e campanha)."
                  linhas={posicoes}
                />
              </div>
            )}
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Users className="w-4 h-4 shrink-0" />
              {ehGoogle
                ? 'Público por idade e sexo do Google não é coletado: a Performance Max não informa.'
                : 'A Meta não informa renda nem "classe social" do público: não dá para medir classe por aqui. Os números de público são agregados pela própria Meta, sem identificar pessoas.'}
            </p>
          </>
        )
      )}

      <MonitoramentoImpressao
        previa={previa}
        onFechar={() => setPrevia(false)}
        onImprimir={imprimir}
        impressoEm={impressoEm}
        filtros={textoFiltros}
        plataforma={plataforma}
        comparacao={comparacao}
        objetivos={objetivos}
        linhas={linhas}
        totais={totais}
        formatos={formatos}
        idadeSexo={idadeSexo}
        posicoes={posicoes}
        resumo={resumo}
      />
    </div>
  )
}
