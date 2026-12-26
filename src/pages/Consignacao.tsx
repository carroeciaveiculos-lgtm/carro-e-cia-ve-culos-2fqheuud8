import { FRASES } from '@/lib/frases-marca'
import { SEO_PAGINAS } from '@/lib/seo-paginas'
import { SEO } from '@/components/SEO'
import { Button } from '@/components/ui/button'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Card, CardContent } from '@/components/ui/card'
import { Link } from 'react-router-dom'
import { CheckCircle2, ShieldCheck, Clock, Megaphone, Calculator, XCircle } from 'lucide-react'
import { getWhatsAppLink } from '@/lib/whatsapp'
import { trackCTAClick } from '@/lib/tracking'
import { DepoimentosGoogle } from '@/components/DepoimentosGoogle'
import { ConsignacaoLPForm } from '@/components/ConsignacaoLPForm'

export default function Consignacao() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Consignação de Veículos em Uberaba',
    description: SEO_PAGINAS['/consignacao'].description,
  }

  return (
    <main className="flex-1 bg-background pt-24 pb-16">
      <SEO {...SEO_PAGINAS['/consignacao']} schema={schema} />

      {/* Hero Section */}
      <section className="container max-w-6xl mx-auto px-4 mb-20">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-display font-extrabold leading-tight">
              Consignação de veículos: você deixa o carro,{' '}
              <span className="text-primary">a gente cuida da venda</span>
            </h1>
            <p className="text-xl text-muted-foreground leading-relaxed">
              {FRASES.consignacao.frase}. Avaliação, fotos, anúncio nos portais e contrato por
              escrito.
            </p>
            <ul className="space-y-2">
              {[FRASES.anos.frase, FRASES.clientes.frase].map((frase) => (
                <li key={frase} className="flex items-center gap-3 text-lg font-semibold">
                  <CheckCircle2 className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
                  {frase}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative z-10 w-full max-w-md mx-auto">
            <div className="bg-card border rounded-xl shadow-2xl p-8 text-left">
              <ConsignacaoLPForm
                title="Avalie seu carro sem custo"
                subtitle="Deixe os detalhes com a gente. Preencha abaixo para uma avaliação sem compromisso."
              />
            </div>
          </div>
        </div>
      </section>

      {/* O que é */}
      <section className="bg-muted/30 py-20">
        <div className="container max-w-4xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-bold mb-6 text-center">
            O que é consignação de veículos?
          </h2>
          <p className="text-xl text-muted-foreground leading-relaxed text-center">
            Você deixa o carro na loja e a gente cuida da venda: anuncia, atende os interessados e
            negocia. O carro continua sendo seu até a venda, e você recebe o valor combinado no
            contrato.
          </p>
          <h3 className="text-xl font-bold mt-12 mb-6 text-center">
            Ajuda quem já passou por isso:
          </h3>
          <ul className="grid sm:grid-cols-2 gap-4">
            {[
              'Anunciou o carro há semanas e nada',
              'Respondeu dezenas de mensagens e não vendeu',
              'Teve medo de dar test drive para um estranho',
              'Não sabe se o preço que pediu é justo',
            ].map((dor) => (
              <li key={dor} className="flex items-start gap-3 bg-card p-4 rounded-xl border">
                <XCircle className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
                <span className="font-medium">{dor}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Passo a passo: reúne o que estava em /como-funciona-a-consignacao e /consignar-meu-carro */}
      <section id="processo" className="py-20 scroll-mt-20">
        <div className="container max-w-6xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-bold text-center mb-4">
            Como funciona a consignação, em 6 etapas
          </h2>
          <p className="text-lg text-muted-foreground text-center mb-12">
            Do primeiro contato até o pagamento, com contrato por escrito.
          </p>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                titulo: 'Primeiro contato',
                texto:
                  'Chame no WhatsApp ou preencha o formulário e conte qual é o seu carro. Sem compromisso.',
              },
              {
                titulo: 'Avaliação sem custo',
                texto:
                  'Você traz o carro até a loja. A gente olha o estado, a quilometragem, a Tabela FIPE e o mercado de Uberaba.',
              },
              {
                titulo: 'Contrato por escrito',
                texto:
                  'Ficam registrados o valor mínimo que você aceita, o prazo, a comissão, a forma de pagamento e as responsabilidades de cada parte.',
              },
              {
                titulo: 'Fotos e anúncio',
                texto:
                  'Cuidamos das fotos, da descrição e do anúncio na Webmotors, na OLX, no NaPista, no Mercado Livre, no nosso site e na loja.',
              },
              {
                titulo: 'Negociação',
                texto:
                  'A equipe atende os interessados e mostra o carro. Você aprova a proposta antes de fechar.',
              },
              {
                titulo: 'Você recebe',
                texto:
                  'Vendido o carro, você recebe o valor combinado, e a gente cuida da papelada da transferência.',
              },
            ].map((etapa, i) => (
              <li key={etapa.titulo} className="bg-card border rounded-xl p-6 shadow-sm">
                <span className="w-11 h-11 rounded-full bg-primary text-white flex items-center justify-center font-bold text-lg mb-4">
                  {i + 1}
                </span>
                <h3 className="font-bold text-xl mb-2">{etapa.titulo}</h3>
                <p className="text-muted-foreground">{etapa.texto}</p>
              </li>
            ))}
          </ol>
          <p className="text-center text-muted-foreground mt-10">
            Ainda está decidindo?{' '}
            <Link
              to="/vender-meu-carro"
              className="font-semibold text-primary underline underline-offset-4"
            >
              Veja como definimos o preço para vender seu carro
            </Link>
          </p>
        </div>
      </section>

      {/* Vantagens */}
      <section className="bg-[#1A1A1A] text-white py-20">
        <div className="container max-w-6xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-bold text-center mb-16">
            Vantagens da Consignação
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="flex gap-4">
              <Clock className="w-8 h-8 text-primary shrink-0" />
              <div>
                <h3 className="text-xl font-bold mb-2">Você não perde tempo</h3>
                <p className="text-gray-400">
                  A gente atende os interessados, mostra o carro e filtra as propostas.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <ShieldCheck className="w-8 h-8 text-primary shrink-0" />
              <div>
                <h3 className="text-xl font-bold mb-2">Segurança Jurídica</h3>
                <p className="text-gray-400">
                  Contrato por escrito com as responsabilidades da loja e do proprietário.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <CheckCircle2 className="w-8 h-8 text-primary shrink-0" />
              <div>
                <h3 className="text-xl font-bold mb-2">Zero Burocracia</h3>
                <p className="text-gray-400">A gente cuida. Você só recebe o dinheiro.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <Megaphone className="w-8 h-8 text-primary shrink-0" />
              <div>
                <h3 className="text-xl font-bold mb-2">Múltiplas Plataformas</h3>
                <p className="text-gray-400">
                  Webmotors, OLX, NaPista, Mercado Livre, nosso site e loja física.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <Calculator className="w-8 h-8 text-primary shrink-0" />
              <div>
                <h3 className="text-xl font-bold mb-2">Avaliação Profissional</h3>
                <p className="text-gray-400">Tabela FIPE. Preço justo. Sem surpresas.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Diferenciais Carro e Cia */}
      <section className="py-20">
        <div className="container max-w-6xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-bold text-center mb-16">
            Diferenciais Carro e Cia
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            <Card className="overflow-hidden">
              <img
                src="https://imagens.carroeciamotors.com.br/logos-e-imagens/fotos/fachada%20da%20loja.jpg"
                alt="Fachada"
                className="w-full h-48 object-cover"
                loading="lazy"
              />
              <CardContent className="p-6">
                <h3 className="text-xl font-bold mb-2">{FRASES.anos.frase}</h3>
                <p className="text-muted-foreground">{FRASES.clientes.frase}.</p>
              </CardContent>
            </Card>
            <Card className="overflow-hidden">
              <img
                src="https://imagens.carroeciamotors.com.br/logos-e-imagens/fotos/Luiz-Fernando-foto-profissional.webp"
                alt="Luiz Fernando"
                className="w-full h-48 object-cover object-top"
                loading="lazy"
              />
              <CardContent className="p-6">
                <h3 className="text-xl font-bold mb-2">Luiz Fernando Pessoalmente</h3>
                <p className="text-muted-foreground">
                  CEO dedicado. Apaixonado por carros. Humanidade em cada transação.
                </p>
              </CardContent>
            </Card>
            <Card className="overflow-hidden bg-muted/20 flex flex-col items-center justify-center p-6 text-center">
              <img
                src="https://imagens.carroeciamotors.com.br/logos-e-imagens/parceiros/Logo-km-zero-fundo-transparente.webp"
                alt="Km Zero"
                className="w-32 h-32 object-contain mb-4"
                loading="lazy"
              />
              <h3 className="text-xl font-bold mb-2">Parceiros Estratégicos</h3>
              <p className="text-muted-foreground">
                Financiamento Km Zero. Bancos de confiança. Seguro auto disponível.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Comparativo */}
      <section className="bg-muted/30 py-20 border-y border-border/50">
        <div className="container max-w-4xl mx-auto px-4">
          <h2 className="text-3xl font-display font-bold text-center mb-10">
            Consignação vs Venda Particular
          </h2>
          <div className="bg-card rounded-xl border shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted text-muted-foreground uppercase text-sm">
                  <th className="p-4 border-b font-semibold">Critério</th>
                  <th className="p-4 border-b font-semibold text-destructive">Venda Particular</th>
                  <th className="p-4 border-b font-semibold text-primary">
                    Consignação Carro e Cia
                  </th>
                </tr>
              </thead>
              <tbody className="text-sm md:text-base">
                <tr className="border-b">
                  <td className="p-4 font-medium">Tempo</td>
                  <td className="p-4 text-muted-foreground">VOCÊ atende cada interessado</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">
                    A GENTE atende por você
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="p-4 font-medium">Preço</td>
                  <td className="p-4 text-muted-foreground">VOCÊ pesquisa sozinho</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">
                    Avaliação com a Tabela FIPE
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="p-4 font-medium">Burocracia</td>
                  <td className="p-4 text-muted-foreground">VOCÊ cuida</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">A GENTE cuida</td>
                </tr>
                <tr className="border-b">
                  <td className="p-4 font-medium">Contato Estranhos</td>
                  <td className="p-4 text-muted-foreground">Risco de golpe</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">
                    A GENTE recebe os interessados
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="p-4 font-medium">Documentação</td>
                  <td className="p-4 text-muted-foreground">Responsabilidade sua</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">
                    A GENTE cuida da transferência
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="p-4 font-medium">Fotos/Anúncios</td>
                  <td className="p-4 text-muted-foreground">VOCÊ faz</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">A GENTE faz</td>
                </tr>
                <tr className="border-b">
                  <td className="p-4 font-medium">Negociação</td>
                  <td className="p-4 text-muted-foreground">VOCÊ negocia</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">A GENTE negocia</td>
                </tr>
                <tr>
                  <td className="p-4 font-medium">Garantia</td>
                  <td className="p-4 text-muted-foreground">Nenhuma</td>
                  <td className="p-4 font-bold text-primary bg-primary/5">
                    Procedência verificada
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <DepoimentosGoogle />

      {/* FAQ */}
      <section className="bg-muted/20 py-20 border-t border-border/50">
        <div className="container max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-display font-bold text-center mb-10">
            Perguntas Frequentes
          </h2>
          <Accordion type="single" collapsible className="w-full">
            {[
              {
                q: 'Como funciona a consignação?',
                a: 'Você deixa seu carro com a gente, assinamos um contrato definindo preço mínimo e prazo. Nós preparamos o carro, tiramos fotos profissionais e anunciamos em vários portais. Quando vendemos, você recebe o valor combinado.',
              },
              {
                q: 'Qual é a taxa de consignação?',
                a: 'Avaliação e anúncio sem custo. A comissão só é cobrada quando o carro é vendido e fica combinada no contrato.',
              },
              {
                q: 'Quanto tempo leva vender em consignação?',
                a: 'O prazo depende do modelo, do preço e do estado do carro. Na avaliação, mostramos como está a procura pelo seu.',
              },
              {
                q: 'Meu carro precisa estar em perfeito estado?',
                a: 'Recomendamos que o carro esteja em bom estado, mas nós fazemos uma avaliação transparente e podemos orientar sobre pequenos reparos estéticos ou mecânicos que aumentam o valor de venda.',
              },
              {
                q: 'Como é feita a avaliação?',
                a: 'Avaliamos com base na Tabela FIPE, histórico do veículo (RENAVAM/Chassi), estado de conservação, quilometragem e demanda de mercado. Você recebe uma proposta honesta.',
              },
              {
                q: 'O contrato protege a gente também?',
                a: 'Sim. O contrato é por escrito e traz as responsabilidades da loja e do proprietário, o valor mínimo e o prazo.',
              },
              {
                q: 'Posso retirar meu carro se não vender?',
                a: 'Sim. O contrato possui regras claras para rescisão. Geralmente, basta um aviso prévio simples caso você mude de ideia ou acabe o prazo acordado sem venda.',
              },
              {
                q: 'Como recebo o dinheiro?',
                a: 'Assim que o financiamento do comprador for aprovado e pago, ou o pagamento à vista for compensado, o valor é transferido diretamente para a sua conta bancária de forma segura.',
              },
              {
                q: 'Preciso estar presente na negociação?',
                a: 'Não. Nós cuidamos de toda a demonstração, test drive, documentação e negociação com os interessados. Você só é chamado para assinar a transferência no final.',
              },
              {
                q: 'E se o carro demorar a vender?',
                a: 'Nós reavaliamos as condições de mercado com você. Se o preço estiver alinhado, continuamos a publicidade. Caso contrário, podemos ajustar a estratégia juntos.',
              },
            ].map((faq, i) => (
              <AccordionItem value={`item-${i}`} key={i}>
                <AccordionTrigger className="text-left font-bold">{faq.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed">
                  {faq.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* CTA Final */}
      <section className="py-24 text-center bg-[#1A1A1A] text-white">
        <div className="container max-w-4xl mx-auto px-4">
          <h2 className="text-4xl font-display font-extrabold mb-4">
            Quer saber quanto vale o seu carro?
          </h2>
          <p className="text-xl text-gray-300 mb-10">
            Pronto para consignar? Comece pela avaliação sem custo.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              size="lg"
              className="h-16 px-10 text-lg bg-[#25D366] hover:bg-[#20bd5a] text-white"
              asChild
            >
              <a
                href="#processo"
                onClick={() => trackCTAClick('Iniciar Consignação Agora', '/consignacao')}
              >
                Iniciar Consignação Agora
              </a>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-16 px-10 text-lg bg-white/10 hover:bg-white/20 text-white border-white/30 backdrop-blur-sm"
              asChild
            >
              <a
                href={getWhatsAppLink('Olá Luiz, estou pronto para consignar meu carro.')}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackCTAClick('Falar com Luiz CTA Final', '/consignacao')}
              >
                Falar com Luiz
              </a>
            </Button>
          </div>
        </div>
      </section>
    </main>
  )
}
