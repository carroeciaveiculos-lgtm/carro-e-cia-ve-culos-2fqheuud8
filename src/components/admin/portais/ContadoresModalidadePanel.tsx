import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  getContadoresModalidadeTodasPlataformas,
  getUsoPlanoOlx,
  type ContadorModalidade,
  type UsoPlano,
  type UsoPlanoOlx,
} from '@/services/platform-sync'

function LinhaUso({ rotulo, uso }: { rotulo: string; uso: UsoPlano }) {
  const cheio = uso.usados !== null && uso.usados >= uso.limite
  const largura = uso.usados === null ? 0 : Math.min(100, (uso.usados / uso.limite) * 100)
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-gray-600">
        <span className="truncate pr-2">{rotulo}</span>
        <span className={`font-semibold shrink-0 ${cheio ? 'text-red-600' : 'text-gray-800'}`}>
          {uso.usados === null
            ? `não informado (limite ${uso.limite})`
            : `${uso.usados} de ${uso.limite}`}
        </span>
      </div>
      <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden mt-0.5">
        <div
          className={`h-full rounded-full ${cheio ? 'bg-red-500' : 'bg-blue-500'}`}
          style={{ width: `${largura}%` }}
        />
      </div>
    </div>
  )
}

// OLX à parte: o número vem ao vivo da OLX (pode demorar ou falhar) e não pode
// segurar os contadores das outras plataformas. Falha mostra o motivo, nunca 0.
function CartaoOlx() {
  const [uso, setUso] = useState<UsoPlanoOlx | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    getUsoPlanoOlx()
      .then(({ data, error }) => {
        setUso(data)
        setErro(error)
      })
      .catch(() => setErro('Não consegui consultar a OLX agora.'))
  }, [])

  return (
    <div className="border rounded-md p-2">
      <Badge variant="secondary" className="text-[9px] mb-1.5">
        OLX
      </Badge>
      {uso ? (
        <div className="space-y-1.5">
          <LinhaUso rotulo="Básico" uso={uso.basico} />
          <LinhaUso rotulo="Destaque Ouro" uso={uso.destaqueOuro} />
        </div>
      ) : erro ? (
        <p className="text-xs text-amber-700">{erro}</p>
      ) : (
        <p className="text-xs text-gray-400 flex items-center gap-1.5">
          <Loader2 className="w-3 h-3 animate-spin" /> Consultando a OLX...
        </p>
      )}
    </div>
  )
}

// Pedido da Adriana 28/08/2026: antes só existia contador de modalidade pra
// Webmotors (vagas contratadas). Este painel junta as 4 plataformas com
// modalidade (Webmotors, Mercado Livre, NaPista, OLX) num só lugar.
export function ContadoresModalidadePanel() {
  const [dados, setDados] = useState<ContadorModalidade[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getContadoresModalidadeTodasPlataformas()
      .then(setDados)
      .finally(() => setLoading(false))
  }, [])

  if (loading)
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
      </div>
    )

  const porPlataforma = dados.reduce<Record<string, ContadorModalidade[]>>((acc, d) => {
    ;(acc[d.plataforma] ||= []).push(d)
    return acc
  }, {})

  return (
    <div className="bg-white rounded-lg border p-3">
      <h3 className="text-sm font-medium text-gray-700 mb-2">Veículos por modalidade</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.entries(porPlataforma).map(([plataforma, itens]) => (
          <div key={plataforma} className="border rounded-md p-2">
            <Badge variant="secondary" className="text-[9px] mb-1.5">
              {plataforma}
            </Badge>
            <div className="space-y-1">
              {itens.map((item) => (
                <div
                  key={item.modalidade}
                  className="flex items-center justify-between text-xs text-gray-600"
                >
                  <span className="truncate pr-2">{item.modalidade}</span>
                  <span className="font-semibold text-gray-800 shrink-0">{item.quantidade}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        <CartaoOlx />
      </div>
    </div>
  )
}
