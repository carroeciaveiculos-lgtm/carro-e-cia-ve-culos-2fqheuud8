import type { ReactNode } from 'react'
import {
  avisos,
  dataBR,
  moeda,
  nomeCanal,
  NOME_PLATAFORMA,
  porPlataforma,
  totais,
  type Funil,
} from '@/lib/funil'
import { INTENCOES } from '@/lib/negociacao'

// Usado igual na tela e na folha de impressão: um lugar só para os números.

const NOME_EVENTO: Record<string, string> = {
  lead: 'Lead novo',
  qualificado: 'Lead qualificado',
  venda: 'Venda',
}
const NOME_STATUS: Record<string, string> = {
  aceito: 'Aceito',
  recusado: 'Recusado',
  falhou: 'Falhou (sem resposta)',
  pendente: 'Aguardando envio',
  desligado: 'Não enviado (envio desligado)',
}

function Quadro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="bg-white border rounded-lg p-4 break-inside-avoid">
      <h3 className="font-bold text-sm text-slate-800 mb-3">{titulo}</h3>
      {children}
    </section>
  )
}

function Tabela({ cabecalho, linhas }: { cabecalho: string[]; linhas: (string | number)[][] }) {
  if (linhas.length === 0) return <p className="text-sm text-slate-600">Nada neste período.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-slate-600">
            {cabecalho.map((c, i) => (
              <th
                key={c || 'nome'}
                className={`py-1.5 px-2 font-medium ${i ? 'text-right' : 'text-left'}`}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, n) => (
            <tr key={`${l[0]}-${n}`} className="border-b last:border-0">
              {l.map((v, i) => (
                <td
                  key={cabecalho[i]}
                  className={`py-1.5 px-2 ${i ? 'text-right tabular-nums whitespace-nowrap' : ''}`}
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Etapa({ rotulo, valor, antes }: { rotulo: string; valor: string; antes: string }) {
  return (
    <div className="bg-white border rounded-lg p-3">
      <p className="text-xs text-slate-600">{rotulo}</p>
      <p className="text-2xl font-bold text-slate-900 tabular-nums">{valor}</p>
      <p className="text-xs text-slate-600">Período anterior: {antes}</p>
    </div>
  )
}

export function FunilConteudo({
  atual,
  anterior,
  hoje,
}: {
  atual: Funil
  anterior: Funil
  hoje: string
}) {
  const t = totais(atual)
  const a = totais(anterior)
  const listaAvisos = avisos(atual, hoje)
  const canais = [...atual.canais].sort((x, y) => y.leads - x.leads || y.vendas - x.vendas)
  const campanhas = [...atual.campanhas].sort((x, y) => y.leads - x.leads || y.vendas - x.vendas)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Etapa rotulo="Leads novos" valor={String(t.leads)} antes={String(a.leads)} />
        <Etapa
          rotulo="Leads qualificados"
          valor={String(t.qualificados)}
          antes={String(a.qualificados)}
        />
        <Etapa rotulo="Visitas realizadas" valor={String(t.visitas)} antes={String(a.visitas)} />
        <Etapa
          rotulo={atual.ve_valores ? `Vendas (${moeda(t.valor)})` : 'Vendas'}
          valor={String(t.vendas)}
          antes={atual.ve_valores ? `${a.vendas} (${moeda(a.valor)})` : String(a.vendas)}
        />
      </div>

      {listaAvisos.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-950 break-inside-avoid">
          <h3 className="font-bold mb-1">Antes de ler os números</h3>
          <ul className="list-disc pl-5 space-y-0.5">
            {listaAvisos.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}

      <Quadro titulo="Investimento em anúncios">
        <Tabela
          cabecalho={[
            '',
            'Gasto',
            'Conversas',
            'Leads',
            'Qualificados',
            'Vendas',
            'Por conversa',
            'Por qualificado',
            'Por venda',
          ]}
          linhas={porPlataforma(atual, hoje).map((p) => [
            NOME_PLATAFORMA[p.plataforma],
            p.gasto === null ? 'sem coleta' : moeda(p.gasto),
            p.conversas === null ? '—' : Math.round(p.conversas),
            p.leads,
            p.qualificados,
            p.vendas,
            moeda(p.porConversa),
            moeda(p.porQualificado),
            moeda(p.porVenda),
          ])}
        />
        <p className="text-xs text-slate-600 mt-2">
          Conversas são contadas pela Meta e pelo Google, cada um do seu jeito: não some os dois. A
          venda conta na semana em que aconteceu, mesmo que o lead seja de antes.
        </p>
      </Quadro>

      <Quadro titulo="De onde vieram">
        <Tabela
          cabecalho={[
            'Canal',
            'Leads',
            'Qualificados',
            'Visitas',
            'Vendas',
            ...(atual.ve_valores ? ['Valor vendido'] : []),
          ]}
          linhas={canais.map((c) => [
            nomeCanal(c.canal),
            c.leads,
            c.qualificados,
            c.visitas,
            c.vendas,
            ...(atual.ve_valores ? [moeda(c.valor)] : []),
          ])}
        />
      </Quadro>

      <Quadro titulo="Por campanha">
        <Tabela
          cabecalho={['Campanha', 'Leads', 'Qualificados', 'Vendas']}
          linhas={campanhas.map((c) => [
            `${NOME_PLATAFORMA[c.canal]}: ${c.nome ?? c.campanha ?? 'campanha não identificada'}`,
            c.leads,
            c.qualificados,
            c.vendas,
          ])}
        />
        <p className="text-xs text-slate-600 mt-2">
          Google: a campanha é reconhecida pela frase pronta do anúncio ou pelo clique no site.
        </p>
      </Quadro>

      <Quadro titulo="O que os leads novos queriam">
        <Tabela
          cabecalho={['', 'Leads']}
          linhas={[
            ...INTENCOES.map((i) => [i.rotulo, atual.intencoes[i.id] ?? 0]),
            ['Ainda não informado', atual.intencoes.nao_informada ?? 0],
            ['Com carro de interesse anotado', atual.com_carro],
          ]}
        />
      </Quadro>

      {atual.eventos && (
        <Quadro titulo="Avisos enviados à Meta e ao Google">
          <Tabela
            cabecalho={['Aviso', 'Resposta', 'Quantidade']}
            linhas={atual.eventos.map((e) => [
              `${NOME_PLATAFORMA[e.plataforma]}: ${NOME_EVENTO[e.evento] ?? e.evento}`,
              NOME_STATUS[e.status] ?? e.status,
              e.total,
            ])}
          />
        </Quadro>
      )}
      <p className="text-xs text-slate-600">
        Comparação com {dataBR(anterior.inicio)} a {dataBR(anterior.fim)}. Lead repetido e lead
        importado de planilha não entram.
      </p>
    </div>
  )
}
