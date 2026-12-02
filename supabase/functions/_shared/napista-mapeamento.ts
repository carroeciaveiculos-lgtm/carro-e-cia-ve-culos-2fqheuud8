import { getValidNapistaToken, matchAtributoNapista } from './napista-client.ts'
import { ErroMapeamento } from './erro-mapeamento.ts'

// Mapeamento de catálogo NaPista. Miolo de napista-mapear-veiculo e
// napista-confirmar-mapeamento (painel logado), movido para cá em 01/12/2026
// para a nina-estoque usar o mesmo código. As funções devolvem o mesmo corpo
// de resposta que as portas antigas devolviam; erro continua sendo `throw`.

// Produção desde 18/08/2026 — ver docs/integracao-napista.md.
const BASE = 'https://api.napista.com.br/seller-inventory-api'

// Mesmo limiar do wm-mapear-veiculo — ponto de partida pra trigram
// similarity em nomes curtos de veículo, calibrar com uso real.
const LIMIAR_CONFIANCA = 0.35

function normalizar(s: string | null | undefined): string {
  return (s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
}

// Jaccard sobre trigramas — mesmo algoritmo do wm-mapear-veiculo, usado só
// pra versões (lista pequena, já filtrada por modelo, não precisa de SQL).
function similaridade(a: string, b: string): number {
  const trigramas = (s: string) => {
    const t = ` ${normalizar(s)} `
    const set = new Set<string>()
    for (let i = 0; i < t.length - 2; i++) set.add(t.slice(i, i + 3))
    return set
  }
  const ta = trigramas(a)
  const tb = trigramas(b)
  if (ta.size === 0 || tb.size === 0) return 0
  let inter = 0
  for (const g of ta) if (tb.has(g)) inter++
  return inter / (ta.size + tb.size - inter)
}

// Busca a melhor versão pra um modelo específico: cache do ano exato -> API
// ao vivo do ano exato -> cache de qualquer ano -> API ao vivo de qualquer
// ano (esse último nunca confirma sozinho, é aproximação). Extraído pra
// função à parte em 26/08/2026 pra poder rodar a mesma busca em mais de um
// modelo candidato (ver uso em modelosEmpatados abaixo).
export async function buscarMelhorVersaoParaModelo(
  supabase: any,
  modeloId: string,
  marcaId: string,
  anoModelo: number | null,
  textoModeloCompleto: string,
): Promise<{ versoesComScore: any[]; usouFallbackAno: boolean }> {
  const { data: versoesCache } = await supabase
    .from('napista_versoes')
    .select('id, nome')
    .eq('modelo_id', modeloId)
    .eq('model_year', anoModelo)

  let versoes = versoesCache || []
  if (versoes.length === 0) {
    const { token } = await getValidNapistaToken(supabase)
    if (token) {
      const yearParam = anoModelo ? `&modelYear=${anoModelo}` : ''
      const res = await fetch(
        `${BASE}/catalog/versions/CAR?modelId=${encodeURIComponent(modeloId)}${yearParam}`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (res.ok) {
        const data = await res.json()
        const novasVersoes = (data.items || [])
          .filter((v: any) => v.id)
          .map((v: any) => ({
            id: v.id,
            modelo_id: modeloId,
            marca_id: marcaId,
            nome: v.name,
            model_year: anoModelo,
            atualizado_em: new Date().toISOString(),
          }))
        if (novasVersoes.length > 0) {
          await supabase.from('napista_versoes').upsert(novasVersoes, { onConflict: 'id' })
          versoes = novasVersoes
        }
      }
    }
  }

  let versoesComScore = versoes
    .map((v: any) => ({
      id: v.id,
      nome: v.nome,
      score: similaridade(textoModeloCompleto, v.nome || ''),
    }))
    .sort((a: any, b: any) => b.score - a.score)

  let usouFallbackAno = false
  if (versoesComScore.length === 0) {
    let versoesQualquerAno = null as any
    const { data: cacheQualquerAno } = await supabase
      .from('napista_versoes')
      .select('id, nome, model_year')
      .eq('modelo_id', modeloId)
    versoesQualquerAno = cacheQualquerAno

    if (!versoesQualquerAno || versoesQualquerAno.length === 0) {
      const { token: tokenFallback } = await getValidNapistaToken(supabase)
      if (tokenFallback) {
        const resFallback = await fetch(
          `${BASE}/catalog/versions/CAR?modelId=${encodeURIComponent(modeloId)}`,
          { headers: { Authorization: `Bearer ${tokenFallback}` } },
        )
        if (resFallback.ok) {
          const dataFallback = await resFallback.json()
          const novasVersoesFallback = (dataFallback.items || [])
            .filter((v: any) => v.id)
            .map((v: any) => ({
              id: v.id,
              modelo_id: modeloId,
              marca_id: marcaId,
              nome: v.name,
              model_year: v.modelYear ?? null,
              atualizado_em: new Date().toISOString(),
            }))
          if (novasVersoesFallback.length > 0) {
            await supabase
              .from('napista_versoes')
              .upsert(novasVersoesFallback, { onConflict: 'id' })
            versoesQualquerAno = novasVersoesFallback
          }
        }
      }
    }

    if (versoesQualquerAno && versoesQualquerAno.length > 0) {
      usouFallbackAno = true
      versoesComScore = versoesQualquerAno
        .map((v: any) => ({
          id: v.id,
          nome: v.model_year ? `${v.nome} (${v.model_year})` : v.nome,
          score: similaridade(textoModeloCompleto, v.nome || ''),
        }))
        .sort((a: any, b: any) => b.score - a.score)
    }
  }

  return { versoesComScore, usouFallbackAno }
}

// Achado 01/10/2026 (caso real: Nissan Frontier): marca nova no estoque tem
// `napista_modelos` vazio — o catálogo é baixado marca por marca e ninguém
// tinha rodado isso pra Nissan. O mapeamento comparava o texto do veículo
// com uma lista vazia (nota 0 em tudo) e o veículo travava sem saída. O botão
// do painel que deveria sincronizar chamava `napista-sync-catalogo` direto do
// navegador, que só aceita `x-internal-secret` — sempre dava 401. Aqui o
// download roda no servidor (service role), então não expõe segredo nenhum.
// Baixa quando o cache da marca está vazio, ou quando o painel pede
// explicitamente (`sincronizar_catalogo`, caso de catálogo defasado).
export async function garantirModelosDaMarca(
  supabase: any,
  marcaId: string,
  forcar: boolean,
): Promise<{ baixou: boolean; total: number; erro?: string }> {
  if (!forcar) {
    const { count } = await supabase
      .from('napista_modelos')
      .select('id', { count: 'exact', head: true })
      .eq('marca_id', marcaId)
    if ((count ?? 0) > 0) return { baixou: false, total: count ?? 0 }
  }

  const { token, error: tokenErro } = await getValidNapistaToken(supabase)
  if (!token) return { baixou: false, total: 0, erro: tokenErro || 'Sem token da NaPista' }

  // size=100: a API pagina listas de catálogo (ver napista-sync-catalogo).
  const res = await fetch(
    `${BASE}/catalog/CAR/make/${encodeURIComponent(marcaId)}/models?size=100`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  // Não engolir o erro (01/10/2026): sem isso, "NaPista falhou" e "NaPista não
  // tem esse modelo" ficavam iguais na tela.
  if (!res.ok) {
    const corpo = (await res.text()).slice(0, 200)
    return { baixou: false, total: 0, erro: `NaPista respondeu ${res.status}: ${corpo}` }
  }

  const data = await res.json()
  // A NaPista pode devolver o mesmo id mais de uma vez (achado 01/10/2026: 26
  // modelos da Nissan com ids repetidos) — upsert em lote com chave repetida
  // falha inteiro ("cannot affect row a second time"). Deduplica por id.
  const porId = new Map<string, any>()
  for (const m of data.items || []) {
    if (m.id && !porId.has(m.id)) {
      porId.set(m.id, {
        marca_id: marcaId,
        id: m.id,
        nome: m.name,
        atualizado_em: new Date().toISOString(),
      })
    }
  }
  const modelos = [...porId.values()]
  if (modelos.length > 0) {
    const { error: upErro } = await supabase
      .from('napista_modelos')
      .upsert(modelos, { onConflict: 'marca_id,id' })
    if (upErro) {
      return {
        baixou: true,
        total: 0,
        erro: `A NaPista devolveu ${modelos.length} modelo(s), mas não consegui gravar: ${upErro.message}`,
      }
    }
  }
  return { baixou: true, total: modelos.length }
}

async function salvarPendencia(supabase: any, veiculoId: string, campos: Record<string, any>) {
  const { data: existing } = await supabase
    .from('napista_mapeamento_veiculos')
    .select('id')
    .eq('veiculo_id', veiculoId)
    .maybeSingle()

  if (existing) {
    await supabase.from('napista_mapeamento_veiculos').update(campos).eq('id', existing.id)
  } else {
    await supabase.from('napista_mapeamento_veiculos').insert({ veiculo_id: veiculoId, ...campos })
  }

  if (campos.status_sincronizacao === 'revisao_necessaria') {
    await supabase.from('veiculos').update({ requires_review: true }).eq('id', veiculoId)
  } else if (campos.status_sincronizacao === 'mapeado') {
    await supabase.from('veiculos').update({ requires_review: false }).eq('id', veiculoId)
  }
}

/** Corpo de napista-mapear-veiculo. `force` = botão "Remapear". */
export async function mapearVeiculoNapista(
  supabase: any,
  entrada: { veiculo_id: string; force?: boolean; sincronizar_catalogo?: boolean },
): Promise<Record<string, any>> {
  const { veiculo_id, force, sincronizar_catalogo } = entrada
  if (!veiculo_id) throw new Error('veiculo_id obrigatorio')

  // Achado real 26/08/2026 (Fit LX): "Validar e Salvar" chama esta function
  // TODA VEZ que o veículo é salvo, sem checar se já existe mapeamento
  // confirmado. Um veículo já mapeado (automático OU manual em
  // napista-confirmar-mapeamento) sendo salvo de novo por qualquer outro
  // motivo (preço, foto, o que for) reavaliava a versão do zero — se o
  // texto não batesse com confiança alta o bastante, sobrescrevia
  // "mapeado" de volta pra "revisão necessária", derrubando uma escolha
  // que a Adriana já tinha feito manualmente. Mesmo bug existia no
  // wm-mapear-veiculo (corrigido junto). Mapeia só na primeira vez — só
  // roda de novo se pedido explicitamente (botão "Remapear", force:true).
  const { data: mapeamentoExistente } = await supabase
    .from('napista_mapeamento_veiculos')
    .select('status_sincronizacao')
    .eq('veiculo_id', veiculo_id)
    .maybeSingle()
  if (!force && mapeamentoExistente?.status_sincronizacao === 'mapeado') {
    return { success: true, status: 'mapeado', skipped: true }
  }
  if (!force && mapeamentoExistente?.status_sincronizacao === 'excluido_manualmente') {
    return { success: true, status: 'excluido_manualmente', skipped: true }
  }

  const { data: veiculo, error: veiculoErr } = await supabase
    .from('veiculos')
    .select('id, marca, modelo, versao, combustivel, cor, cambio, ano_modelo')
    .eq('id', veiculo_id)
    .single()
  if (veiculoErr || !veiculo) throw new Error('Veiculo nao encontrado')

  const textoModeloCompleto = [veiculo.modelo, veiculo.versao].filter(Boolean).join(' ')

  // 1) MARCA - trigram match contra napista_marcas
  const { data: marcaMatches } = await supabase.rpc('match_napista_marca', {
    texto_busca: veiculo.marca || '',
  })
  let melhorMarca = marcaMatches?.[0]
  const confiancaMarca = melhorMarca?.score ?? 0

  if (!melhorMarca || confiancaMarca < LIMIAR_CONFIANCA) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Marca "${veiculo.marca}" sem correspondência confiável no catálogo NaPista. Rode a sincronização de catálogo primeiro.`,
      confianca_marca: confiancaMarca,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'marca' }
  }

  // Garante que o catálogo local de modelos existe pra marca (e pras marcas
  // que empataram no topo) antes de comparar — ver garantirModelosDaMarca.
  const marcasParaGarantir = (marcaMatches || []).filter((m: any) => m.score === confiancaMarca)
  let falhaCatalogo: string | null = null
  for (const m of marcasParaGarantir.length > 0 ? marcasParaGarantir : [melhorMarca]) {
    const r = await garantirModelosDaMarca(supabase, m.id, !!sincronizar_catalogo)
    if (r.erro) falhaCatalogo = r.erro
    else if (r.baixou && r.total === 0)
      falhaCatalogo = `A NaPista não devolveu nenhum modelo para a marca ${m.id} (catálogo vazio do lado deles).`
  }

  // 2) MODELO - trigram match contra napista_modelos filtrado pela marca.
  // Regra fixa pra Toyota Hilux SW4 (pedido da Adriana, 26/08/2026): o
  // catálogo do NaPista tem 3 modelos "duplicados" pro mesmo veículo real
  // (HILUX, HILUX SW4, SW4) — a versão de verdade só existe cadastrada
  // sob "SW4". A busca por empate já resolvia isso (ver modelosEmpatados
  // mais abaixo), mas fixa aqui como garantia — não depende de nenhuma
  // heurística de score pra acertar esse caso específico, que já causou
  // confusão real duas vezes nesta sessão.
  const ALIAS_MODELO_NAPISTA: Record<
    string,
    { marca: string; contemNoTexto: string; modeloId: string }
  > = {
    hilux_sw4: { marca: 'toyota', contemNoTexto: 'sw4', modeloId: 'SW4' },
  }
  const marcaNorm = normalizar(veiculo.marca)
  const textoNorm = normalizar(textoModeloCompleto)
  const alias = Object.values(ALIAS_MODELO_NAPISTA).find(
    (a) => marcaNorm.includes(a.marca) && textoNorm.includes(a.contemNoTexto),
  )

  let modeloMatches: any[] | null = null
  if (alias) {
    const { data: modeloAlias } = await supabase
      .from('napista_modelos')
      .select('id, nome')
      .eq('id', alias.modeloId)
      .maybeSingle()
    if (modeloAlias) modeloMatches = [{ id: modeloAlias.id, nome: modeloAlias.nome, score: 1 }]
  }
  if (!modeloMatches) {
    // Achado 18/09/2026 (caso real: Chery Tiggo 8): a marca também pode
    // empatar no catálogo NaPista — "CHERY" e "CAOA CHERY" bateram score 1
    // pro nosso texto "Caoa Chery/Chery", e pegar marcaMatches[0] é
    // arbitrário (a ordem do empate não é garantida). O Tiggo 8 só existe
    // cadastrado sob "CHERY"; se a marca escolhida tivesse sido "CAOA
    // CHERY", o veículo ficaria preso em revisão pra sempre mesmo com o
    // modelo certo existindo no catálogo. Mesma ideia já usada abaixo pra
    // modelo empatado na etapa de versão: testa TODAS as marcas empatadas
    // no topo e fica com a que realmente achar o modelo.
    const marcasEmpatadas = (marcaMatches || []).filter((m: any) => m.score === confiancaMarca)
    if (marcasEmpatadas.length > 1) {
      let melhorResultadoMarca: { marca: any; modeloMatches: any[] | null } = {
        marca: melhorMarca,
        modeloMatches: null,
      }
      for (const marcaCandidata of marcasEmpatadas) {
        const { data } = await supabase.rpc('match_napista_modelo', {
          texto_busca: textoModeloCompleto,
          p_marca_id: marcaCandidata.id,
        })
        const scoreAtual = data?.[0]?.score ?? 0
        const scoreMelhorAtual = melhorResultadoMarca.modeloMatches?.[0]?.score ?? -1
        if (scoreAtual > scoreMelhorAtual) {
          melhorResultadoMarca = { marca: marcaCandidata, modeloMatches: data }
        }
      }
      melhorMarca = melhorResultadoMarca.marca
      modeloMatches = melhorResultadoMarca.modeloMatches
    } else {
      const { data } = await supabase.rpc('match_napista_modelo', {
        texto_busca: textoModeloCompleto,
        p_marca_id: melhorMarca.id,
      })
      modeloMatches = data
    }
  }
  let melhorModelo = modeloMatches?.[0]
  const confiancaModelo = melhorModelo?.score ?? 0
  // Ampliado de 3 pra 6 (02/09/2026, achado Volvo XC60): com só 3, um
  // modelo genuinamente certo mas com nome bem diferente (ex.: "XC60" sem
  // espaço, 0,40) podia ficar de fora do top-3 por causa de outro modelo
  // irrelevante com score de texto maior por coincidência (ex.: "V70 XC",
  // 0,43) -- nunca chegava nem a ser testado no passo de versão abaixo.
  const candidatosModelo = (modeloMatches || []).slice(0, 6)

  if (!melhorModelo || confiancaModelo < LIMIAR_CONFIANCA) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Modelo "${textoModeloCompleto}" sem correspondência confiável${falhaCatalogo ? ` — ${falhaCatalogo}` : ''}`,
      napista_marca_id: melhorMarca.id,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      candidatos_modelo: candidatosModelo,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'modelo' }
  }

  // 3) VERSAO - busca a melhor versão pro modelo escolhido no passo 2.
  // Achado 26/08/2026 (caso real: Hilux SW4): o NaPista tem modelos
  // "duplicados" pro mesmo veículo (ex.: HILUX, HILUX SW4 e SW4, todos com
  // score de texto igual/muito próximo) — comprometer com o modelo de
  // maior score e seguir só por ele pode deixar o veículo preso em
  // "revisão necessária" mesmo quando a versão exata existe de verdade no
  // catálogo, só que sob outro modelo empatado (era exatamente o caso do
  // Hilux: a versão real só existe sob "SW4", nunca sob "HILUX SW4", que
  // foi o modelo escolhido). Quando há empate (mesma faixa de score),
  // busca a versão em TODOS os empatados e usa o que realmente bater
  // melhor — prioriza sempre um match do ano exato (sem aproximação de
  // outro ano) sobre qualquer aproximação, mesmo que a aproximação tenha
  // score de texto maior.
  const anoModelo = Number(veiculo.ano_modelo) || null

  // Resolve a versao pro modelo de maior score primeiro (caso comum, 1 so
  // chamada na NaPista).
  const resultadoTop = await buscarMelhorVersaoParaModelo(
    supabase,
    melhorModelo.id,
    melhorMarca.id,
    anoModelo,
    textoModeloCompleto,
  )
  let versoesComScore = resultadoTop.versoesComScore
  let usouFallbackAno = resultadoTop.usouFallbackAno

  // Achado real 02/09/2026 (Volvo XC60): a NaPista pode ter um modelo
  // "gemeo" pro mesmo carro -- nome quase igual, id diferente ("XC 60" x
  // "XC60") -- um deles cobrindo só alguns anos, o outro o catálogo
  // completo. O de maior score de TEXTO pode não ser o que tem a versão
  // certa pro ano do veículo. Antes, só testava os outros candidatos do
  // top-3 quando o score de texto empatava de perto (regra criada pro caso
  // Hilux/HILUX SW4/SW4, 26/08/2026) -- não pegava esse caso, porque
  // "XC 60" bateu 1,00 e "XC60" só 0,40, longe de empate. Agora testa os
  // outros candidatos sempre que o principal já falhou -- sem versão do
  // ano exato, sem versão nenhuma, OU (achado real testando o SYI6C55,
  // 02/09/2026) com versão do ano certo mas nenhuma bate bem com o nome
  // real (o catálogo antigo "XC 60" tem só T8 Inscription/R-Design pro
  // ano 2024, nenhum "Ultimate" -- fallback de ano nunca disparava porque
  // o ano batia, só o nome que não). Só gasta a chamada extra na NaPista
  // quando o principal não resolveu bem, não em toda sincronização.
  const scoreVersaoTop = versoesComScore[0]?.score ?? 0
  if (
    (usouFallbackAno || versoesComScore.length === 0 || scoreVersaoTop < LIMIAR_CONFIANCA) &&
    candidatosModelo.length > 1
  ) {
    let melhorResultado = { modelo: melhorModelo, versoesComScore, usouFallbackAno }
    for (const candidato of candidatosModelo) {
      if (candidato.id === melhorModelo.id) continue
      const resultado = await buscarMelhorVersaoParaModelo(
        supabase,
        candidato.id,
        melhorMarca.id,
        anoModelo,
        textoModeloCompleto,
      )
      const scoreAtual = resultado.versoesComScore[0]?.score ?? 0
      const scoreMelhorAtual = melhorResultado.versoesComScore[0]?.score ?? -1
      const prefereAtual =
        (!resultado.usouFallbackAno && melhorResultado.usouFallbackAno) ||
        (resultado.usouFallbackAno === melhorResultado.usouFallbackAno &&
          scoreAtual > scoreMelhorAtual)
      if (prefereAtual) {
        melhorResultado = {
          modelo: candidato,
          versoesComScore: resultado.versoesComScore,
          usouFallbackAno: resultado.usouFallbackAno,
        }
      }
    }
    melhorModelo = melhorResultado.modelo
    versoesComScore = melhorResultado.versoesComScore
    usouFallbackAno = melhorResultado.usouFallbackAno
  }

  const melhorVersao = versoesComScore[0]
  const confiancaVersao = melhorVersao?.score ?? 0
  // Fallback de ano nunca confirma sozinho (é aproximação de outro ano) —
  // sempre exige escolha manual, mesmo com score alto.
  const candidatosVersao = versoesComScore.slice(0, 5)

  if (!melhorVersao || confiancaVersao < LIMIAR_CONFIANCA || usouFallbackAno) {
    const semNenhumaVersaoCadastrada = versoesComScore.length === 0
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: semNenhumaVersaoCadastrada
        ? `NaPista não tem nenhuma versão cadastrada pro modelo "${melhorModelo.id}" (nenhum ano) — não há como mapear até o catálogo deles ser atualizado.`
        : usouFallbackAno
          ? `NaPista não tem versão cadastrada pro ano ${anoModelo} — mostrando aproximações de outros anos pra escolha manual (nenhuma foi confirmada automaticamente).`
          : `Versão para "${textoModeloCompleto}" sem correspondência confiável`,
      napista_marca_id: melhorMarca.id,
      napista_modelo_id: melhorModelo.id,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      confianca_versao: confiancaVersao,
      candidatos_modelo: candidatosModelo,
      candidatos_versao: candidatosVersao,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'versao' }
  }

  // 4) COR / CÂMBIO / COMBUSTÍVEL - match exato contra os enums fixos do
  // NaPista (napista_atributos.dados), populados por napista-sync-catalogo.
  const { data: atributosRow } = await supabase
    .from('napista_atributos')
    .select('dados')
    .eq('id', 'catalogo')
    .maybeSingle()
  const atributos = atributosRow?.dados || {}

  const codigoCor = matchAtributoNapista(atributos.colors?.items, veiculo.cor)
  const codigoCambio = matchAtributoNapista(atributos.transmissionTypes?.items, veiculo.cambio)
  const codigoCombustivel = matchAtributoNapista(atributos.fuelTypes?.items, veiculo.combustivel)

  const faltando = [
    !codigoCor && `cor ("${veiculo.cor ?? ''}")`,
    !codigoCambio && `câmbio ("${veiculo.cambio ?? ''}")`,
    !codigoCombustivel && `combustível ("${veiculo.combustivel ?? ''}")`,
  ].filter(Boolean)

  if (faltando.length > 0) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Sem correspondência exata no catálogo NaPista para: ${faltando.join(', ')}. Rode a sincronização de atributos (napista-sync-catalogo, action: sync_atributos) ou ajuste o texto no veículo.`,
      napista_marca_id: melhorMarca.id,
      napista_modelo_id: melhorModelo.id,
      napista_version_id: melhorVersao.id,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      confianca_versao: confiancaVersao,
      candidatos_modelo: candidatosModelo,
      candidatos_versao: candidatosVersao,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'catalogo_napista' }
  }

  // Tudo com confiança suficiente - mapeamento automático
  await salvarPendencia(supabase, veiculo_id, {
    status_sincronizacao: 'mapeado',
    napista_marca_id: melhorMarca.id,
    napista_modelo_id: melhorModelo.id,
    napista_version_id: melhorVersao.id,
    codigo_cor: codigoCor,
    codigo_cambio: codigoCambio,
    codigo_combustivel: codigoCombustivel,
    confianca_marca: confiancaMarca,
    confianca_modelo: confiancaModelo,
    confianca_versao: confiancaVersao,
    erro_msg: null,
  })

  return { success: true, status: 'mapeado' }
}

/** Corpo de napista-confirmar-mapeamento. */
export async function confirmarMapeamentoNapista(
  supabase: any,
  entrada: { veiculo_id: string; napista_modelo_id?: string; napista_version_id?: string },
): Promise<Record<string, any>> {
  const { veiculo_id, napista_modelo_id, napista_version_id } = entrada
  if (!veiculo_id) throw new Error('veiculo_id obrigatorio')

  const { data: mapeamento } = await supabase
    .from('napista_mapeamento_veiculos')
    .select(
      'id, napista_marca_id, napista_modelo_id, codigo_cor, codigo_cambio, codigo_combustivel',
    )
    .eq('veiculo_id', veiculo_id)
    .maybeSingle()

  if (!mapeamento)
    throw new ErroMapeamento(
      'nao_encontrado',
      'Nenhum mapeamento pendente encontrado para esse veiculo',
    )

  const updateFields: Record<string, any> = {
    confirmado_manualmente: true,
  }
  if (napista_modelo_id) updateFields.napista_modelo_id = napista_modelo_id
  if (napista_version_id) updateFields.napista_version_id = napista_version_id

  // Se cor/câmbio/combustível ainda não foram resolvidos (pendência era de
  // marca/modelo/versão, então essa etapa nunca rodou), tenta agora.
  let codigoCor = mapeamento.codigo_cor
  let codigoCambio = mapeamento.codigo_cambio
  let codigoCombustivel = mapeamento.codigo_combustivel
  if (!codigoCor || !codigoCambio || !codigoCombustivel) {
    const [{ data: veiculo }, { data: atributosRow }] = await Promise.all([
      supabase.from('veiculos').select('cor, cambio, combustivel').eq('id', veiculo_id).single(),
      supabase.from('napista_atributos').select('dados').eq('id', 'catalogo').maybeSingle(),
    ])
    const atributos = atributosRow?.dados || {}
    codigoCor = codigoCor || matchAtributoNapista(atributos.colors?.items, veiculo?.cor)
    codigoCambio =
      codigoCambio || matchAtributoNapista(atributos.transmissionTypes?.items, veiculo?.cambio)
    codigoCombustivel =
      codigoCombustivel || matchAtributoNapista(atributos.fuelTypes?.items, veiculo?.combustivel)
    updateFields.codigo_cor = codigoCor
    updateFields.codigo_cambio = codigoCambio
    updateFields.codigo_combustivel = codigoCombustivel
  }

  const faltando = [
    !codigoCor && 'cor',
    !codigoCambio && 'câmbio',
    !codigoCombustivel && 'combustível',
  ].filter(Boolean)
  if (faltando.length > 0) {
    updateFields.status_sincronizacao = 'revisao_necessaria'
    updateFields.erro_msg = `Modelo/versão confirmados, mas ainda falta no catálogo NaPista: ${faltando.join(', ')}. Rode a sincronização de atributos ou ajuste o texto no veículo.`
  } else {
    updateFields.status_sincronizacao = 'mapeado'
    updateFields.erro_msg = null
  }

  await supabase.from('napista_mapeamento_veiculos').update(updateFields).eq('id', mapeamento.id)

  if (updateFields.status_sincronizacao === 'revisao_necessaria') {
    return { success: true, status: 'revisao_necessaria', motivo: 'catalogo_napista' }
  }

  const [{ count: napistaPendente }, { count: wmPendente }] = await Promise.all([
    supabase
      .from('napista_mapeamento_veiculos')
      .select('id', { count: 'exact', head: true })
      .eq('veiculo_id', veiculo_id)
      .eq('status_sincronizacao', 'revisao_necessaria'),
    supabase
      .from('wm_mapeamento_veiculos')
      .select('id', { count: 'exact', head: true })
      .eq('veiculo_id', veiculo_id)
      .eq('status_sincronizacao', 'revisao_necessaria'),
  ])

  if (!napistaPendente && !wmPendente) {
    await supabase.from('veiculos').update({ requires_review: false }).eq('id', veiculo_id)
  }

  return { success: true, status: 'mapeado' }
}
