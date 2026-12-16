export interface TeamMember {
  name: string
  role: string
  whatsapp: string
  whatsappDisplay: string
  email?: string
}

export interface BrandConfig {
  name: string
  whatsapp: string
  whatsappDisplay: string
  phone: string
  phoneDisplay: string
  email: string
  address: string
  addressDistrict: string
  addressCep: string
  city: string
  hoursWeek: string
  hoursSat: string
  instagram: string
  instagramUrl: string
  facebookUrl: string
  logoUrl: string
  team: TeamMember[]
}

export const DEFAULT_BRAND: BrandConfig = {
  name: 'Carro e Cia Veículos',
  whatsapp: '5534997384177',
  whatsappDisplay: '(34) 99738-4177',
  phone: '553433159400',
  phoneDisplay: '(34) 3315-9400',
  email: 'contato@carroeciamotors.com.br',
  address: 'Av. Guilherme Ferreira, 1119',
  addressDistrict: 'São Benedito',
  addressCep: '38022-200',
  city: 'Uberaba - MG',
  hoursWeek: 'Seg-Sex: 8h - 18h',
  hoursSat: 'Sáb: 8h - 12h',
  instagram: '@carroecia_uberaba',
  instagramUrl: 'https://instagram.com/carroecia_uberaba',
  facebookUrl: 'https://www.facebook.com/carroeciaosmelhoresveiculos',
  logoUrl: 'https://imagens.carroeciamotors.com.br/logos-e-imagens/logos/logo-carro-e-cia.webp',
  team: [
    {
      name: 'Luiz Fernando',
      role: 'CEO & Fundador',
      // 15/12/2026 (Dryka): o contato do Luiz no site passa a ser o WhatsApp da equipe (4177).
      whatsapp: '5534997384177',
      whatsappDisplay: '(34) 99738-4177',
      email: 'luiz@carroeciamotors.com.br',
    },
    {
      name: 'Adriana Araújo',
      role: 'Seguros, Consórcios e Financiamentos',
      whatsapp: '5534984080220',
      whatsappDisplay: '(34) 98408-0220',
      email: 'adriana@carroeciamotors.com.br',
    },
    {
      name: 'Gabriel Araújo',
      role: 'Seguro Auto',
      whatsapp: '5534992000300',
      whatsappDisplay: '(34) 99200-0300',
      email: 'gabrielaraujo@kmzero.com.br',
    },
    {
      name: 'Roberto Junior',
      role: 'Vendas',
      whatsapp: '5534992893615',
      whatsappDisplay: '(34) 99289-3615',
      email: 'roberto@carroeciamotors.com.br',
    },
  ],
}

export const BRAND = DEFAULT_BRAND

// 15/12/2026 (autorizado pela Dryka): números da equipe que NÃO podem virar botão de WhatsApp no
// site. O celular da loja é só para ligação (regra de 19/08/2026); o celular pessoal da Adriana é
// só para alertas internos. Vale para a página Contato e o rodapé, mesmo se o time vier do banco.
const SO_LIGACAO = ['5534992893615']
const SEM_CONTATO_PUBLICO = ['5534984080220']

export type ContatoPublico =
  | { tipo: 'whatsapp'; numero: string }
  | { tipo: 'ligacao'; numero: string }
  | { tipo: 'nenhum' }

export function contatoPublicoDaEquipe(whatsapp: string): ContatoPublico {
  const numero = (whatsapp || '').replace(/\D/g, '')
  if (!numero || SEM_CONTATO_PUBLICO.includes(numero)) return { tipo: 'nenhum' }
  if (SO_LIGACAO.includes(numero)) return { tipo: 'ligacao', numero }
  return { tipo: 'whatsapp', numero }
}
