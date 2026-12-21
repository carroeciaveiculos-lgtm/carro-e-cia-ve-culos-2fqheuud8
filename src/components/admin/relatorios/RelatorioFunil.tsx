import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { dataBR, hojeEmBrasilia, segundaDaSemana, somarDias, type Funil } from '@/lib/funil'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { getFunil } from '@/services/funil'
import { FunilConteudo } from './FunilConteudo'
import { FunilImpressao } from './FunilImpressao'

// Funil do anúncio à venda (21/12/2026, Etapa 5): semana de segunda a domingo ou as 4 semanas
// que terminam nela, sempre comparadas com o período anterior do mesmo tamanho.
export function RelatorioFunil() {
  const hoje = hojeEmBrasilia()
  // Abre na última semana completa.
  const [segunda, setSegunda] = useState(() => somarDias(segundaDaSemana(hoje), -7))
  const [semanas, setSemanas] = useState(1)
  const [dados, setDados] = useState<{ atual: Funil; anterior: Funil } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [previa, setPrevia] = useState(false)

  const periodo = useMemo(() => {
    const inicio = somarDias(segunda, -7 * (semanas - 1))
    return { inicio, fim: somarDias(segunda, 6), antes: somarDias(inicio, -7 * semanas) }
  }, [segunda, semanas])

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setErro(null)
    Promise.all([
      getFunil(periodo.inicio, periodo.fim),
      getFunil(periodo.antes, somarDias(periodo.inicio, -1)),
    ]).then(([a, b]) => {
      if (!ativo) return
      const falha = a.error || b.error
      setDados(!falha && a.data && b.data ? { atual: a.data, anterior: b.data } : null)
      setErro(falha ? mensagemErroAmigavel(falha) : null)
      setCarregando(false)
    })
    return () => {
      ativo = false
    }
  }, [periodo])

  const ultima = segunda >= segundaDaSemana(hoje)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Semana anterior"
          onClick={() => setSegunda(somarDias(segunda, -7))}
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <span className="font-semibold text-sm min-w-[190px] text-center" aria-live="polite">
          {dataBR(periodo.inicio)} a {dataBR(periodo.fim)}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Próxima semana"
          disabled={ultima}
          onClick={() => setSegunda(somarDias(segunda, 7))}
        >
          <ChevronRight className="w-4 h-4" />
        </Button>
        <Select value={String(semanas)} onValueChange={(v) => setSemanas(Number(v))}>
          <SelectTrigger className="w-[190px]" aria-label="Tamanho do período">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Uma semana</SelectItem>
            <SelectItem value="4">4 semanas somadas</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          className="ml-auto"
          disabled={!dados || carregando}
          onClick={() => setPrevia(true)}
        >
          <Printer className="w-4 h-4 mr-2" /> Imprimir
        </Button>
      </div>

      {ultima && (
        <p className="text-sm text-slate-600">Esta semana ainda não terminou: números parciais.</p>
      )}
      {carregando && (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
        </p>
      )}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      {dados && !carregando && <FunilConteudo {...dados} hoje={hoje} />}
      {dados && previa && (
        <FunilImpressao {...dados} hoje={hoje} onFechar={() => setPrevia(false)} />
      )}
    </div>
  )
}
