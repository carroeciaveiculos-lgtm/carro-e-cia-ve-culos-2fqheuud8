import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { getDepoimentosPublicados, type Depoimento } from '@/services/depoimentos'
import { cn } from '@/lib/utils'

const QUANTIDADE = 3

/**
 * Três avaliações reais do Google, lidas de site_depoimentos (nada de depoimento escrito no código).
 * `inicio` faz cada página começar por uma avaliação diferente. Sem avaliação, a seção não aparece.
 */
export function DepoimentosGoogle({
  inicio = 0,
  escuro = false,
}: {
  inicio?: number
  escuro?: boolean
}) {
  const [depoimentos, setDepoimentos] = useState<Depoimento[]>([])

  useEffect(() => {
    getDepoimentosPublicados().then(({ data }) => {
      const doGoogle = data.filter((d) => d.tipo?.startsWith('Google'))
      const total = Math.min(QUANTIDADE, doGoogle.length)
      setDepoimentos(
        Array.from({ length: total }, (_, i) => doGoogle[(inicio + i) % doGoogle.length]),
      )
    })
  }, [inicio])

  if (depoimentos.length === 0) return null

  return (
    <section className={cn('py-20 px-4', escuro && 'bg-black text-white')}>
      <div className="container max-w-5xl mx-auto">
        <h2 className="text-3xl font-display font-bold text-center mb-12">
          O que dizem da loja no Google
        </h2>
        <div className="grid md:grid-cols-3 gap-8">
          {depoimentos.map((d) => (
            <div
              key={d.id}
              className={cn(
                'p-6 rounded-2xl flex flex-col',
                escuro ? 'bg-white/10' : 'bg-card border shadow-md',
              )}
            >
              <div
                className="flex gap-1 text-yellow-500 mb-4"
                role="img"
                aria-label={`${d.estrelas ?? 5} de 5 estrelas`}
              >
                {Array.from({ length: d.estrelas ?? 5 }, (_, i) => (
                  <Star key={i} className="fill-current w-5 h-5" />
                ))}
              </div>
              <p className="italic mb-4 flex-1">"{d.texto}"</p>
              <p className={cn('font-bold', escuro && 'text-red-400')}>{d.nome_cliente}</p>
              <p className={cn('text-xs', escuro ? 'text-gray-400' : 'text-muted-foreground')}>
                {d.tipo}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
