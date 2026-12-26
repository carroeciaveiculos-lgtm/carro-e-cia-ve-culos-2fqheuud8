import { FRASES } from '@/lib/frases-marca'
import { DepoimentosGoogle } from '@/components/DepoimentosGoogle'
import { ConsignacaoLPForm } from '@/components/ConsignacaoLPForm'
import { CheckCircle2, XCircle } from 'lucide-react'
import { SEO } from '@/components/SEO'
import { Button } from '@/components/ui/button'
import { getWhatsAppLink } from '@/lib/whatsapp'
import { trackConversion } from '@/lib/tracking'

export default function Praticidade() {
  const wppText = 'Olá Luiz! Preciso vender meu carro rápido. Pode me ajudar?'

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Venda Rápida de Veículos | Carro e Cia"
        description="Seu carro está parado há semanas? A Carro e Cia avalia, anuncia e negocia por você em Uberaba."
      />

      <section className="bg-black text-white py-20 px-4 text-center">
        <div className="container max-w-4xl mx-auto">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold mb-6 leading-tight">
            Seu carro está parado há semanas? Cada dia que passa você está perdendo dinheiro.
          </h1>
          <p className="text-xl text-gray-300 mb-10 max-w-2xl mx-auto">
            Depreciação, IPVA, seguro, parcela... O carro parado custa caro. A Carro e Cia avalia,
            anuncia e negocia por você.{' '}
          </p>
          <Button
            asChild
            size="lg"
            className="text-lg px-8 py-6 h-auto bg-red-600 hover:bg-red-700 text-white w-full sm:w-auto rounded-full font-bold shadow-lg shadow-red-600/20"
          >
            <a
              href={getWhatsAppLink(wppText)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackConversion('whatsapp')}
            >
              QUERO VENDER MEU CARRO RÁPIDO
            </a>
          </Button>

          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-6 text-center border-t border-white/10 pt-8">
            <div>
              <div className="text-3xl font-bold text-red-500 mb-1">Sem custo</div>
              <div className="text-sm text-gray-400">avaliação e anúncio</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-red-500 mb-1">Portais</div>
              <div className="text-sm text-gray-400">Webmotors, OLX, NaPista e Mercado Livre</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-red-500 mb-1">{FRASES.anos.numero}</div>
              <div className="text-sm text-gray-400">{FRASES.anos.legenda}</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-red-500 mb-1">{FRASES.clientes.numero}</div>
              <div className="text-sm text-gray-400">{FRASES.clientes.legenda}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 px-4">
        <div className="container max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-4">
            O carro parado está te custando mais do que você imagina
          </h2>
          <div className="grid md:grid-cols-2 gap-4 mt-10">
            {[
              'Cada mês = mais depreciação',
              'IPVA e seguro continuam chegando',
              'Parcela do financiamento não para',
              'Anúncio no OLX sem resultado',
              'Curiosos que só perdem seu tempo',
              'Preço caindo a cada semana',
            ].map((dor, i) => (
              <div key={i} className="flex items-start gap-3 bg-muted/30 p-4 rounded-xl border">
                <XCircle className="w-6 h-6 text-red-500 shrink-0" />
                <span className="font-medium">{dor}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-muted/30 px-4 border-y">
        <div className="container max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">{FRASES.consignacao.curta}</h2>
          <div className="grid md:grid-cols-5 gap-6 text-center">
            {[
              'ANÚNCIO PROFISSIONAL',
              'BASE DE COMPRADORES ATIVA',
              'SHOWROOM ESTRATÉGICO',
              'NEGOCIAÇÃO PROFISSIONAL',
              'PREÇO JUSTO NA FIPE',
            ].map((passo, i) => (
              <div
                key={i}
                className="bg-card border rounded-2xl p-6 shadow-sm flex flex-col items-center"
              >
                <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center font-bold text-xl mb-4">
                  {i + 1}
                </div>
                <h3 className="font-bold text-sm">{passo}</h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      <DepoimentosGoogle inicio={1} escuro />

      <section className="py-20 px-4 bg-muted/20">
        <div className="container max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold mb-4">
            Cada dia que você espera é dinheiro que escapa.
          </h2>
          <div className="mt-10">
            <Button
              asChild
              size="lg"
              className="text-lg px-8 py-6 h-auto bg-red-600 hover:bg-red-700 text-white w-full sm:w-auto rounded-full font-bold shadow-lg"
            >
              <a
                href={getWhatsAppLink(wppText)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackConversion('whatsapp')}
              >
                QUERO VENDER RÁPIDO AGORA
              </a>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
