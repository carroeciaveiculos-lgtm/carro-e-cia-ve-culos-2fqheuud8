import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase/client'
import { Search, CarFront } from 'lucide-react'

// Capa da home (08/12/2026, pedido da Adriana): a imagem da campanha de consignação ocupa a capa
// inteira, em 16:9 e sem corte (ela já traz o título e as duas pessoas), com os botões logo abaixo.
// Os arquivos ficam em public/ e o `_headers` os mantém em cache por 1 ano (immutable): para
// trocar a capa no futuro, use um NOME DE ARQUIVO NOVO, senão o visitante continua vendo a antiga.
const CAPA_GRANDE = '/capa-consignacao-1536.webp'
const CAPA_CELULAR = '/capa-consignacao-768.webp'

export function HomeHero() {
  const [vehicleCount, setVehicleCount] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    const fetchCount = async () => {
      try {
        setIsLoading(true)
        const { count, error } = await supabase
          .from('veiculos')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'disponivel')

        if (error) throw error

        if (isMounted) {
          setVehicleCount(count ?? 0)
        }
      } catch (err) {
        console.error('Erro ao buscar contagem de veículos:', err)
        if (isMounted) setVehicleCount(0)
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    fetchCount()

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <section className="bg-slate-950 border-b">
      <div className="mx-auto w-full max-w-[1920px]">
        <picture>
          <source media="(max-width: 767px)" srcSet={CAPA_CELULAR} />
          <img
            src={CAPA_GRANDE}
            width={1536}
            height={864}
            alt="Carro e Cia Motors: a consignação mais rápida e segura do mercado, com mais de 25 anos de experiência. Os dois sócios em frente à fachada da loja em Uberaba."
            className="block w-full h-auto"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        </picture>
      </div>

      <div className="bg-background">
        <div className="container py-6 md:py-8">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button size="lg" asChild className="w-full sm:w-auto h-12 px-8">
              <Link to="/estoque">
                <Search className="mr-2 h-5 w-5" />
                Ver Estoque ({isLoading ? '...' : vehicleCount})
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              asChild
              className="w-full sm:w-auto h-12 px-8 border-primary text-primary hover:bg-primary/5"
            >
              <Link to="/consignacao">
                <CarFront className="mr-2 h-5 w-5" />
                Vender Meu Veículo
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
