import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { gerarPdfDocumento } from '../_shared/pdf-generator.ts'
import { gerarPdfTermo } from './pdf-termos.ts'
import { isFuncionarioAtivoOuInterno } from '../_shared/funcionario-auth.ts'

interface RequestBody {
  veiculo_id?: string
  document_type?: string
  proprietario_nome?: string
  proprietario_email?: string
  proprietario_cpf?: string
  proprietario_telefone?: string
  proprietario_rg?: string
  proprietario_endereco?: string
  contrato_id?: string
  numero_contrato?: string
  // Campos preenchidos na tela para os termos de entrada/entrega (check-list etc.).
  campos?: Record<string, unknown>
  // Modo ensaio (18/12/2026): só para termos. Gera o PDF com dados fictícios fixos,
  // sem ler veículo, sem gravar no bucket e sem criar linha em contratos_consignacao.
  ensaio?: boolean
}

// Só estes campos livres entram no documento (o resto do body é ignorado).
const CAMPOS_PERMITIDOS = [
  'km_atual',
  'nivel_combustivel',
  'checklist',
  'avarias',
  'itens_entregues',
  'observacoes',
  'motivo_entrega',
] as const

const TERMOS = ['termo_entrada', 'termo_entrega']

const REPRESENTANTE_LGA = 'Luiz Fernando Rodrigues de Araújo, sócio administrador'

function limparCampos(campos: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!campos || typeof campos !== 'object') return out
  for (const k of CAMPOS_PERMITIDOS) {
    const v = campos[k]
    if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, 4000)
  }
  return out
}

function montarEndereco(v: Record<string, any>): string {
  const rua = [v.proprietario_logradouro, v.proprietario_numero].filter(Boolean).join(', ')
  const partes = [
    rua,
    v.proprietario_complemento,
    v.proprietario_bairro,
    [v.proprietario_cidade, v.proprietario_estado].filter(Boolean).join('/'),
    v.proprietario_cep ? `CEP ${v.proprietario_cep}` : '',
  ].filter((p) => p && String(p).trim())
  return partes.join(', ')
}

function dataHoraBrasilia(): string {
  return new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatCurrency(value: number | null | undefined): string {
  if (!value || isNaN(value)) return 'R$ 0,00'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

function replaceMarkers(content: string, data: Record<string, string>): string {
  return content.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    return data[key] !== undefined ? data[key] : ''
  })
}

// Dados 100% fictícios do modo ensaio (nenhum cliente nem carro real).
const DADOS_ENSAIO: Record<string, string> = {
  proprietario_nome: 'CLIENTE EXEMPLO (FICTÍCIO)',
  proprietario_cpf: '000.000.000-00',
  proprietario_email: 'exemplo@exemplo.com',
  proprietario_telefone: '(00) 00000-0000',
  proprietario_rg: 'MG-00.000.000',
  proprietario_estado_civil: '',
  proprietario_endereco: 'Rua Exemplo, 0, Bairro Exemplo, Cidade/UF, CEP 00000-000',
  versao: 'VERSÃO EXEMPLO',
  veiculo_modelo: 'MODELO EXEMPLO',
  veiculo_id: '',
  marca: 'MARCA EXEMPLO',
  placa: 'AAA-0A00',
  chassi: '00000000000000000',
  renavam: '00000000000',
  ano_fabricacao: '2020',
  ano_modelo: '2021',
  preco_venda: 'R$ 0,00',
  cor: 'Cor exemplo',
  combustivel: 'Flex',
  cambio: 'Manual',
  quilometragem: '0',
}

const DOC_NAMES: Record<string, string> = {
  consignacao: 'Contrato de Consignação',
  compra: 'Contrato de Compra',
  venda: 'Contrato de Venda',
  termo_entrega: 'Termo de Entrega do Veículo',
  termo_entrada: 'Termo de Entrada e Check-list do Veículo',
}

