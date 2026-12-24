import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { SEO } from '@/components/SEO'
import { abrirPreferenciasCookies } from '@/lib/consentimento'

// Texto curto de propósito (pedido da Dryka em 24/12/2026): diz para que os dados são usados, sem
// listar cada item ou fornecedor. Detalhes, fontes e pontos para os advogados: Claude Doc "Plano da
// nova Política de Privacidade". Uso novo de dado de cliente muda esta página no mesmo PR.
// O endereço e a âncora #exclusao são usados no cadastro do aplicativo da Meta; a #google-ads, em
// /integracao-google-ads; a #cookies, no aviso de cookies.
const EMAIL = 'privacidade@carroeciamotors.com.br'

function Secao({ id, titulo, children }: { id?: string; titulo: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-lg md:text-xl font-bold">{titulo}</h2>
      {children}
    </section>
  )
}

const Email = () => (
  <a href={`mailto:${EMAIL}`} className="text-primary underline [overflow-wrap:anywhere]">
    {EMAIL}
  </a>
)

export default function PoliticaPrivacidade() {
  const { hash } = useLocation()

  // A página carrega depois da rota, então o navegador não acha a âncora sozinho.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  return (
    <div className="container max-w-3xl py-12 px-4 mx-auto animate-in fade-in duration-500">
      <SEO
        title="Política de Privacidade | Carro e Cia Veículos"
        description="Para que a Carro e Cia Veículos usa seus dados, com quem compartilha e como pedir a exclusão."
      />

      <Link to="/" className="inline-flex items-center text-primary hover:underline mb-8">
        <ArrowLeft className="w-4 h-4 mr-2" />
        Voltar para a página inicial
      </Link>

      <div
        id="politica"
        className="bg-card border border-border rounded-xl p-6 md:p-12 shadow-sm text-foreground leading-relaxed space-y-8"
      >
        <header>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Política de Privacidade</h1>
          <p className="text-sm text-muted-foreground mt-1">Atualizada em dezembro de 2026</p>
        </header>

        <Secao titulo="Quem cuida dos seus dados">
          <p>
            A responsável é a TRANSLUGA ADMINISTRACAO DE VEICULOS LTDA (Carro e Cia Veículos), CNPJ
            10.196.974/0001-46, Av. Guilherme Ferreira, nº 1119, São Benedito, Uberaba, MG, CEP
            38022-200. A encarregada de proteção de dados é Adriana Araújo: <Email />.
          </p>
        </Secao>

        <Secao titulo="Para que usamos seus dados">
          <p>
            Usamos os dados que você nos passa, ou que chegam pelos nossos anúncios em sites
            parceiros, para:
          </p>
          <ul className="list-disc pl-6 space-y-2">
            <li>responder você, mostrar veículos, marcar visitas e enviar propostas;</li>
            <li>
              fazer contratos, documentos e consultas de CPF e de placa, quando houver negociação;
            </li>
            <li>avaliar candidaturas às nossas vagas;</li>
            <li>enviar comunicados por e-mail, que você pode cancelar quando quiser;</li>
            <li>medir nossos anúncios, evitar fraudes e cumprir a lei.</li>
          </ul>
          <p>
            Fazemos isso para atender ao seu pedido, cumprir contratos e obrigações legais, por
            interesse legítimo ou com o seu consentimento, como prevê a Lei Geral de Proteção de
            Dados (LGPD).
          </p>
          <p>
            Parte do atendimento é feita por uma assistente virtual com inteligência artificial.
            Você pode pedir para falar com uma pessoa a qualquer momento.
          </p>
        </Secao>

        <Secao id="compra-e-venda" titulo="Quando aproximamos comprador e vendedor">
          <p>
            Com a sua autorização, que vale 90 dias, comparamos o carro que você procura ou quer
            vender com os pedidos de outros clientes. Seu nome e telefone só são passados à outra
            pessoa se você concordar com aquele contato.
          </p>
        </Secao>

        <Secao id="compartilhamento" titulo="Com quem compartilhamos">
          <p>
            Não vendemos seus dados. Compartilhamos só o necessário com empresas de tecnologia que
            fazem nosso atendimento e nosso sistema funcionarem, com bancos e parceiros de seguro e
            consórcio quando você pede esses serviços, e com autoridades quando a lei exige.
          </p>
          <p>
            Algumas dessas empresas guardam dados fora do Brasil, como nos Estados Unidos e na União
            Europeia. Para saber quais são, escreva para a encarregada.
          </p>
        </Secao>

        <Secao id="cookies" titulo="Cookies e anúncios">
          <p>
            Os cookies necessários fazem o site funcionar. Os de análise e de anúncio, do Google, da
            Meta e da Microsoft, só são ligados se você aceitar. O mapa da loja é do Google e pode
            usar cookies próprios.{' '}
            <button
              type="button"
              onClick={abrirPreferenciasCookies}
              className="text-primary underline"
            >
              Mudar minha escolha
            </button>
          </p>
          <p>
            Se você chegou por um anúncio, podemos avisar a plataforma de que aquele clique gerou um
            atendimento ou uma venda, sem enviar seu nome, telefone ou CPF.
          </p>
        </Secao>

        <Secao titulo="Por quanto tempo guardamos">
          <p>
            Enquanto durar o atendimento ou o contrato e, depois, pelo tempo que a lei exigir ou que
            for preciso para defender direitos. O acesso é restrito à nossa equipe, com login.
          </p>
        </Secao>

        <Secao id="exclusao" titulo="Seus direitos e exclusão de dados">
          <p>
            Você pode pedir, de graça, para ver, corrigir, levar para outra empresa ou apagar seus
            dados, saber com quem foram compartilhados, cancelar uma autorização, se opor a um uso
            ou pedir que uma pessoa reveja uma decisão automática.
          </p>
          <p>
            Para apagar seu cadastro e suas conversas, inclusive as do WhatsApp guardadas no nosso
            sistema, escreva para <Email /> com seu nome completo e o celular com DDD. Avisamos
            quando terminar e, se algo precisar ser mantido por lei, explicamos o motivo.
          </p>
          <p>
            Você também pode reclamar à{' '}
            <a
              href="https://www.gov.br/anpd"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              Autoridade Nacional de Proteção de Dados (ANPD)
            </a>
            .
          </p>
        </Secao>

        <Secao id="google-ads" titulo="Aplicativo interno do Google Ads">
          <p>
            Nossa equipe usa um aplicativo próprio para administrar a conta de anúncios da empresa.
            Ele lê e ajusta só os dados dessa conta, não acessa dados pessoais da Conta Google e não
            repassa nada a terceiros além da hospedagem do sistema.{' '}
            <Link to="/integracao-google-ads" className="text-primary underline">
              Veja os detalhes
            </Link>
            .
          </p>
        </Secao>

        <p className="text-sm text-muted-foreground border-t border-border pt-6">
          Se esta política mudar, atualizamos a data no topo. Veja também os{' '}
          <Link to="/termos" className="text-primary underline">
            Termos de Uso
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
