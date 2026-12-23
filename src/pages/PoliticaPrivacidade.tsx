import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { SEO } from '@/components/SEO'
import { abrirPreferenciasCookies } from '@/lib/consentimento'

// Plano, fontes e pontos para os advogados: Claude Doc "Plano da nova Política de Privacidade".
// O texto descreve o que o sistema faz. Serviço novo, cookie novo ou uso novo de dado de cliente
// muda esta página no mesmo PR. O endereço da página e a âncora #exclusao são usados no cadastro
// do aplicativo da Meta; a âncora #google-ads, em /integracao-google-ads.
const EMAIL = 'privacidade@carroeciamotors.com.br'

const SECOES = [
  ['responsavel', 'Quem é responsável'],
  ['dados', 'Quais dados recebemos'],
  ['finalidades', 'Para que usamos'],
  ['ia', 'Atendimento com inteligência artificial'],
  ['compra-e-venda', 'Compra e Venda entre clientes'],
  ['compartilhamento', 'Com quem compartilhamos'],
  ['cookies', 'Cookies e anúncios'],
  ['guarda', 'Por quanto tempo guardamos e como protegemos'],
  ['direitos', 'Seus direitos'],
  ['exclusao', 'Como pedir a exclusão dos seus dados'],
  ['vagas', 'Vagas de emprego'],
  ['google-ads', 'Aplicativo interno do Google Ads'],
  ['versoes', 'Mudanças nesta política'],
] as const

type IdSecao = (typeof SECOES)[number][0]

const USOS = [
  [
    'Responder você, mostrar veículos, marcar visitas e preparar propostas',
    'Atender ao seu pedido antes do contrato e cumprir o contrato (art. 7º, V)',
  ],
  [
    'Emitir contratos, documentos e registros da venda',
    'Contrato e obrigação legal (art. 7º, II e V)',
  ],
  [
    'Consultar CPF e placa quando a negociação precisa',
    'Contrato e prevenção a fraude (art. 7º, V e IX)',
  ],
  [
    'Comparar pedidos de compra e de venda e avisar você',
    'Sua autorização, válida por 90 dias (art. 7º, I)',
  ],
  ['Medir visitas e anúncios com cookies', 'Seu aceite no aviso de cookies (art. 7º, I)'],
  [
    'Saber qual anúncio gerou um atendimento ou uma venda',
    'Interesse legítimo em medir nossos anúncios (art. 7º, IX)',
  ],
  ['Proteger o sistema e defender direitos', 'Interesse legítimo e defesa (art. 7º, VI e IX)'],
]

const SERVICOS = [
  [
    'Supabase',
    'Banco de dados, documentos e currículos',
    'O suporte e os registros técnicos podem passar por Singapura, Estados Unidos e União Europeia',
  ],
  ['Cloudflare', 'Site, imagens e cópias de segurança', 'América do Norte, sem local garantido'],
  ['Meta', 'WhatsApp e anúncios', 'Centros de dados da Meta, sem país informado'],
  ['Google Gemini', 'Assistente virtual', 'Países onde o Google tem instalações'],
  [
    'Google Analytics, Google Ads e Google Maps',
    'Medir visitas e anúncios e mostrar o mapa da loja',
    'Servidores do Google em vários países',
  ],
  ['Groq', 'Assistente virtual reserva', 'Estados Unidos'],
  ['ElevenLabs', 'Transformar texto em voz', 'Estados Unidos'],
  ['Resend', 'Envio de e-mails', 'Estados Unidos'],
  ['Brevo', 'Cadastro de e-mails', 'União Europeia'],
  ['Autentique', 'Assinatura de contratos', 'Brasil ou exterior, sem país informado'],
  ['ApiBrasil', 'Consulta de CPF e de placa', 'Empresa brasileira, local dos dados não informado'],
  ['Microsoft Clarity', 'Entender a navegação no site', 'Nuvem da Microsoft, sem país informado'],
]

function Secao({ id, children }: { id: IdSecao; children: ReactNode }) {
  const indice = SECOES.findIndex(([s]) => s === id)
  return (
    <section id={id} className="scroll-mt-24 space-y-4 border-t border-border pt-8">
      <h2 className="text-xl md:text-2xl font-bold text-foreground">
        {indice + 1}. {SECOES[indice][1]}
      </h2>
      {children}
    </section>
  )
}

