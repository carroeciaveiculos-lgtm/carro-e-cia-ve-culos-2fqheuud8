// Origem do lead de WhatsApp (21/12/2026, Etapa 3 do funil). Regras puras, separadas do
// receive-leads para dar para testar.

export interface ReferenciaDoSite {
  index: number
  pagina: string
  ctaType: string
  veiculo: string
  utmSource: string
  utmCampaign: string
  gclid: string
  campanhaGoogle: string
}

/**
 * Lê a referência que o site põe no fim da mensagem (src/lib/cta-router.ts):
 * `_ref: site|página|botão|veículo|utm_source|utm_campaign|gclid|campanha do Google_`.
 * O último campo é opcional: página aberta antes da publicação ainda manda sem ele.
 * O gclid pode ter "_" no meio; a versão anterior desta leitura falhava nesse caso, e o lead do
 * Google virava "whatsapp_organico".
 */
export function lerReferenciaDoSite(texto: string): ReferenciaDoSite | null {
  const m = texto.match(
    /\n*_ref: site\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|([^|\s]*?)(?:\|(\d*))?_\s*$/,
  )
  if (!m) return null
  return {
    index: m.index ?? 0,
    pagina: m[1],
    ctaType: m[2],
    veiculo: m[3],
    utmSource: m[4],
    utmCampaign: m[5],
    gclid: m[6],
    campanhaGoogle: m[7] ?? '',
  }
}

export interface AnuncioMensagem {
  plataforma: string
  campanha_id: string
  campanha_nome: string
  mensagem: string
}

const simplificar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** A mensagem começa com a frase pronta de algum anúncio? (o cliente pode completar depois) */
export function acharAnuncio(texto: string, lista: AnuncioMensagem[]): AnuncioMensagem | null {
  const t = simplificar(texto)
  return (
    lista.find((a) => {
      const frase = simplificar(a.mensagem)
      return frase.length > 0 && (t === frase || t.startsWith(`${frase} `))
    }) ?? null
  )
}

/** Melhor esforço: qualquer falha aqui deixa o lead como contato direto, nunca o impede. */
export async function anuncioPelaMensagem(
  supabase: any,
  texto: string,
): Promise<AnuncioMensagem | null> {
  try {
    const { data, error } = await supabase
      .from('anuncio_mensagens')
      .select('plataforma, campanha_id, campanha_nome, mensagem')
      .eq('ativa', true)
    if (error) throw new Error(error.message)
    return acharAnuncio(texto, data ?? [])
  } catch (e) {
    console.error('Falha ao procurar o anúncio pela mensagem:', e)
    return null
  }
}
