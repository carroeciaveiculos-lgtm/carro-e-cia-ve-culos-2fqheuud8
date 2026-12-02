import { buildAuthXML, callSOAP, type WMCredentials } from './wm-soap.ts'
import { matchCatalogoExato } from './wm-catalogo-match.ts'
import { comModalidade, obterCodigoModalidadeBasico } from './wm-modalidade.ts'
import {
  extrairVersoes,
  filtrarPorAno,
  rotuloAnos,
  versaoValeParaAno,
  type VersaoWM,
} from './wm-versoes.ts'
import { ErroMapeamento } from './erro-mapeamento.ts'

// Mapeamento de catálogo Webmotors. Miolo de wm-mapear-veiculo e
// wm-confirmar-mapeamento (painel logado), movido para cá em 01/12/2026 para a
// nina-estoque usar o mesmo código. As funções devolvem o mesmo corpo de
// resposta que as portas antigas devolviam; erro continua sendo `throw`.

const WM_ESTOQUE_NAMESPACE = 'www.webmotors.com.br/wsEstoqueRevendedorWebMotors'

// Modalidade (plano) padrão: ver _shared/wm-modalidade.ts. Antes só o caminho 100% automático gravava
// a modalidade; os ramos de revisão não, e o veículo travava depois da confirmação manual.

// Limiar de confianca (0 a 1). Abaixo disso, vai para revisao humana.
// Ponto de partida razoavel para trigram similarity em nomes curtos de veiculo;
// deve ser calibrado com dados reais de uso.
const LIMIAR_CONFIANCA = 0.35

async function autenticar(): Promise<string> {
  const creds: WMCredentials = {
    email: Deno.env.get('WM_EMAIL') || '',
    senha: Deno.env.get('WM_SENHA') || '',
    cnpj: Deno.env.get('WM_CNPJ') || '',
  }
  const result = await callSOAP(buildAuthXML(creds), 'autenticar')
  if (!result.success || !result.hashAutenticacao) {
    throw new Error(result.error || 'Falha na autenticação Webmotors')
  }
  return result.hashAutenticacao
}