// Reescrito em 18/08/2026 — achado durante a Documentação de API: a versão
// anterior não gerava PDF nenhum, só devolvia HTML pro navegador imprimir
// (sem upload, sem URL permanente). Isso é por que a assinatura eletrônica
// via Autentique nunca funcionou de ponta a ponta — precisa de uma URL de
// PDF real pra mandar pra lá. Agora segue o mesmo padrão real de
// gerar-pdf-proposta/gerar-pdf-avaliacao (jsPDF + upload) e cria/atualiza
// um registro em contratos_consignacao (ampliada com tipo_documento pra
// cobrir venda/compra/termo_entrega, não só consignação).
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // Segurança (18/12/2026): só funcionário ativo logado (ou chamada interna).
  // Antes, qualquer um com a chave pública do site gerava documento com dados do proprietário.
  if (!(await isFuncionarioAtivoOuInterno(req))) {
    return new Response(JSON.stringify({ success: false, error: 'Não autorizado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Configuração do servidor incompleta' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    const supabase = createClient(supabaseUrl, supabaseKey)

    let body: RequestBody
    try {
      body = await req.json()
    } catch {
      return new Response(
        JSON.stringify({ error: 'Corpo da requisição inválido. JSON esperado.' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }

    const docTypeEnsaio = body.document_type || ''
    if (body.ensaio === true) {
      if (!TERMOS.includes(docTypeEnsaio)) {
        return new Response(
          JSON.stringify({ error: 'O modo ensaio só vale para termo de entrada ou de entrega.' }),
          { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
        )
      }
      const { data: tpl } = await supabase
        .from('document_templates')
        .select('content')
        .eq('document_type', docTypeEnsaio)
        .maybeSingle()
      if (!tpl?.content) {
        return new Response(JSON.stringify({ error: 'Modelo do termo não encontrado.' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }
      const dados: Record<string, string> = {
        ...DADOS_ENSAIO,
        data_entrega: new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        numero_documento: 'ENSAIO (sem valor)',
        data_hora: dataHoraBrasilia(),
        representante_loja: REPRESENTANTE_LGA,
        km_atual: '0',
        nivel_combustivel: 'não informado',
        checklist: 'não preenchido',
        avarias: 'nenhuma anotada',
        itens_entregues: 'não informado',
        observacoes: '-',
        motivo_entrega: 'não informado',
        ...limparCampos(body.campos),
      }
      const bytes = gerarPdfTermo(
        `${DOC_NAMES[docTypeEnsaio]} (ENSAIO)`,
        replaceMarkers(tpl.content, dados),
        docTypeEnsaio === 'termo_entrada' ? 'Proprietário (consignante)' : 'Recebedor',
        'LGA Comércio de Veículos (Carro e Cia)',
      )
      let bin = ''
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
      return new Response(
        JSON.stringify({
          success: true,
          ensaio: true,
          document_type: docTypeEnsaio,
          pdf_base64: btoa(bin),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }

    if (!body.veiculo_id && !body.proprietario_nome) {
      return new Response(
        JSON.stringify({ error: 'veiculo_id ou proprietario_nome é obrigatório' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }

    const docType = body.document_type || 'consignacao'
    if (!DOC_NAMES[docType]) {
      return new Response(JSON.stringify({ error: `document_type inválido: ${docType}` }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }
    const docName = DOC_NAMES[docType]

    let vehicleData: Record<string, any> = {}

    if (body.veiculo_id) {
      const { data: veiculo, error: veiculoError } = await supabase
        .from('veiculos')
        .select('*')
        .eq('id', body.veiculo_id)
        .single()

      if (veiculoError || !veiculo) {
        return new Response(JSON.stringify({ error: 'Veículo não encontrado' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        })
      }

      vehicleData = {
        proprietario_nome: body.proprietario_nome || veiculo.proprietario_nome || '',
        proprietario_cpf: body.proprietario_cpf || veiculo.proprietario_cpf || '',
        proprietario_email: body.proprietario_email || veiculo.proprietario_email || '',
        proprietario_telefone: body.proprietario_telefone || veiculo.proprietario_telefone || '',
        proprietario_rg:
          typeof body.proprietario_rg === 'string'
            ? body.proprietario_rg.slice(0, 40)
            : veiculo.proprietario_rg || '',
        proprietario_estado_civil: veiculo.proprietario_estado_civil || '',
        proprietario_endereco:
          typeof body.proprietario_endereco === 'string'
            ? body.proprietario_endereco.slice(0, 300)
            : montarEndereco(veiculo),
        versao: veiculo.versao || '',
        veiculo_modelo: veiculo.modelo || '',
        veiculo_id: veiculo.id || '',
        marca: veiculo.marca || '',
        placa: veiculo.placa || '',
        chassi: veiculo.chassi || '',
        renavam: veiculo.renavam || '',
        ano_fabricacao: String(veiculo.ano_fabricacao || ''),
        ano_modelo: String(veiculo.ano_modelo || ''),
        preco_venda: formatCurrency(veiculo.preco_venda),
        cor: veiculo.cor || '',
        combustivel: veiculo.combustivel || '',
        cambio: veiculo.cambio || '',
        quilometragem: veiculo.quilometragem ? veiculo.quilometragem.toLocaleString('pt-BR') : '0',
        data_entrega: new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      }
    } else {
      vehicleData = {
        proprietario_nome: body.proprietario_nome || '',
        proprietario_cpf: body.proprietario_cpf || '',
        proprietario_email: body.proprietario_email || '',
        proprietario_telefone: body.proprietario_telefone || '',
        data_entrega: new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      }
    }

    let templateContent = ''
    try {
      const { data: template } = await supabase
        .from('document_templates')
        .select('content')
        .eq('document_type', docType)
        .single()
      templateContent = template?.content || ''
    } catch {
      templateContent = ''
    }

    if (!templateContent) {
      templateContent = `${docName}\n\nProprietário: {{proprietario_nome}}\nCPF: {{proprietario_cpf}}\n\nVeículo: {{marca}} {{veiculo_modelo}}\nPlaca: {{placa}}\nAno: {{ano_fabricacao}}/{{ano_modelo}}\nValor: {{preco_venda}}`
    }

    // Número do contrato: usa o informado, ou o de um contrato existente
    // (regeneração), ou gera um novo sequencial simples.
    let numeroContrato = body.numero_contrato
    if (!numeroContrato && body.contrato_id) {
      const { data: existente } = await supabase
        .from('contratos_consignacao')
        .select('numero_contrato')
        .eq('id', body.contrato_id)
        .maybeSingle()
      numeroContrato = existente?.numero_contrato || undefined
    }
    if (!numeroContrato) {
      const { count } = await supabase
        .from('contratos_consignacao')
        .select('*', { count: 'exact', head: true })
      numeroContrato = `CTR-${(count || 0) + 1}`
    }

    // Termos: nome, CPF, RG e endereço vêm da tela (já preenchidos com o dono
    // do carro do estoque). Na entrega por venda a equipe troca pelos dados do
    // comprador; por isso RG e endereço enviados pela tela valem mais que os
    // do cadastro, mesmo vazios.
    const isTermo = TERMOS.includes(docType)
    const campos = limparCampos(body.campos)
    if (isTermo && !body.veiculo_id) {
      return new Response(
        JSON.stringify({ error: 'Escolha o veículo do estoque para gerar o termo.' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }
    const dadosDocumento: Record<string, string> = {
      ...vehicleData,
      numero_documento: numeroContrato,
      data_hora: dataHoraBrasilia(),
      representante_loja: REPRESENTANTE_LGA,
      km_atual: vehicleData.quilometragem || '',
      nivel_combustivel: 'não informado',
      checklist: 'não preenchido',
      avarias: 'nenhuma anotada',
      itens_entregues: 'não informado',
      observacoes: '-',
      motivo_entrega: 'não informado',
      ...campos,
    }

    const renderedContent = replaceMarkers(templateContent, dadosDocumento)
    const pdfBytes = isTermo
      ? gerarPdfTermo(
          docName,
          renderedContent,
          docType === 'termo_entrada' ? 'Proprietário (consignante)' : 'Recebedor',
          'LGA Comércio de Veículos (Carro e Cia)',
        )
      : gerarPdfDocumento(docName, renderedContent)

    const filePath = `contratos/pdf/${docType}_${numeroContrato}_${Date.now()}.pdf`
    const { error: uploadError } = await supabase.storage
      .from('contratos-consignacao')
      .upload(filePath, pdfBytes, { contentType: 'application/pdf', upsert: true })

    if (uploadError) {
      return new Response(JSON.stringify({ error: uploadError.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      })
    }

    // O bucket contratos-consignacao é privado (tem CPF/telefone de cliente,
    // diferente do propostas-geradas que é público) — grava o CAMINHO no
    // banco, não uma URL pública. AssinaturaDialog.tsx já sabe gerar uma URL
    // assinada temporária a partir do caminho na hora de enviar pra
    // assinatura, então isso não quebra nada — só evita expor o PDF
    // permanentemente sem controle.
    const { data: signedUrlData } = await supabase.storage
      .from('contratos-consignacao')
      .createSignedUrl(filePath, 3600)

    const contratoRow = {
      veiculo_id: body.veiculo_id || null,
      tipo_documento: docType,
      proprietario_nome: vehicleData.proprietario_nome || null,
      proprietario_email: vehicleData.proprietario_email || null,
      proprietario_cpf: vehicleData.proprietario_cpf || null,
      proprietario_telefone: vehicleData.proprietario_telefone || null,
      numero_contrato: numeroContrato,
      pdf_url: filePath,
    }

    let contratoId = body.contrato_id
    if (contratoId) {
      const { error: updateError } = await supabase
        .from('contratos_consignacao')
        .update(contratoRow)
        .eq('id', contratoId)
      if (updateError) throw updateError
    } else {
      const { data: novoContrato, error: insertError } = await supabase
        .from('contratos_consignacao')
        .insert(contratoRow)
        .select('id')
        .single()
      if (insertError) throw insertError
      contratoId = novoContrato.id
    }

    return new Response(
      JSON.stringify({
        success: true,
        contrato_id: contratoId,
        url: signedUrlData?.signedUrl || null,
        document_type: docType,
        document_name: docName,
        numero_contrato: numeroContrato,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
    )
  } catch (error) {
    console.error('Erro ao gerar documento:', error)
    return new Response(
      JSON.stringify({
        error: 'Erro interno ao gerar documento',
        details: error instanceof Error ? error.message : String(error),
      }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
    )
  }
})
