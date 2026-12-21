import { getWhatsAppLink } from '@/lib/whatsapp'
import { trackCTAClick, trackWhatsAppClick } from '@/lib/tracking'
import { obterAtribuicaoAnuncio } from '@/lib/ad-tracking'

export const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

// manterQuebras (30/11/2026, pedido da Adriana): s\u00F3 as mensagens de WhatsApp (getCommercialText)
// mant\u00EAm as quebras de linha. Descri\u00E7\u00E3o do ve\u00EDculo, SEO e texto de compartilhar seguem em uma
// linha s\u00F3, como antes.
export const sanitizeText = (text: string, manterQuebras = false): string => {
  if (!text) return ''
  const limpo = text
    .replace(/\uFEFF/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\uFFFD/g, '')
    .replace(/Ã§/g, 'ç')
    .replace(/Ã£/g, 'ã')
    .replace(/Ã¡/g, 'á')
    .replace(/Ã©/g, 'é')
    .replace(/Ã­/g, 'í')
    .replace(/Ã³/g, 'ó')
    .replace(/Ãº/g, 'ú')
    .replace(/Ã/g, 'Á')
    .replace(/Ã‚/g, 'Â')
    .replace(/â€"/g, '—')
    .replace(/â€"/g, '–')
    .replace(/â€œ/g, '"')
    .replace(/â€/g, '"')
    .replace(/'/g, "'")
    .replace(/'/g, "'")
  if (!manterQuebras) return limpo.replace(/\s+/g, ' ').trim()
  return limpo
    .split(/\r?\n/)
    .map((linha) => linha.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export const getVehicleUrl = (vehicle: any) => {
  if (!vehicle) return 'https://www.carroeciamotors.com.br/estoque'
  const slug = vehicle.slug || vehicle.id
  return `https://www.carroeciamotors.com.br/estoque/${slug}`
}

export const getShareUrl = (vehicle: any) => {
  if (!vehicle) return 'https://www.carroeciamotors.com.br/estoque'
  const slug = vehicle.slug || vehicle.id
  return `https://www.carroeciamotors.com.br/s/${slug}`
}

export const getVehicleDescription = (vehicle: any): string => {
  if (!vehicle) return ''
  if (vehicle.descricao && vehicle.descricao.trim()) {
    return sanitizeText(vehicle.descricao.trim())
  }
  const name = `${vehicle.marca} ${vehicle.modelo}`.trim()
  const ano = vehicle.ano_fabricacao || vehicle.ano_modelo || ''
  const km = vehicle.quilometragem
    ? `, ${Number(vehicle.quilometragem).toLocaleString('pt-BR')} km`
    : ''
  const fuel = vehicle.combustivel ? `, ${vehicle.combustivel}` : ''
  const cambio = vehicle.cambio ? `, câmbio ${vehicle.cambio}` : ''
  const cor = vehicle.cor ? `, cor ${vehicle.cor}` : ''
  return sanitizeText(
    `Excelente ${name} ${ano}${km}${fuel}${cambio}${cor}. Veículo em ótimo estado. Financiamos e aceitamos troca. Entre em contato para mais detalhes.`,
  )
}

export const getVehicleDiferenciais = (vehicle: any): string[] => {
  if (
    vehicle?.diferenciais &&
    Array.isArray(vehicle.diferenciais) &&
    vehicle.diferenciais.length > 0
  ) {
    return vehicle.diferenciais
  }
  if (
    vehicle?.caracteristicas &&
    Array.isArray(vehicle.caracteristicas) &&
    vehicle.caracteristicas.length > 0
  ) {
    return vehicle.caracteristicas
  }
  const basic: string[] = []
  if (vehicle?.ano_fabricacao)
    basic.push(`${vehicle.ano_fabricacao}/${vehicle.ano_modelo || vehicle.ano_fabricacao}`)
  if (vehicle?.combustivel) basic.push(vehicle.combustivel)
  if (vehicle?.cambio) basic.push(`Câmbio ${vehicle.cambio}`)
  if (vehicle?.cor) basic.push(vehicle.cor)
  if (vehicle?.ipva_pago) basic.push('IPVA Pago')
  return basic
}

// 16/12/2026 (pedido da Dryka): texto que acompanha o link compartilhado. A prévia com foto,
// título e preço vem do próprio link (worker/index.ts); o texto é curto e sem emojis (o
// redirecionamento do WhatsApp corrompe emoji, ver nota de 30/11 abaixo). Versão fica de fora
// (pedido da Adriana, 26/08/2026: repetia o Modelo).
export const getShareText = (vehicle: any) => {
  if (!vehicle) return ''
  const ano = vehicle.ano_modelo || vehicle.ano_fabricacao || ''
  const name = `${vehicle.marca || ''} ${vehicle.modelo || ''} ${ano}`.replace(/\s+/g, ' ').trim()
  const detalhes: string[] = []
  if (vehicle.is_zero_km) detalhes.push('0 km')
  else if (!vehicle.nao_exibir_km && Number(vehicle.quilometragem) > 0)
    detalhes.push(`${Number(vehicle.quilometragem).toLocaleString('pt-BR')} km`)
  if (Number(vehicle.preco_venda) > 0)
    detalhes.push(
      new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0,
      }).format(Number(vehicle.preco_venda)),
    )
  const resumo = detalhes.length ? `: ${detalhes.join(', ')}` : ''
  return sanitizeText(
    `Olha esse ${name} da Carro e Cia, em Uberaba${resumo}. Fotos e detalhes: ${getShareUrl(vehicle)}`,
  )
}

// 30/11/2026 (autorizado pela Adriana): sem emojis. O redirecionamento wa.me → api.whatsapp.com
// corrompia 💰📅🚗 em "�" no texto que chega à Clara. Os asteriscos (negrito) não estragam.
export const getCommercialText = (
  vehicle: any,
  isSimulacao = false,
  simDetails?: { entrada: string; parcelas: string },
) => {
  if (!vehicle) return 'Olá! Gostaria de mais informações.'
  const name = `${vehicle.marca} ${vehicle.modelo}`.trim()
  if (isSimulacao && simDetails) {
    return sanitizeText(
      `Olá! Tenho interesse em simular o financiamento do ${name} (${vehicle.ano_fabricacao}).\n\nValor: ${formatCurrency(vehicle.preco_venda || 0)}\nEntrada: R$ ${simDetails.entrada || '0'}\nParcelas: ${simDetails.parcelas}x`,
      true,
    )
  }
  return sanitizeText(
    `*Oportunidade Imperdível!*\n\nOlá! Tenho interesse no veículo:\n*${name}*\nAno: ${vehicle.ano_fabricacao}/${vehicle.ano_modelo}\nKM: ${vehicle.quilometragem ? vehicle.quilometragem.toLocaleString('pt-BR') : 'Excelente km'}\nValor: ${formatCurrency(vehicle.preco_venda || 0)}`,
    true,
  )
}

// Devolve true quando o celular abriu a lista de apps (mesmo se a pessoa desistiu) e false
// quando não há compartilhamento nativo (computador): aí a tela abre ShareVehicleDialog.
// 16/12/2026: antes, desistir da lista no celular (AbortError) também devolvia false e a página
// do veículo abria a janela de computador por cima; e no computador o texto era copiado em
// silêncio.
export const handleShareCTA = async (vehicle: any, source: string) => {
  if (!vehicle) return false
  trackCTAClick('Compartilhar Veículo', source)
  if (typeof navigator === 'undefined' || !navigator.share) return false
  try {
    // Só texto, com o link dentro: passar url E text faz alguns apps (WhatsApp no Android)
    // mandarem o link duas vezes.
    await navigator.share({
      title: `${vehicle.marca} ${vehicle.modelo}`,
      text: getShareText(vehicle),
    })
    return true
  } catch (err: any) {
    if (err?.name === 'AbortError') return true
    console.error('Erro ao compartilhar', err)
    return false
  }
}

// Achado 18/08/2026 (auditoria de origem de leads): clique em botão de
// WhatsApp do site nunca carregava nenhum dado de volta pro CRM — o link
// wa.me é só texto, sem sessão nem parâmetro. Toda mensagem que chegava
// sem o pacote de anúncio da Meta (referral) virava "whatsapp_organico",
// indistinguível de contato realmente espontâneo. Como não dá pra anexar
// parâmetro numa mensagem de WhatsApp, a referência vai embutida no fim do
// próprio texto pré-preenchido — receive-leads lê e remove antes de salvar
// no histórico ou mandar pra Clara (ver ali pro parser).
function buildRefTag(source: string, ctaType: string, vehicle?: any): string {
  const atribuicao = obterAtribuicaoAnuncio()
  const veiculo = vehicle ? `${vehicle.marca || ''} ${vehicle.modelo || ''}`.trim() : ''
  const partes = [
    'site',
    source || '',
    ctaType || '',
    veiculo,
    atribuicao.utm_source || '',
    atribuicao.utm_campaign || '',
    atribuicao.gclid || '',
    atribuicao.campanha_google || '',
  ]
  return `\n\n_ref: ${partes.join('|')}_`
}

export const handleCommercialCTA = async ({
  vehicle,
  ctaType,
  source,
  isSimulacao = false,
  simDetails,
}: {
  vehicle?: any
  ctaType: string
  source: string
  isSimulacao?: boolean
  simDetails?: { entrada: string; parcelas: string }
}): Promise<{ success: boolean }> => {
  // Achado 17/08/2026: criar o lead aqui, antes de a pessoa realmente
  // mandar a mensagem no WhatsApp, gerava um lead fantasma ("Lead
  // Interessado", sem telefone) — a Clara já mandava uma saudação nele
  // sem ter pra quem entregar. Quando a mensagem de verdade chegava, o
  // sistema não tinha telefone pra cruzar e criava outro lead, separado,
  // pra conversa real — o fantasma ficava órfão no CRM, parecendo uma
  // conversa "quebrada". O fluxo de entrada real do WhatsApp
  // (`receive-leads`) já cria o lead certo, com telefone, no momento em
  // que a mensagem chega — não precisa duplicar aqui.

  trackWhatsAppClick('Luiz', ctaType, vehicle?.id)
  trackCTAClick(ctaType, source)

  const message =
    getCommercialText(vehicle, isSimulacao, simDetails) + buildRefTag(source, ctaType, vehicle)
  const whatsappUrl = getWhatsAppLink(message)

  // Navigate using location.href to avoid popup blockers and ensure robust delivery
  if (typeof window !== 'undefined') {
    window.location.href = whatsappUrl
  }

  return { success: true }
}
