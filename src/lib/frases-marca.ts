// As três frases que a Dryka escolheu para o site (24/12/2026), num lugar só.
//
// Cada uma tem a frase dela ("dela") e uma alternativa que já dá para comprovar hoje com o perfil
// do Google da loja (abertura em 10/06/2002; nota 4,5 e 43 avaliações, lidas em 24/12/2026).
// Para trocar em TODO o site, mude só a palavra correspondente em ESCOLHA.
//
// Arquivo puro, sem React e sem "@/": o worker do site também o usa (ver seo-paginas.ts).

type Opcao = 'dela' | 'alternativa'

export const ESCOLHA: Record<'anos' | 'clientes' | 'consignacao' | 'depoimentos', Opcao> = {
  anos: 'dela',
  clientes: 'dela',
  consignacao: 'dela',
  // Depoimentos fixos em /consignar-meu-carro e nas páginas /lp. "alternativa" = não mostrar.
  depoimentos: 'dela',
}

const ANOS = {
  dela: { frase: '25 anos de mercado', numero: '25 anos', legenda: 'de mercado' },
  alternativa: { frase: 'Desde 2002 em Uberaba', numero: 'Desde 2002', legenda: 'em Uberaba' },
}

const CLIENTES = {
  dela: {
    frase: 'Mais de 5.000 clientes satisfeitos',
    numero: '+5.000',
    legenda: 'clientes satisfeitos',
  },
  alternativa: {
    frase: 'Nota 4,5 no Google, com 43 avaliações',
    numero: '4,5',
    legenda: 'no Google, com 43 avaliações',
  },
}

// A capa da página inicial é uma imagem com a frase escrita nela, por isso cada opção tem a sua.
// O index.html pede a capa antes do JavaScript: o vite.config.ts troca %CAPA_GRANDE% e
// %CAPA_CELULAR% pelos nomes daqui.
const CONSIGNACAO = {
  dela: {
    frase: 'A consignação mais rápida do mercado',
    curta: 'A consignação mais rápida do mercado',
    capaGrande: '/capa-consignacao-1536.webp',
    capaCelular: '/capa-consignacao-768.webp',
    capaDescricao:
      'Carro e Cia Veículos: a consignação mais rápida e segura do mercado, com mais de 25 anos de experiência. Os dois sócios em frente à fachada da loja em Uberaba.',
  },
  alternativa: {
    frase: 'Consignação ágil e segura: a gente anuncia, atende e negocia por você',
    curta: 'Consignação ágil e segura',
    capaGrande: '/capa-consignacao-agil-1536.webp',
    capaCelular: '/capa-consignacao-agil-768.webp',
    capaDescricao:
      'Carro e Cia Veículos: consignação ágil e segura, desde 2002 em Uberaba. Os dois sócios em frente à fachada da loja.',
  },
}

export const FRASES = {
  anos: ANOS[ESCOLHA.anos],
  clientes: CLIENTES[ESCOLHA.clientes],
  consignacao: CONSIGNACAO[ESCOLHA.consignacao],
}

export const MOSTRAR_DEPOIMENTOS_FIXOS = ESCOLHA.depoimentos === 'dela'
