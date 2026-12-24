// Título e descrição que o Google mostra para cada página fixa do site, e a lista de endereços
// que existem. Usado em dois lugares, para nunca divergirem:
//   - pelas páginas, em <SEO {...SEO_PAGINAS['/contato']} />;
//   - pelo worker (worker/index.ts), que já entrega esses textos no HTML, antes do JavaScript, e
//     responde "404, não existe" para endereço fora da lista.
//
// Arquivo puro, sem React e sem "@/".

export const SITE_URL = 'https://www.carroeciamotors.com.br'

export interface SeoPagina {
  title: string
  description: string
}

export const SEO_PAGINAS = {
  '/': {
    title: 'Carros Seminovos e Consignação em Uberaba | Carro e Cia',
    description:
      'Garagem de carros em Uberaba com seminovos selecionados, consignação, troca e financiamento. Av. Guilherme Ferreira, 1119. Fale com a gente no WhatsApp.',
  },
  '/estoque': {
    title: 'Carros Usados e Seminovos em Uberaba | Carro e Cia',
    description:
      'Veja fotos, preço e quilometragem dos carros usados e seminovos à venda em Uberaba. Troca e financiamento. Consulte o estoque e agende sua visita.',
  },
  '/vender-meu-carro': {
    title: 'Vender Meu Carro em Uberaba | Avaliação Grátis | Carro e Cia',
    description:
      'Quer vender seu carro em Uberaba? A gente avalia, anuncia, atende os interessados e cuida da negociação. Avaliação sem custo. Chame no WhatsApp.',
  },
  '/consignacao': {
    title: 'Consignação de Veículos em Uberaba | Carro e Cia',
    description:
      'Deixe seu carro em consignação em Uberaba: avaliação, fotos, anúncio nos portais e contrato por escrito. Veja como funciona, passo a passo.',
  },
  '/carros-seminovos-uberaba-mg': {
    title: 'Garagem de Carros em Uberaba | Carro e Cia Veículos',
    description:
      'Procurando garagem de carros em Uberaba? Visite a Carro e Cia, no São Benedito: seminovos com fotos e preço no site, troca e financiamento.',
  },
  '/sobre': {
    title: 'Carro e Cia Veículos: Conheça a Loja e a Equipe em Uberaba',
    description:
      'Conheça a história da Carro e Cia Veículos, loja de seminovos em Uberaba, e a equipe que atende você na compra, na venda e na consignação.',
  },
  '/servicos': {
    title: 'Serviços: Consignação, Troca e Financiamento | Carro e Cia',
    description:
      'Consignação, compra, troca e financiamento de veículos em Uberaba, num só lugar. Veja como funciona cada serviço e fale com a equipe.',
  },
  '/contato': {
    title: 'Contato, Endereço e Horário | Carro e Cia Uberaba',
    description:
      'Av. Guilherme Ferreira, 1119, São Benedito, Uberaba. Segunda a sexta, 8h às 18h, e sábado, 8h às 12h. Veja o mapa, o telefone e o WhatsApp.',
  },
  '/financiamento-auto': {
    title: 'Financiamento de Veículos em Uberaba | Carro e Cia',
    description:
      'Simule o financiamento do seu carro em Uberaba e veja o valor aproximado das parcelas. A aprovação depende da análise do banco.',
  },
  '/tabela-fipe': {
    title: 'Tabela FIPE: Consulte o Valor do Seu Carro | Carro e Cia',
    description:
      'Consulte grátis o valor do seu carro na Tabela FIPE e, se quiser vender em Uberaba, peça uma avaliação para a nossa equipe.',
  },
  '/seguro-auto': {
    title: 'Seguro Auto em Uberaba | Km Zero Corretora de Seguros',
    description:
      'Cotação de seguro auto em Uberaba com a Km Zero Corretora. Compare coberturas e tire suas dúvidas com um corretor pelo WhatsApp.',
  },
  '/consorcio-auto': {
    title: 'Consórcio de Carros em Uberaba | Km Zero Corretora',
    description:
      'Consórcio de carro em Uberaba com a Km Zero Corretora. Entenda prazos, lances e contemplação antes de decidir. Fale com a equipe.',
  },
  '/blog': {
    title: 'Blog: Compra, Venda e Financiamento de Carros | Carro e Cia',
    description:
      'Dicas simples para comprar, vender, financiar e consignar carro em Uberaba, escritas pela equipe da Carro e Cia Veículos.',
  },
  '/consignar-meu-carro': {
    title: 'Consignar Meu Carro em Uberaba | Carro e Cia Veículos',
    description:
      'Quer vender seu carro em Uberaba sem dor de cabeça? A gente avalia, anuncia, atende os interessados e negocia por você, com contrato por escrito.',
  },
  '/como-funciona-a-consignacao': {
    title: 'Como Funciona a Consignação | Carro e Cia Veículos',
    description:
      'Veja as 6 etapas da consignação de carro na Carro e Cia, em Uberaba: contato, avaliação, contrato, anúncio, negociação e pagamento.',
  },
  '/venda-seu-carro-rapido-uberaba': {
    title: 'Como Vender Meu Carro em Uberaba | Carro e Cia Veículos',
    description:
      'Vender sozinho ou deixar em consignação? Compare as duas formas de vender seu carro em Uberaba e peça uma avaliação sem custo.',
  },
  '/trabalhe-conosco': {
    title: 'Trabalhe Conosco | Carro e Cia Veículos',
    description:
      'Faça parte do time Carro e Cia Veículos em Uberaba - MG. Envie seu currículo e conheça nossas vagas abertas.',
  },
} satisfies Record<string, SeoPagina>

// Páginas que existem, mas definem o próprio título no arquivo delas. Precisam estar aqui (ou na
// lista acima) para o worker não responder 404.
const OUTRAS_PAGINAS = [
  '/comprar',
  '/politica-de-privacidade',
  '/integracao-google-ads',
  '/termos',
  '/lp/venda-segura',
  '/lp/venda-rapida',
  '/lp/troca-com-troco',
  '/financiamento-veiculo-consignado',
  '/financiamento-veiculos-consignados',
  '/obrigado',
]

// Endereços com parte variável, painel e hub: qualquer coisa abaixo deles é do aplicativo.
const PREFIXOS = ['/admin', '/hub', '/estoque', '/s', '/blog', '/vagas']

/** Tira a barra do final: "/contato/" vira "/contato". */
export function normalizarCaminho(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/'
}

export function seoDaPagina(pathname: string): SeoPagina | undefined {
  const caminho = normalizarCaminho(pathname)
  return Object.hasOwn(SEO_PAGINAS, caminho)
    ? SEO_PAGINAS[caminho as keyof typeof SEO_PAGINAS]
    : undefined
}

export function paginaExiste(pathname: string): boolean {
  const caminho = normalizarCaminho(pathname)
  return (
    Object.hasOwn(SEO_PAGINAS, caminho) ||
    OUTRAS_PAGINAS.includes(caminho) ||
    PREFIXOS.some((p) => caminho === p || caminho.startsWith(`${p}/`))
  )
}

/** Endereço oficial de uma página: sempre https, com www, sem parâmetros e sem barra no final. */
export function urlCanonica(endereco: string): string {
  const url = new URL(endereco, SITE_URL)
  return `${SITE_URL}${normalizarCaminho(url.pathname)}`
}