const Lista = ({ children }: { children: ReactNode }) => (
  <ul className="list-disc pl-6 space-y-2">{children}</ul>
)

/** Tabela no computador; no celular, cada linha vira um bloco com os títulos repetidos. */
function Tabela({ titulos, linhas }: { titulos: string[]; linhas: string[][] }) {
  return (
    <table className="w-full text-sm text-left border-collapse">
      <thead className="hidden md:table-header-group">
        <tr className="border-b border-border">
          {titulos.map((t) => (
            <th key={t} scope="col" className="py-2 pr-4 font-semibold">
              {t}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {linhas.map((linha) => (
          <tr key={linha[0]} className="block md:table-row border-b border-border py-3 md:py-0">
            {linha.map((texto, i) => (
              <td
                key={titulos[i]}
                className={`block md:table-cell md:py-3 md:pr-4 align-top ${i === 0 ? 'font-medium' : ''}`}
              >
                {i > 0 && <span className="md:hidden text-muted-foreground">{titulos[i]}: </span>}
                {texto}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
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
    <div className="container max-w-4xl py-12 px-4 mx-auto animate-in fade-in duration-500">
      <SEO
        title="Política de Privacidade | Carro e Cia Veículos"
        description="Quais dados a Carro e Cia Veículos recebe, para que usa, com quem compartilha e como pedir a exclusão."
      />

      <Link to="/" className="inline-flex items-center text-primary hover:underline mb-8">
        <ArrowLeft className="w-4 h-4 mr-2" />
        Voltar para a página inicial
      </Link>

      <div className="bg-card border border-border rounded-xl p-6 md:p-12 shadow-sm text-foreground leading-relaxed space-y-8">
        <header className="flex items-center gap-4">
          <div className="bg-primary/10 p-4 rounded-full flex-shrink-0">
            <ShieldCheck className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
              Política de Privacidade
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Versão de dezembro de 2026</p>
          </div>
        </header>

        <div className="rounded-lg bg-muted/50 p-5 space-y-3">
          <h2 className="font-semibold">Resumo</h2>
          <Lista>
            <li>Usamos seus dados para atender você e fechar negócios de veículos.</li>
            <li>Não vendemos seus dados.</li>
            <li>
              Só passamos seu nome e telefone a outro cliente se você autorizar aquele contato.
            </li>
            <li>Cookies de análise e de anúncio só funcionam se você aceitar.</li>
            <li>
              Você pode pedir acesso, correção ou exclusão, de graça, em <Email />.
            </li>
          </Lista>
        </div>

        <nav aria-label="Índice da política">
          <ol className="list-decimal pl-6 grid gap-x-8 gap-y-2 md:grid-cols-2 text-sm">
            {SECOES.map(([id, titulo]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-primary hover:underline">
                  {titulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Secao id="responsavel">
          <p>
            A responsável pelos seus dados é a TRANSLUGA ADMINISTRACAO DE VEICULOS LTDA, CNPJ
            10.196.974/0001-46, com sede na Av. Guilherme Ferreira, nº 1119, São Benedito, Uberaba,
            MG, CEP 38022-200, que atua como Carro e Cia Veículos.
          </p>
          <p>
            Nossa encarregada de proteção de dados é Adriana Araújo. Fale com ela em <Email />.
          </p>
        </Secao>

        <Secao id="dados">
          <p>O que recebemos depende do que você faz conosco:</p>
          <Lista>
            <li>
              <strong>Contato:</strong> nome, telefone, e-mail, cidade e o veículo que interessa a
              você.
            </li>
            <li>
              <strong>Conversas:</strong> mensagens, áudios, fotos e arquivos trocados com a nossa
              equipe e com a assistente virtual.
            </li>
            <li>
              <strong>Negociação:</strong> faixa de valor, forma de pagamento e dados do veículo que
              você quer vender, trocar ou deixar em consignação.
            </li>
            <li>
              <strong>Contrato:</strong> CPF, RG, endereço e documentos seus e do veículo. A
              consulta de CPF também pode trazer data de nascimento, sexo, nome da mãe e endereço.
            </li>
            <li>
              <strong>Navegação:</strong> endereço IP, tipo de aparelho e páginas visitadas.
            </li>
            <li>
              <strong>Candidatura a vaga:</strong> os dados do formulário e o currículo.
            </li>
          </Lista>
          <p>
            A maior parte vem de você. Também recebemos contatos feitos nos nossos anúncios na OLX,
            na Webmotors, no Mercado Livre, na NaPista, na Meta e no Google, e dados de consultas de
            CPF e de placa.
          </p>
        </Secao>

        <Secao id="finalidades">
          <p>
            Cada uso precisa de um motivo previsto na Lei Geral de Proteção de Dados (LGPD, Lei
            13.709/2018):
          </p>
          <Tabela titulos={['Para que usamos', 'Motivo na lei']} linhas={USOS} />
          <p>
            Se você informar seu e-mail, ele recebe a confirmação do contato e entra no nosso
            cadastro de e-mails. Para sair, escreva para <Email />.
          </p>
        </Secao>

        <Secao id="ia">
          <p>
            Parte do atendimento é feita por uma assistente virtual, a Clara. Ela usa inteligência
            artificial para ler suas mensagens, áudios e arquivos, responder e organizar o seu
            pedido.
          </p>
          <p>
            Você pode pedir para falar com uma pessoa a qualquer momento. Também pode pedir que uma
            pessoa reveja uma decisão tomada só por sistema automático.
          </p>
        </Secao>

        <Secao id="compra-e-venda">
          <p>
            Se você quer comprar ou vender um carro, podemos comparar o modelo, o ano e o valor com
            os pedidos de outros clientes. Isso só acontece com a sua autorização.
          </p>
          <Lista>
            <li>Nessa comparação, só a nossa equipe vê quem você é.</li>
            <li>
              Podemos oferecer seu carro a interessados, sem passar seu nome nem seu telefone.
            </li>
            <li>
              Quando houver combinação, falamos com você primeiro. Só passamos seu nome e telefone à
              outra pessoa se você autorizar aquele contato específico.
            </li>
            <li>
              A autorização vale por 90 dias. Depois disso, seu pedido sai da comparação, a menos
              que você renove.
            </li>
            <li>
              Você pode recusar ou cancelar quando quiser, sem prejuízo no atendimento. O
              cancelamento não desfaz um contato que já foi passado.
            </li>
          </Lista>
        </Secao>

        <Secao id="compartilhamento">
          <p>Não vendemos seus dados. Compartilhamos só o necessário com:</p>
          <Lista>
            <li>os serviços que fazem nosso sistema funcionar, listados abaixo;</li>
            <li>bancos e financeiras, quando você pede simulação ou financiamento;</li>
            <li>parceiros de seguro e de consórcio, quando você pede esses serviços;</li>
            <li>outro cliente, quando você autoriza aquele contato;</li>
            <li>órgãos públicos e autoridades, quando a lei exige.</li>
          </Lista>
          <Tabela
            titulos={['Serviço', 'Para que usamos', 'Onde os dados ficam']}
            linhas={SERVICOS}
          />
          <p>
            Alguns desses serviços tratam dados fora do Brasil. O local é o que cada empresa informa
            nas próprias páginas. Para saber qual proteção vale em cada caso, escreva para <Email />
            .
          </p>
        </Secao>

        <Secao id="cookies">
          <p>
            Cookies são pequenos arquivos que o site guarda no seu aparelho. Usamos dois grupos:
          </p>
          <Lista>
            <li>
              <strong>Necessários:</strong> mantêm o site e o acesso da equipe funcionando e guardam
              a sua escolha sobre cookies.
            </li>
            <li>
              <strong>Análise e anúncios:</strong> Google Analytics, Google Ads, Meta e Microsoft
              Clarity. Medem visitas, cliques e resultados de anúncios. Só carregam se você aceitar.
            </li>
          </Lista>
          <button
            type="button"
            onClick={abrirPreferenciasCookies}
            className="rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-muted transition-colors"
          >
            Mudar minha escolha de cookies
          </button>
          <p>
            Algumas páginas mostram um mapa do Google, que pode usar cookies próprios do Google.
          </p>
          <p>
            Se você chegou por um anúncio e falou conosco, registramos qual anúncio foi. Podemos
            avisar a plataforma de que aquele clique gerou um atendimento ou uma venda. Nesse aviso
            vai o código do clique, sem seu nome, telefone ou CPF.
          </p>
        </Secao>

        <Secao id="guarda">
          <p>
            Guardamos seus dados enquanto durar o atendimento ou o contrato. Depois, só pelo tempo
            necessário para cumprir a lei ou defender direitos. Você pode pedir a exclusão antes
            disso.
          </p>
          <p>
            O acesso ao nosso sistema exige login e é restrito à equipe. Currículos ficam em área
            privada e as cópias de segurança são criptografadas. Nenhum sistema é totalmente livre
            de risco. Se houver um incidente que possa causar dano relevante a você, avisaremos você
            e a Autoridade Nacional de Proteção de Dados (ANPD).
          </p>
        </Secao>

        <Secao id="direitos">
          <p>Você pode pedir, de graça:</p>
          <Lista>
            <li>a confirmação de que tratamos seus dados e o acesso a eles;</li>
            <li>a correção de dados errados ou desatualizados;</li>
            <li>o bloqueio ou a eliminação do que for desnecessário ou irregular;</li>
            <li>a portabilidade para outra empresa, conforme as regras da ANPD;</li>
            <li>a exclusão dos dados tratados com o seu consentimento;</li>
            <li>a lista de com quem compartilhamos seus dados;</li>
            <li>o que acontece se você não der o consentimento;</li>
            <li>o cancelamento do consentimento.</li>
          </Lista>
          <p>
            Você também pode se opor a um uso irregular e reclamar à{' '}
            <a
              href="https://www.gov.br/anpd"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              ANPD
            </a>
            . A declaração completa de acesso é entregue em até 15 dias, prazo do art. 19 da LGPD.
          </p>
        </Secao>

        <Secao id="exclusao">
          <p>
            Para apagar seu cadastro e suas conversas, inclusive as do WhatsApp guardadas no nosso
            sistema:
          </p>
          <ol className="list-decimal pl-6 space-y-2">
            <li>
              Escreva para <Email /> com o assunto “Exclusão de dados pessoais”.
            </li>
            <li>Informe seu nome completo e o número de celular com DDD.</li>
            <li>
              Podemos pedir uma confirmação de que o número é seu, para não apagar os dados de outra
              pessoa.
            </li>
            <li>Respondemos no mesmo e-mail quando a exclusão terminar.</li>
          </ol>
          <p>
            Alguns dados, como os de um contrato assinado, podem precisar ser mantidos por obrigação
            legal. Nesse caso, dizemos quais são e por quê.
          </p>
        </Secao>

        <Secao id="vagas">
          <p>
            Usamos os dados da candidatura só para a seleção. O currículo é visto pela equipe
            responsável, em área com login. Para retirar a candidatura, escreva para <Email />.
          </p>
        </Secao>

        <Secao id="google-ads">
          <p>
            “Carro e Cia — Gestão de Anúncios Google Ads” é uma ferramenta interna, usada só pela
            nossa equipe autorizada para administrar a nossa própria conta de anúncios. Não é
            oferecida a clientes nem a terceiros.
          </p>
          <Lista>
            <li>
              <strong>Dados acessados:</strong> pela API do Google Ads (escopo{' '}
              <code className="break-all">https://www.googleapis.com/auth/adwords</code>),
              campanhas, orçamento, métricas, cobrança e recomendações da nossa conta. O aplicativo
              não acessa e-mail, contatos, arquivos nem agenda da conta Google.
            </li>
            <li>
              <strong>Uso:</strong> mostrar o desempenho em um painel interno e preparar ajustes.
              Nenhum ajuste vai ao Google sem a confirmação de um responsável.
            </li>
            <li>
              <strong>Compartilhamento:</strong> esses dados não são vendidos nem cedidos. São
              processados na Supabase, que hospeda o nosso sistema.
            </li>
            <li>
              <strong>Proteção:</strong> as credenciais ficam guardadas como segredos
              criptografados, e o painel exige login e permissão.
            </li>
            <li>
              <strong>Guarda e exclusão:</strong> guardamos o desempenho diário das campanhas, o
              histórico de pedidos de ajuste e o registro das ações. O acesso pode ser revogado a
              qualquer momento nas configurações da Conta Google.
            </li>
          </Lista>
        </Secao>

        <Secao id="versoes">
          <p>
            Esta versão, de dezembro de 2026, substitui a de junho de 2026. Quando houver mudança
            importante, atualizamos esta página e a data no topo. As regras de uso do site estão nos{' '}
            <Link to="/termos" className="text-primary underline">
              Termos de Uso
            </Link>
            .
          </p>
        </Secao>
      </div>
    </div>
  )
}
