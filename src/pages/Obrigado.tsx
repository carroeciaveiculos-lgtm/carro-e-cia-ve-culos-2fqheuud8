import { useLocation } from 'react-router-dom'
import { MessageCircle, MapPin, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SEO } from '@/components/SEO'

export default function Obrigado() {
  const location = useLocation()
  const nome = location.state?.nome || ''
  const tipo = location.state?.tipo || 'venda'
  const isCandidatura = tipo === 'candidatura'

  // 15/12/2026 (Dryka): quem atende os formulários de venda/consignação é a Adriana, pelo
  // WhatsApp oficial (4177). O celular da loja fica só como ligação.
  const wppText = encodeURIComponent(
    'Olá, Adriana! Acabei de preencher o formulário do site para vender meu carro.',
  )

  return (
    <div className="min-h-screen bg-muted/30 flex items-center justify-center py-10 md:py-20 px-4">
      <SEO
        title={
          isCandidatura
            ? 'Candidatura Recebida | Carro e Cia Veículos'
            : 'Obrigado pelo Contato | Carro e Cia Veículos'
        }
        description={
          isCandidatura
            ? 'Recebemos sua candidatura. Nossa equipe de RH vai analisar seu perfil.'
            : 'Recebemos suas informações. Nossa equipe especializada entrará em contato em breve para apresentar a melhor proposta para o seu veículo.'
        }
        noindex={true}
      />
      <div className="max-w-2xl w-full bg-card rounded-2xl shadow-xl p-8 md:p-12 text-center border border-border">
        <h1 className="text-4xl md:text-5xl font-display font-extrabold mb-4 text-foreground">
          {isCandidatura
            ? `Candidatura recebida${nome ? `, ${nome.split(' ')[0]}` : ''}!`
            : `Recebemos seu contato${nome ? `, ${nome.split(' ')[0]}` : ''}!`}
        </h1>

        <p className="text-xl text-muted-foreground mb-10 leading-relaxed">
          {isCandidatura
            ? 'Agradecemos o interesse em fazer parte do time Carro e Cia. Nossa equipe de RH vai analisar seu currículo e entrar em contato caso seu perfil seja compatível com uma vaga disponível.'
            : 'A Adriana, da Carro e Cia, já recebeu seus dados e vai falar com você pelo WhatsApp para avaliar seu carro. Atendimento: seg a sex, 8h às 18h; sáb, 8h às 12h.'}
        </p>

        {!isCandidatura && (
          <>
            <Button
              asChild
              className="w-full h-auto min-h-[64px] text-sm md:text-xl font-bold bg-[#25D366] hover:bg-[#20bd5a] text-white shadow-lg animate-pulse whitespace-normal break-words leading-snug py-4 px-4 mb-8"
            >
              <a
                href={`https://wa.me/5534997384177?text=${wppText}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Falar com a Adriana pelo WhatsApp agora"
                className="flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-6 h-6 shrink-0" />
                FALAR COM A ADRIANA AGORA
              </a>
            </Button>
          </>
        )}

        <div className="flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
          <a href="tel:+5534992893615" className="flex items-center gap-2 hover:underline">
            <Phone className="w-4 h-4" />
            <span>Ligar para a loja: (34) 99289-3615</span>
          </a>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            <span className="text-center">
              Av. Guilherme Ferreira, 1119
              <br />
              Uberaba - MG
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