/** Corpo de wm-mapear-veiculo. `force` = botão "Remapear". */
export async function mapearVeiculoWebmotors(
  supabase: any,
  veiculo_id: string,
  force?: boolean,
): Promise<Record<string, any>> {
  if (!veiculo_id) throw new Error('veiculo_id obrigatorio')

  const { data: veiculo, error: veiculoErr } = await supabase
    .from('veiculos')
    .select('id, marca, modelo, versao, combustivel, cor, cambio, ano_modelo, lugares')
    .eq('id', veiculo_id)
    .single()
  if (veiculoErr || !veiculo) throw new Error('Veiculo nao encontrado')

  // Respeita exclusão manual permanente (20/08/2026, pedido da Adriana —
  // ex.: veículo que ela decidiu não anunciar na Webmotors mesmo estando
  // disponível). Sem esse guard, salvar o veículo de novo no admin
  // ("Validar e Salvar" chama esta function) reavaliaria o mapeamento do
  // zero e podia trazer o veículo de volta pra fila de revisão.
  // Achado real 26/08/2026 (mesmo bug do NaPista, Fit LX): um veículo já
  // "mapeado" (automático OU confirmado manualmente em
  // wm-confirmar-mapeamento) sendo salvo de novo por qualquer outro
  // motivo reavaliava a versão do zero e podia derrubar uma confirmação
  // manual já feita. Mapeia só na primeira vez — só roda de novo se
  // pedido explicitamente (botão "Remapear", force:true).
  const { data: mapeamentoExistente } = await supabase
    .from('wm_mapeamento_veiculos')
    .select('status_sincronizacao')
    .eq('veiculo_id', veiculo_id)
    .maybeSingle()
  if (!force && mapeamentoExistente?.status_sincronizacao === 'excluido_manualmente') {
    return { success: true, status: 'excluido_manualmente', skipped: true }
  }
  if (!force && mapeamentoExistente?.status_sincronizacao === 'mapeado') {
    return { success: true, status: 'mapeado', skipped: true }
  }

  const textoModeloCompleto = [veiculo.modelo, veiculo.versao].filter(Boolean).join(' ')

  // 1) MARCA - trigram match contra wm_marcas
  const { data: marcaMatches } = await supabase.rpc('match_wm_marca', {
    texto_busca: veiculo.marca || '',
  })
  const melhorMarca = marcaMatches?.[0]
  const confiancaMarca = melhorMarca?.score ?? 0

  if (!melhorMarca || confiancaMarca < LIMIAR_CONFIANCA) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Marca "${veiculo.marca}" sem correspondencia confiavel no catalogo Webmotors`,
      confianca_marca: confiancaMarca,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'marca' }
  }

  // 2) MODELO - trigram match contra wm_modelos filtrado pela marca encontrada
  const { data: modeloMatches } = await supabase.rpc('match_wm_modelo', {
    texto_busca: textoModeloCompleto,
    p_codigo_marca_wm: melhorMarca.codigo_wm,
  })
  const melhorModelo = modeloMatches?.[0]
  const confiancaModelo = melhorModelo?.score ?? 0
  const candidatosModelo = (modeloMatches || []).slice(0, 3)

  if (!melhorModelo || confiancaModelo < LIMIAR_CONFIANCA) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Modelo "${textoModeloCompleto}" sem correspondencia confiavel`,
      codigo_marca_wm: melhorMarca.codigo_wm,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      candidatos_modelo: candidatosModelo,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'modelo' }
  }

  // 3) VERSAO - verifica cache; se vazio (ou se nenhuma linha tem os anos válidos ainda), busca ao vivo na Webmotors
  const { data: versoesCache } = await supabase
    .from('wm_versoes')
    .select('codigo_wm, nome_wm, anos_modelo')
    .eq('codigo_modelo_wm', melhorModelo.codigo_wm)

  let versoes: VersaoWM[] = (versoesCache || []) as VersaoWM[]
  // Cache antigo não tem anos_modelo (coluna criada em 06/10/2026): sem eles não dá para filtrar por ano, e a
  // versão errada passava (ix35 2018 caiu numa versão que só vale 2016 -> 43|41,43|37).
  const semAnos =
    versoes.length > 0 && versoes.every((v) => !v.anos_modelo || v.anos_modelo.length === 0)
  if (versoes.length === 0 || semAnos) {
    try {
      const hash = await autenticar()
      // O ObterVersao exige o intervalo de atualização além do pCodigoModelo —
      // indicado pelo suporte da Webmotors (Gabriel, 08/2026). Até aqui essa
      // chamada mandava só o código do modelo. A data final é calculada na hora,
      // e não fixada no 2026-05-01 do exemplo dele, senão versões lançadas depois
      // dessa data parariam de aparecer conforme o código envelhecesse.
      const dataFimAtualizacao = new Date().toISOString().slice(0, 10)
      const obterVersaoXml = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <ObterVersao xmlns="${WM_ESTOQUE_NAMESPACE}">
      <pHashAutenticacao>${hash}</pHashAutenticacao>
      <pCodigoModelo>${melhorModelo.codigo_wm}</pCodigoModelo>
      <pDataInicioAtualizacao>2010-01-01</pDataInicioAtualizacao>
      <pDataFimAtualizacao>${dataFimAtualizacao}</pDataFimAtualizacao>
    </ObterVersao>
  </soap:Body>
</soap:Envelope>`
      const versaoResult = await callSOAP(obterVersaoXml, 'ObterVersao', hash)
      if (!versaoResult.success) {
        throw new Error(versaoResult.error || 'Falha ao obter versões da Webmotors')
      }
      // A tag do item é <Versao>, NÃO <VersaoWM> (verificado no XML real em 10/08/2026: 21 ocorrências de
      // <Versao>, zero de <VersaoWM>). Com 'VersaoWM' o parser não achava nada e a falha era silenciosa.
      // extrairVersoes lê também os anos válidos (<AnoModeloWM><AnoModelo>).
      const itens = extrairVersoes(versaoResult.raw || '')
      if (itens.length > 0) {
        const jaTem = new Map(versoes.map((v) => [v.codigo_wm, v]))
        const novas = itens.filter((v) => !jaTem.has(v.codigo_wm))
        if (novas.length > 0) {
          await supabase.from('wm_versoes').insert(
            novas.map((v) => ({
              codigo_modelo_wm: melhorModelo.codigo_wm,
              nome_crm: v.nome_wm || `Versao_${v.codigo_wm}`,
              nome_wm: v.nome_wm,
              codigo_wm: v.codigo_wm,
              anos_modelo: v.anos_modelo.length ? v.anos_modelo : null,
            })),
          )
        }
        for (const v of itens) {
          if (jaTem.has(v.codigo_wm) && v.anos_modelo.length > 0) {
            await supabase
              .from('wm_versoes')
              .update({ anos_modelo: v.anos_modelo })
              .eq('codigo_wm', v.codigo_wm)
          }
        }
        versoes = itens.map((v) => ({
          codigo_wm: v.codigo_wm,
          nome_wm: v.nome_wm,
          anos_modelo: v.anos_modelo.length ? v.anos_modelo : null,
        }))
      }
    } catch (e) {
      // Com cache (só sem os anos) segue sem filtrar; sem cache nenhum não há como mapear: mantém o erro de antes
      if (versoes.length === 0) throw e
    }
  }

  // Só entram no match as versões que valem para o ano do veículo (ano desconhecido nunca bloqueia)
  const { validas: validasAno, descartadas } = filtrarPorAno(versoes, veiculo.ano_modelo)

  // Lugares (26/11/2026, docs/cadastro-busca-fipe.md, Parte 2). Caso real: duas SW4 de 7 lugares
  // foram mapeadas na versão de 5 (a FIPE não separa a SW4 por lugares, a placa nem sempre diz).
  // Só age quando o modelo tem versões de 7 E de outra lotação válidas no ano; senão segue como antes.
  const seteLugares = validasAno.filter((v) => textoIndicaSeteLugares(v.nome_wm))
  const outrasLotacoes = validasAno.filter((v) => !textoIndicaSeteLugares(v.nome_wm))
  let validas = validasAno
  if (seteLugares.length > 0 && outrasLotacoes.length > 0) {
    if (veiculo.lugares === 7) {
      validas = seteLugares
    } else if (veiculo.lugares) {
      validas = outrasLotacoes
    } else {
      await salvarPendencia(supabase, veiculo_id, {
        status_sincronizacao: 'revisao_necessaria',
        erro_msg:
          'Informe o número de lugares no cadastro: este modelo tem versões de 5 e de 7 lugares na Webmotors.',
        codigo_marca_wm: melhorMarca.codigo_wm,
        codigo_modelo_wm: melhorModelo.codigo_wm,
        confianca_marca: confiancaMarca,
        confianca_modelo: confiancaModelo,
        candidatos_modelo: candidatosModelo,
        candidatos_versao: validasAno
          .map((v) => ({ ...v, score: similaridade(textoModeloCompleto, v.nome_wm || '') }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 5),
      })
      return { success: true, status: 'revisao_necessaria', motivo: 'lugares' }
    }
  }

  // Match aproximado em memoria (poucas versoes por modelo, nao precisa de SQL)
  const pontuar = (lista: VersaoWM[]) =>
    lista
      .map((v) => ({
        codigo_wm: v.codigo_wm,
        nome_wm: v.nome_wm,
        anos_modelo: v.anos_modelo,
        score: similaridade(textoModeloCompleto, v.nome_wm || ''),
      }))
      .sort((a, b) => b.score - a.score)
  const versoesComScore = pontuar(validas)

  const melhorVersao = versoesComScore[0]
  const confiancaVersao = melhorVersao?.score ?? 0
  const candidatosVersao = (versoesComScore.length ? versoesComScore : pontuar(descartadas)).slice(
    0,
    3,
  )

  // Nenhuma versão do catálogo vale para o ano: revisão humana com a explicação (e não escolher à força uma errada)
  if (!melhorVersao && descartadas.length > 0) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Nenhuma versão do catálogo Webmotors vale para o ano ${veiculo.ano_modelo} (modelo ${melhorModelo.codigo_wm}). Anos aceitos: ${rotuloAnos(
        [...new Set(descartadas.flatMap((v) => v.anos_modelo || []))].sort((a, b) => a - b),
      )}.`,
      codigo_marca_wm: melhorMarca.codigo_wm,
      codigo_modelo_wm: melhorModelo.codigo_wm,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      candidatos_modelo: candidatosModelo,
      candidatos_versao: candidatosVersao,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'versao' }
  }

  if (!melhorVersao || confiancaVersao < LIMIAR_CONFIANCA) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Versao para "${textoModeloCompleto}" sem correspondencia confiavel`,
      codigo_marca_wm: melhorMarca.codigo_wm,
      codigo_modelo_wm: melhorModelo.codigo_wm,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      confianca_versao: confiancaVersao,
      candidatos_modelo: candidatosModelo,
      candidatos_versao: candidatosVersao,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'versao' }
  }

  // 4) COR / CÂMBIO / COMBUSTÍVEL - match exato contra o catálogo (mesmas
  // tabelas que wm-sync já usa pra montar Codigo/Descricao no XML). Sem
  // esses 3 códigos o guard em wm-sync bloqueia a publicação, então trata
  // como pendência de revisão igual marca/modelo/versão, em vez de mandar
  // o veículo pra "mapeado" com códigos faltando.
  const [corMatch, cambioMatch, combustivelMatch] = await Promise.all([
    matchCatalogoExato(supabase, 'wm_cores', veiculo.cor),
    matchCatalogoExato(supabase, 'wm_cambios', veiculo.cambio),
    matchCatalogoExato(supabase, 'wm_combustiveis', veiculo.combustivel),
  ])

  const catalogosFaltando = [
    !corMatch && `cor ("${veiculo.cor ?? ''}")`,
    !cambioMatch && `câmbio ("${veiculo.cambio ?? ''}")`,
    !combustivelMatch && `combustível ("${veiculo.combustivel ?? ''}")`,
  ].filter(Boolean)

  if (catalogosFaltando.length > 0) {
    await salvarPendencia(supabase, veiculo_id, {
      status_sincronizacao: 'revisao_necessaria',
      erro_msg: `Sem correspondência exata no catálogo Webmotors para: ${catalogosFaltando.join(', ')}. Cadastre o valor equivalente em wm_cores/wm_cambios/wm_combustiveis ou ajuste o texto no veículo.`,
      codigo_marca_wm: melhorMarca.codigo_wm,
      codigo_modelo_wm: melhorModelo.codigo_wm,
      codigo_versao_wm: melhorVersao.codigo_wm,
      confianca_marca: confiancaMarca,
      confianca_modelo: confiancaModelo,
      confianca_versao: confiancaVersao,
      candidatos_modelo: candidatosModelo,
      candidatos_versao: candidatosVersao,
    })
    return { success: true, status: 'revisao_necessaria', motivo: 'catalogo_wm' }
  }

  // Tudo com confianca suficiente - mapeamento automatico
  await salvarPendencia(supabase, veiculo_id, {
    status_sincronizacao: 'mapeado',
    codigo_marca_wm: melhorMarca.codigo_wm,
    codigo_modelo_wm: melhorModelo.codigo_wm,
    codigo_versao_wm: melhorVersao.codigo_wm,
    codigo_cor_wm: corMatch!.codigo_wm,
    codigo_cambio_wm: cambioMatch!.codigo_wm,
    codigo_combustivel_wm: combustivelMatch!.codigo_wm,
    codigo_modalidade_wm: await obterCodigoModalidadeBasico(supabase),
    confianca_marca: confiancaMarca,
    confianca_modelo: confiancaModelo,
    confianca_versao: confiancaVersao,
    erro_msg: null,
  })

  return { success: true, status: 'mapeado' }
}

// Mesma regra de src/lib/lugares.ts (a function não importa de src/) — mudar nos dois lugares.
// "2.7 SRV"/"2.7L" são motor: o 7 não pode vir depois de dígito, ponto ou vírgula.
function textoIndicaSeteLugares(texto: string | null | undefined): boolean {
  return /(?<![\d.,])7\s*(?:lugares|lug\b\.?|l\b)/i.test(texto || '')
}

function similaridade(a: string, b: string): number {
  // Jaccard sobre trigramas em JS - usado só para a lista pequena de versões (já filtrada por modelo)
  const trigramas = (s: string) => {
    const t = ` ${s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')} `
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

async function salvarPendencia(supabase: any, veiculo_id: string, campos: Record<string, any>) {
  const { data: existing } = await supabase
    .from('wm_mapeamento_veiculos')
    .select('id, codigo_modalidade_wm')
    .eq('veiculo_id', veiculo_id)
    .maybeSingle()

  // Todo mapeamento (inclusive os que vão para revisão) precisa de modalidade, senão o wm-sync bloqueia
  // a publicação depois da confirmação manual. Quem já tem uma (ex.: Vip) não é sobrescrito.
  const campos2 = await comModalidade(supabase, existing, campos)

  if (existing) {
    await supabase.from('wm_mapeamento_veiculos').update(campos2).eq('id', existing.id)
  } else {
    await supabase.from('wm_mapeamento_veiculos').insert({ veiculo_id, ...campos2 })
  }

  if (campos.status_sincronizacao === 'revisao_necessaria') {
    await supabase.from('veiculos').update({ requires_review: true }).eq('id', veiculo_id)
  } else if (campos.status_sincronizacao === 'mapeado') {
    // Corrigido em 12/08/2026: só wm-confirmar-mapeamento limpava requires_review.
    // Quando o auto-match acerta de primeira (sem precisar de revisão manual),
    // o veículo ficava com requires_review=true pra sempre, mesmo mapeado.
    await supabase.from('veiculos').update({ requires_review: false }).eq('id', veiculo_id)
  }
}

/**
 * Corpo de wm-confirmar-mapeamento. `checarNapista` (só a nina-estoque usa):
 * libera requires_review apenas se também não houver pendência na NaPista. O
 * painel mantém o comportamento de antes (olha só a Webmotors).
 */
export async function confirmarMapeamentoWebmotors(
  supabase: any,
  entrada: {
    veiculo_id: string
    codigo_modelo_wm?: string
    codigo_versao_wm?: string
    forcar?: boolean
  },
  opcoes: { checarNapista?: boolean } = {},
): Promise<Record<string, any>> {
  const { veiculo_id, codigo_modelo_wm, codigo_versao_wm, forcar } = entrada
  if (!veiculo_id) throw new Error('veiculo_id obrigatorio')

  const { data: mapeamento } = await supabase
    .from('wm_mapeamento_veiculos')
    .select('id, codigo_marca_wm, codigo_modalidade_wm, ano_modelo_override_wm')
    .eq('veiculo_id', veiculo_id)
    .maybeSingle()

  if (!mapeamento)
    throw new ErroMapeamento(
      'nao_encontrado',
      'Nenhum mapeamento pendente encontrado para esse veiculo',
    )

  // Corrigido em 20/08/2026: esta function confirmava modelo/versão e já
  // marcava status_sincronizacao='mapeado', mas nunca preenchia
  // codigo_cor_wm/codigo_cambio_wm/codigo_combustivel_wm — o guard em
  // wm-sync bloqueia publicação sem esses 3 códigos, então o veículo saía
  // daqui "confirmado" e travava silenciosamente na primeira tentativa de
  // sincronizar (achado real: Honda City TCQ0B23, 5 tentativas falhas em
  // 20/08). Agora roda o mesmo match exato que wm-mapear-veiculo já usa
  // pros três campos antes de marcar como mapeado.
  const { data: veiculo } = await supabase
    .from('veiculos')
    .select('cor, cambio, combustivel, ano_modelo')
    .eq('id', veiculo_id)
    .maybeSingle()

  // Trava de 06/10/2026: a Webmotors só aceita a versão dentro dos anos que ela lista (ObterVersao). Caso real: o
  // ix35 2018 foi confirmado na versão 346376, que só vale 2016, e todo envio voltava 43|41,43|37. Recusa só quando o
  // ano da versão é CONHECIDO e não bate; sem a informação, ou com forcar=true, segue como antes.
  if (codigo_versao_wm && !forcar) {
    const { data: ver } = await supabase
      .from('wm_versoes')
      .select('nome_wm, anos_modelo')
      .eq('codigo_wm', String(codigo_versao_wm))
      .maybeSingle()
    const ano = mapeamento.ano_modelo_override_wm ?? veiculo?.ano_modelo
    if (ver && !versaoValeParaAno({ anos_modelo: ver.anos_modelo }, ano)) {
      throw new ErroMapeamento(
        'regra',
        `A versão "${ver.nome_wm}" só vale para os anos ${rotuloAnos(ver.anos_modelo)} na Webmotors, e este veículo é ${ano}. Escolha outra versão.`,
      )
    }
  }

  const [corMatch, cambioMatch, combustivelMatch] = await Promise.all([
    matchCatalogoExato(supabase, 'wm_cores', veiculo?.cor),
    matchCatalogoExato(supabase, 'wm_cambios', veiculo?.cambio),
    matchCatalogoExato(supabase, 'wm_combustiveis', veiculo?.combustivel),
  ])

  const catalogosFaltando = [
    !corMatch && `cor ("${veiculo?.cor ?? ''}")`,
    !cambioMatch && `câmbio ("${veiculo?.cambio ?? ''}")`,
    !combustivelMatch && `combustível ("${veiculo?.combustivel ?? ''}")`,
  ].filter(Boolean)

  const updateFields: Record<string, any> = {
    confirmado_manualmente: true,
  }
  if (codigo_modelo_wm) updateFields.codigo_modelo_wm = codigo_modelo_wm
  if (codigo_versao_wm) updateFields.codigo_versao_wm = codigo_versao_wm
  if (corMatch) updateFields.codigo_cor_wm = corMatch.codigo_wm
  if (cambioMatch) updateFields.codigo_cambio_wm = cambioMatch.codigo_wm
  if (combustivelMatch) updateFields.codigo_combustivel_wm = combustivelMatch.codigo_wm

  if (catalogosFaltando.length > 0) {
    updateFields.status_sincronizacao = 'revisao_necessaria'
    updateFields.erro_msg = `Modelo/versão confirmados, mas sem correspondência exata no catálogo Webmotors para: ${catalogosFaltando.join(', ')}. Cadastre o valor equivalente em wm_cores/wm_cambios/wm_combustiveis ou ajuste o texto no veículo.`
  } else {
    updateFields.status_sincronizacao = 'mapeado'
    updateFields.erro_msg = null
  }

  // Corrigido em 05/10/2026: a confirmação manual nunca gravava a modalidade (plano do anúncio). Veículo
  // que passou pela revisão ficava 'mapeado' mas o guard do wm-sync bloqueava a publicação por faltar
  // codigo_modalidade_wm (caso real: ix35 PBB9J82). Completa com a modalidade padrão se ainda não houver
  // uma; modalidade já escolhida (ex.: Vip) é preservada.
  const camposFinais = await comModalidade(supabase, mapeamento, updateFields)
  await supabase.from('wm_mapeamento_veiculos').update(camposFinais).eq('id', mapeamento.id)

  // Se não houver mais nenhuma pendência (Webmotors ou outras plataformas futuras),
  // libera o veiculo da fila de revisão.
  const { count } = await supabase
    .from('wm_mapeamento_veiculos')
    .select('id', { count: 'exact', head: true })
    .eq('veiculo_id', veiculo_id)
    .eq('status_sincronizacao', 'revisao_necessaria')

  let napistaPendente = 0
  if (opcoes.checarNapista) {
    const { count: n } = await supabase
      .from('napista_mapeamento_veiculos')
      .select('id', { count: 'exact', head: true })
      .eq('veiculo_id', veiculo_id)
      .eq('status_sincronizacao', 'revisao_necessaria')
    napistaPendente = n ?? 0
  }

  if ((!count || count === 0) && napistaPendente === 0) {
    await supabase.from('veiculos').update({ requires_review: false }).eq('id', veiculo_id)
  }

  return {
    success: true,
    status: updateFields.status_sincronizacao,
    erro_msg: updateFields.erro_msg,
  }
}
