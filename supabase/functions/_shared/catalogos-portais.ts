// Cópia para o servidor (Deno) de src/services/catalogos-portais.ts, feita em
// 01/12/2026 para a ação `publicar` da nina-estoque. O painel continua usando a
// versão de src/ — AS DUAS PRECISAM ANDAR JUNTAS: mudou a regra lá, mude aqui
// (e vice-versa).
//
// Confere cor, câmbio e combustível contra os catálogos da Webmotors e da
// NaPista e devolve a lista de problemas, em português. Mesma regra de
// comparação dos mapeadores (wm-catalogo-match.ts e matchAtributoNapista).
// Catálogo que não carregar não bloqueia (não dá pra afirmar nada).

interface Atributos {
  cor?: string | null
  cambio?: string | null
  combustivel?: string | null
}

const semAcento = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

export async function checarAtributosPortais(supabase: any, v: Atributos): Promise<string[]> {
  const problemas: string[] = []

  if (!v.cambio) {
    problemas.push('Câmbio não informado (a Webmotors e a NaPista exigem)')
  }

  const [cores, cambios, combustiveis, napista] = await Promise.all([
    supabase.from('wm_cores').select('nome_crm, nome_wm'),
    supabase.from('wm_cambios').select('nome_crm, nome_wm'),
    supabase.from('wm_combustiveis').select('nome_crm, nome_wm'),
    supabase.from('napista_atributos').select('dados').eq('id', 'catalogo').maybeSingle(),
  ])

  // Webmotors: igualdade (sem diferenciar maiúscula) com nome_crm OU nome_wm.
  const wmTem = (
    linhas: { nome_crm: string | null; nome_wm: string | null }[] | null,
    valor: string,
  ) => {
    const alvo = valor.trim().toLowerCase()
    return (linhas || []).some(
      (r) =>
        (r.nome_crm || '').trim().toLowerCase() === alvo ||
        (r.nome_wm || '').trim().toLowerCase() === alvo,
    )
  }
  // NaPista: igualdade sem acento e sem diferenciar maiúscula com o nome do item.
  const dados: any = napista.data?.dados || {}
  const napistaTem = (itens: { name: string }[] | undefined, valor: string) =>
    (itens || []).some((i) => semAcento(i.name || '') === semAcento(valor))

  const conferir = (
    rotulo: string,
    valor: string | null | undefined,
    wm: { nome_crm: string | null; nome_wm: string | null }[] | null,
    itensNapista: { name: string }[] | undefined,
  ) => {
    if (!valor) return
    if (wm && wm.length > 0 && !wmTem(wm, valor)) {
      problemas.push(`${rotulo} "${valor}" não existe no catálogo da Webmotors`)
    }
    if (itensNapista && itensNapista.length > 0 && !napistaTem(itensNapista, valor)) {
      problemas.push(`${rotulo} "${valor}" não existe no catálogo da NaPista`)
    }
  }

  conferir('Cor', v.cor, cores.data, dados.colors?.items)
  conferir('Câmbio', v.cambio, cambios.data, dados.transmissionTypes?.items)
  conferir('Combustível', v.combustivel, combustiveis.data, dados.fuelTypes?.items)

  return problemas
}
