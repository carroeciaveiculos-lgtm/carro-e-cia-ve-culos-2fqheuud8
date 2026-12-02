import { normalizarCor } from './cor-veiculo.ts'

// Consulta de placa (FIPE via ApiBrasil, com cache em veiculos_cache). Miolo da
// consultar-placa (painel logado), movido para cá em 01/12/2026 para a
// nina-estoque (ação `consultar_placa`) usar o mesmo código.
//
// Diferença entre as portas, por opção explícita:
// - painel (consultar-placa): `permitirSimulacao: true` — sem API_BRASIL_TOKEN
//   gera dados simulados e grava no cache, como sempre fez. Decisão de mudar
//   isso fica com a Adriana (01/12/2026), fora deste ajuste.
// - ponte (nina-estoque): `permitirSimulacao: false` — sem token devolve erro
//   `sem_token` e não grava nada no cache.

export type TipoErroPlaca = 'entrada' | 'sem_token' | 'nao_encontrado' | 'falha_api'

export class ErroConsultaPlaca extends Error {
  tipo: TipoErroPlaca
  constructor(tipo: TipoErroPlaca, mensagem: string) {
    super(mensagem)
    this.tipo = tipo
  }
}

export async function consultarPlaca(
  supabase: any,
  placa: string,
  opcoes: { permitirSimulacao: boolean },
): Promise<{ data: any; cached: boolean }> {
  if (!placa) {
    throw new ErroConsultaPlaca('entrada', 'Placa não informada')
  }

  const cleanPlaca = placa.replace(/[^A-Z0-9]/gi, '').toUpperCase()

  // Verificação no Cache Inteligente
  const { data: cacheData } = await supabase
    .from('veiculos_cache')
    .select('*')
    .eq('placa', cleanPlaca)
    .single()

  if (cacheData) {
    // Achado real (27/08/2026, teste ao vivo com placa TCT5A21): cache
    // antigo (de antes da Fase 3 do corte Modelo/Versão) nunca tinha
    // `versao` -- o cache-hit devolvia direto sem passar pela função de
    // corte, então Modelo continuava vindo inteiro e Versão em branco pra
    // qualquer placa já consultada antes dessa mudança. Corrige na hora
    // (e persiste), sem esperar o cache expirar.
    if (!cacheData.versao && cacheData.modelo) {
      const { data: corte } = await supabase.rpc('cortar_modelo_versao', {
        texto_modelo: cacheData.modelo,
      })
      if (corte?.[0]) {
        cacheData.modelo = corte[0].modelo
        cacheData.versao = corte[0].versao || ''
        await supabase
          .from('veiculos_cache')
          .update({ modelo: cacheData.modelo, versao: cacheData.versao })
          .eq('placa', cleanPlaca)
      }
    }
    // Cache antigo guarda a cor como veio da API ("BRANCA"): normaliza na saída.
    cacheData.cor = normalizarCor(cacheData.cor) ?? cacheData.cor
    return { data: cacheData, cached: true }
  }

  const token = Deno.env.get('API_BRASIL_TOKEN')
  let result: any = {}
  if (!token && !opcoes.permitirSimulacao) {
    throw new ErroConsultaPlaca(
      'sem_token',
      'Consulta de placa indisponível: API_BRASIL_TOKEN não configurado no servidor.',
    )
  }

  if (!token) {
    // Mock dinâmico se a loja ainda não configurou o token da API Brasil.
    const hash = cleanPlaca
      .split('')
      .reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0)

    const marcas = [
      'Fiat',
      'Volkswagen',
      'Chevrolet',
      'Ford',
      'Hyundai',
      'Toyota',
      'Honda',
      'Jeep',
      'Renault',
      'Nissan',
    ]
    const modelos: Record<string, string[]> = {
      Fiat: ['Uno Vivace', 'Argo Drive', 'Toro Freedom', 'Strada Endurance', 'Pulse Audace'],
      Volkswagen: [
        'Gol MPI',
        'Polo Track',
        'Nivus Highline',
        'T-Cross Comfortline',
        'Saveiro Trendline',
      ],
      Chevrolet: ['Onix Plus', 'Tracker Premier', 'Cruze LTZ', 'S10 High Country', 'Equinox RS'],
      Ford: ['Ka SE', 'EcoSport Titanium', 'Ranger XLT', 'Bronco Sport', 'Territory Titanium'],
      Hyundai: ['HB20 Sense', 'Creta Action', 'Tucson GLS'],
      Toyota: ['Corolla XEI', 'Hilux SRV', 'Yaris XLS', 'Corolla Cross XRE'],
      Honda: ['Civic Touring', 'HR-V EXL', 'City EX', 'Fit LX'],
      Jeep: ['Renegade Sport', 'Compass Longitude', 'Commander Overland'],
      Renault: ['Kwid Zen', 'Sandero Stepway', 'Duster Iconic', 'Captur Bose'],
      Nissan: ['Kicks Advance', 'Versa Exclusive', 'Frontier Attack'],
    }

    const marca = marcas[hash % marcas.length]
    const modeloList = modelos[marca]
    const modelo = modeloList[hash % modeloList.length]

    const anoFab = 2012 + (hash % 12)
    const anoMod = anoFab + 1

    const chassi =
      '9BW' +
      Math.random().toString(36).substring(2, 12).toUpperCase() +
      (hash % 99999).toString().padStart(5, '0')
    const renavam = (Math.random() * 100000000000).toFixed(0).padStart(11, '0')

    const precoMock = 40000 + (hash % 100) * 1000

    result = {
      placa: cleanPlaca,
      chassi: chassi,
      renavam: renavam,
      marca: marca,
      modelo: modelo,
      ano_fab: anoFab.toString(),
      ano_modelo: anoMod.toString(),
      combustivel: hash % 2 === 0 ? 'Flex' : 'Gasolina',
      combustivel_sintetico: hash % 2 === 0 ? 'Álcool/Gasolina' : 'Gasolina',
      cor: hash % 3 === 0 ? 'Prata' : hash % 2 === 0 ? 'Preto' : 'Branco',
      preco_fipe: precoMock,
      mes_referencia: 'Mês Atual',
      codigo_fipe: '001' + (hash % 999).toString().padStart(4, '0') + '-1',
      url_fipe: 'https://veiculos.fipe.org.br',
      historico_fipe: [
        { mes: '05-2024', valor: precoMock },
        { mes: '04-2024', valor: precoMock * 1.01 },
        { mes: '03-2024', valor: precoMock * 1.02 },
        { mes: '02-2024', valor: precoMock * 1.04 },
        { mes: '01-2024', valor: precoMock * 1.05 },
      ],
      categoria: 'Carro',
      categoria_sintetica: 'Automóvel Leve',
      chassi_completo: chassi,
    }

    await new Promise((resolve) => setTimeout(resolve, 800))
  } else {
    // Caso o Token exista, executa a requisição real
    const res = await fetch('https://gateway.apibrasil.io/api/v2/consulta/veiculos/credits', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        tipo: 'fipe-chassi',
        placa: cleanPlaca,
        homolog: false,
      }),
    })

    let data
    try {
      data = await res.json()
    } catch (_e) {
      throw new ErroConsultaPlaca(
        'falha_api',
        `Falha de comunicação com a API Brasil (Status: ${res.status}). Verifique o token ou tente novamente mais tarde.`,
      )
    }

    if (!res.ok || data?.error) {
      if (res.status === 401 || res.status === 403) {
        throw new ErroConsultaPlaca(
          'falha_api',
          'Token da API Brasil inválido ou expirado. Verifique as configurações de Secrets.',
        )
      }
      if (res.status === 404 || data?.message?.toLowerCase().includes('not found')) {
        throw new ErroConsultaPlaca(
          'nao_encontrado',
          'Veículo não encontrado para a placa informada.',
        )
      }
      throw new ErroConsultaPlaca(
        'falha_api',
        data?.message || data?.error || `Erro desconhecido na API Brasil (Status: ${res.status})`,
      )
    }

    let veiculoData: any = {}
    if (
      data?.data?.resultados &&
      Array.isArray(data.data.resultados) &&
      data.data.resultados.length > 0
    ) {
      veiculoData = data.data.resultados[0]
    } else if (data?.dados) {
      veiculoData = data.dados
    } else {
      veiculoData = data
    }

    result = {
      placa: cleanPlaca,
      chassi: veiculoData?.chassi || '',
      renavam: veiculoData?.renavam || '',
      marca: veiculoData?.marca || '',
      modelo: veiculoData?.modelo || '',
      ano_fab:
        veiculoData?.anoFabricacao?.toString() || veiculoData?.ano_fabricacao?.toString() || '',
      ano_modelo: veiculoData?.anoModelo?.toString() || veiculoData?.ano_modelo?.toString() || '',
      combustivel: veiculoData?.combustivel || '',
      combustivel_sintetico:
        veiculoData?.extra?.combustivel?.sintetico || veiculoData?.sintetico || '',
      // Achado real 27/08/2026: essa consulta (fipe-chassi) traz Cor pra
      // alguns veiculos e null pra outros -- nao e' bug nosso, e' a API
      // mesma que as vezes nao tem esse dado. Mantém null (em vez de '')
      // quando não vier, pra quem consome saber diferenciar "sem dado" de
      // "veio vazio de propósito" e não sobrescrever um valor já digitado
      // à mão.
      // Sempre no padrão (Preto/Branco): cor que não reconhecemos vira null
      // e a pessoa escolhe na lista do formulário.
      cor: normalizarCor(veiculoData?.cor) || null,
      preco_fipe: veiculoData?.valor || veiculoData?.preco_fipe || veiculoData?.fipe?.valor || 0,
      mes_referencia: veiculoData?.mesReferencia || '',
      codigo_fipe:
        veiculoData?.codigoFipe || veiculoData?.fipe?.codigo || veiculoData?.codigo_fipe || '',
      url_fipe: veiculoData?.url || veiculoData?.fipe?.url || '',
      // Sem histórico na resposta da API, devolve vazio. Antes preenchia 3 pontos inventados
      // (valor x 1,01 e x 1,02) que apareciam no gráfico do cadastro como se fossem FIPE real.
      historico_fipe: veiculoData?.historico || veiculoData?.fipe?.historico || [],
      categoria: veiculoData?.categoria || 'Carro',
      categoria_sintetica: veiculoData?.extra?.categoria?.descricao || veiculoData?.categoria || '',
      chassi_completo: veiculoData?.chassi || '',
    }

    // Correção de Mapeamento (Combustível vs Categoria)
    if (result.combustivel_sintetico) {
      const lowerSint = result.combustivel_sintetico.toLowerCase()
      if (
        ['carro', 'moto', 'caminhão', 'caminhao', 'utilitário', 'utilitario'].includes(lowerSint)
      ) {
        result.categoria_sintetica = result.combustivel_sintetico
        result.combustivel_sintetico = ''
      }
    }
  }

  // Fase 3 do plano de corte Modelo/Versão (MEMORY_WORK.MD): nem a API
  // Brasil nem o mock trazem um campo de versão separado -- só um Modelo
  // composto (ex: "Corolla Cross XRE"). Usa a mesma função de corte da
  // Fase 1 (com a tabela de exceções) pra já cadastrar Modelo/Versão
  // separados, em vez de deixar tudo em Modelo e Versão em branco.
  if (result.modelo) {
    const { data: corte } = await supabase.rpc('cortar_modelo_versao', {
      texto_modelo: result.modelo,
    })
    if (corte?.[0]) {
      result.modelo = corte[0].modelo
      result.versao = corte[0].versao || ''
    }
  }

  // Sincronização Automática (Upsert) no Cache
  await supabase.from('veiculos_cache').upsert({
    ...result,
    updated_at: new Date().toISOString(),
  })

  return { data: result, cached: false }
}
