import { FRASES } from '@/lib/frases-marca'
import { SEO_PAGINAS, SITE_URL } from '@/lib/seo-paginas'
import { useEffect, useState, useMemo } from 'react'
import { SEO } from '@/components/SEO'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { getWhatsAppLink } from '@/lib/whatsapp'
import { trackConversion, trackCTAClick } from '@/lib/tracking'
import { supabase } from '@/lib/supabase/client'
import { VehicleCard } from '@/components/VehicleCard'
import { CheckCircle2, FilterX, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { handleCommercialCTA } from '@/lib/cta-router'
import { VEICULO_CAMPOS_PUBLICOS } from '@/lib/veiculo-campos-publicos'

export default function CarrosSeminovosUberaba() {
  const [vehicles, setVehicles] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedMarca, setSelectedMarca] = useState('all')
  const [selectedPreco, setSelectedPreco] = useState('all')

  useEffect(() => {
    supabase
      .from('veiculos')
      .select(VEICULO_CAMPOS_PUBLICOS)
      .eq('status', 'disponivel')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setVehicles(data)
        setLoading(false)
      })
  }, [])

  const marcas = useMemo(() => {
    const unique = new Set(vehicles.map((v) => v.marca))
    return Array.from(unique).sort()
  }, [vehicles])

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      const matchSearch =
        v.modelo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        v.marca.toLowerCase().includes(searchTerm.toLowerCase())

      const matchMarca = selectedMarca === 'all' || v.marca === selectedMarca

      let matchPreco = true
      if (selectedPreco !== 'all') {
        const preco = v.preco_venda || 0
        if (selectedPreco === 'ate-50k') matchPreco = preco <= 50000
        if (selectedPreco === '50k-100k') matchPreco = preco > 50000 && preco <= 100000
        if (selectedPreco === 'acima-100k') matchPreco = preco > 100000
      }

      return matchSearch && matchMarca && matchPreco
    })
  }, [vehicles, searchTerm, selectedMarca, selectedPreco])

  const clearFilters = () => {
    setSearchTerm('')
    setSelectedMarca('all')
    setSelectedPreco('all')
  }

  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: 'Carro e Cia Veículos',
      image: 'https://imagens.carroeciamotors.com.br/logos-e-imagens/fotos/fachada%20da%20loja.jpg',
      description: SEO_PAGINAS['/carros-seminovos-uberaba-mg'].description,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Uberaba',
        addressRegion: 'MG',
        addressCountry: 'BR',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Início',
          item: SITE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Carros Seminovos em Uberaba',
          item: `${SITE_URL}/carros-seminovos-uberaba-mg`,
        },
      ],
    },
  ]

  return (
    <main className="flex-1 bg-background">
      <SEO {...SEO_PAGINAS['/carros-seminovos-uberaba-mg']} schema={schema} />

      <section className="relative py-20 bg-muted/40 border-b overflow-hidden">
        <div className="container relative z-10">
          <Breadcrumb className="mb-6">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/">Início</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Carros Seminovos em Uberaba</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <div className="max-w-4xl">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-6 leading-tight">
              Garagem de carros seminovos em Uberaba
            </h1>
            <p className="text-xl text-muted-foreground mb-6 leading-relaxed">
              Você está procurando um carro seminovo de qualidade em Uberaba? A Carro e Cia Veículos
              é a sua solução completa para encontrar o veículo perfeito com segurança,
              transparência e confiança.
            </p>
            <p className="text-lg text-muted-foreground mb-10 leading-relaxed">
              {FRASES.anos.frase}, com estoque de seminovos selecionados e preço no site. Aqui você
              não compra um carro — você compra tranquilidade.
            </p>
            <Button
              size="lg"
              className="text-sm md:text-lg px-6 py-4 md:px-8 md:py-6 h-auto w-full sm:w-auto whitespace-normal break-words leading-snug btn-cta"
              asChild
            >
              <button
                aria-label="Falar com a Carro e Cia pelo WhatsApp"
                onClick={() => {
                  trackConversion('whatsapp')
                  handleCommercialCTA({
                    ctaType: 'Fale com Especialistas',
                    source: window.location.pathname,
                  })
                }}
              >
                Fale com Nossos Especialistas
              </button>
            </Button>{' '}
          </div>
        </div>
      </section>

      {/* Seção de Estoque Dinâmico */}
      <section className="py-16 bg-background" id="estoque">
        <div className="container">
          <div className="flex flex-col md:flex-row justify-between items-end mb-10 gap-6">
            <div>
              <h2 className="text-3xl font-display font-bold mb-4">
                Estoque Diversificado em Uberaba
              </h2>
              <p className="text-muted-foreground">
                De SUVs a hatchbacks econômicos. Utilize os filtros abaixo para encontrar o seu
                próximo carro.
              </p>
            </div>
          </div>

          {/* Filtros */}
          <div className="bg-muted/30 p-6 rounded-xl border mb-10 flex flex-col md:flex-row gap-4 items-end">
            <div className="w-full md:w-1/3">
              <label
                htmlFor="busca-veiculo"
                className="text-sm font-medium mb-2 block text-foreground"
              >
                Buscar Veículo
              </label>
              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="busca-veiculo"
                  placeholder="Ex: Civic, Corolla..."
                  className="pl-9 bg-background"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="w-full md:w-1/4">
              <label
                htmlFor="filtro-marca"
                className="text-sm font-medium mb-2 block text-foreground"
              >
                Marca
              </label>
              <Select value={selectedMarca} onValueChange={setSelectedMarca}>
                <SelectTrigger
                  id="filtro-marca"
                  aria-label="Filtro de Marca"
                  className="bg-background"
                >
                  <SelectValue placeholder="Todas as Marcas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Marcas</SelectItem>
                  {marcas.map((marca) => (
                    <SelectItem key={marca as string} value={marca as string}>
                      {marca as string}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full md:w-1/4">
              <label
                htmlFor="filtro-preco"
                className="text-sm font-medium mb-2 block text-foreground"
              >
                Faixa de Preço
              </label>
              <Select value={selectedPreco} onValueChange={setSelectedPreco}>
                <SelectTrigger
                  id="filtro-preco"
                  aria-label="Filtro de Preço"
                  className="bg-background"
                >
                  <SelectValue placeholder="Qualquer Preço" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Qualquer Preço</SelectItem>
                  <SelectItem value="ate-50k">Até R$ 50.000</SelectItem>
                  <SelectItem value="50k-100k">R$ 50.000 a R$ 100.000</SelectItem>
                  <SelectItem value="acima-100k">Acima de R$ 100.000</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              onClick={clearFilters}
              className="w-full md:w-auto flex items-center gap-2 bg-background"
            >
              <FilterX className="w-4 h-4" />
              Limpar
            </Button>
          </div>

          {/* Grid de Veículos */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="flex flex-col space-y-3 bg-card rounded-lg overflow-hidden border p-0"
                >
                  <Skeleton className="h-[200px] w-full rounded-none" />
                  <div className="p-4 space-y-4 flex flex-col flex-grow">
                    <Skeleton className="h-6 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                    <div className="mt-auto pt-4">
                      <Skeleton className="h-8 w-1/3 mb-4" />
                      <div className="grid grid-cols-2 gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : filteredVehicles.length === 0 ? (
              <div className="col-span-full bg-muted/30 border border-dashed rounded-xl text-center py-16 text-muted-foreground">
                <p className="text-lg">Nenhum veículo encontrado com os filtros atuais.</p>
                <Button variant="link" onClick={clearFilters} className="mt-2">
                  Limpar filtros
                </Button>
              </div>
            ) : (
              filteredVehicles.map((v) => <VehicleCard key={v.id} vehicle={v} />)
            )}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24 container max-w-4xl border-t">
        <div className="prose prose-lg dark:prose-invert max-w-none prose-headings:font-bold prose-h2:text-3xl prose-h3:text-2xl">
          <h2>Por Que Escolher Carros Seminovos?</h2>
          <p>
            Os carros seminovos oferecem a melhor relação custo-benefício do mercado. Você adquire
            um veículo com tecnologia moderna, menor preço que um carro zero km e ainda mantém a
            qualidade e a segurança.
          </p>

          <div className="bg-muted/30 border border-border/50 rounded-2xl p-8 my-10 shadow-sm">
            <h3 className="mt-0 mb-4">Vantagens dos Carros Seminovos:</h3>
            <ul className="space-y-4 m-0 p-0 list-none">
              {[
                'Preço menor que o do modelo zero km',
                'Menor depreciação após a compra',
                'Garantia conforme o veículo: consulte as condições no anúncio',
                'A equipe cuida da transferência',
                'Financiamento flexível em até 60 meses',
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-4 m-0">
                  <CheckCircle2
                    className="w-6 h-6 text-primary flex-shrink-0 mt-1"
                    aria-hidden="true"
                  />
                  <span className="leading-snug">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <h2>Processo Transparente e Seguro</h2>
          <p>
            Diferente de comprar de particulares, na Carro e Cia você tem um contrato por escrito, e
            a nossa equipe cuida da transferência.
          </p>

          <h2>Por Que Somos Referência em Uberaba?</h2>
          <ul>
            <li>{FRASES.anos.frase}.</li>
            <li>{FRASES.clientes.frase}.</li>
            <li>Localização estratégica e equipe familiar especializada em gerar confiança.</li>
          </ul>

          <div className="mt-16 p-10 bg-primary/5 border border-primary/20 rounded-2xl text-center shadow-sm">
            <h2 className="text-3xl font-bold mb-4 mt-0 text-foreground">
              Tem um Carro Para Dar Como Entrada?
            </h2>
            <h3 className="text-xl mb-6 text-foreground font-medium">
              Fazemos a avaliação gratuita sem compromisso!
            </h3>
            <p className="mb-8 text-muted-foreground">
              Se você quer trocar seu carro seminovo por outro do nosso estoque, a avaliação é
              grátis e tem a Tabela FIPE como referência.
            </p>
            <Button
              asChild
              size="lg"
              className="w-full sm:w-auto h-14 text-sm md:text-lg px-6 md:px-8 whitespace-normal break-words leading-snug btn-cta"
            >
              <button
                aria-label="Solicitar avaliação grátis pelo WhatsApp"
                onClick={() => {
                  trackConversion('whatsapp')
                  handleCommercialCTA({
                    ctaType: 'Solicitar Avaliação Grátis',
                    source: window.location.pathname,
                  })
                }}
              >
                Solicitar Avaliação Grátis
              </button>
            </Button>{' '}
          </div>
        </div>
      </section>
    </main>
  )
}
