import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isFuncionarioAtivoOuInterno } from '../_shared/funcionario-auth.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

function findNome(obj: any): string {
  if (obj?.nome?.conteudo?.nome) return obj.nome.conteudo.nome
  if (obj?.nome_razao_social) return obj.nome_razao_social
  if (typeof obj?.nome === 'string') return obj.nome
  if (typeof obj?.razaosocial === 'string') return obj.razaosocial

  if (!obj || typeof obj !== 'object') return ''
  for (const key of Object.keys(obj)) {
    const k = key.toLowerCase()
    if (k === 'mae' || k === 'pai') continue

    if (
      k === 'nome' ||
      k === 'nomerazaosocial' ||
      k === 'razaosocial' ||
      k === 'nome_razao_social'
    ) {
      if (typeof obj[key] === 'string' && obj[key].trim() !== '') {
        return obj[key]
      }
    }
  }
  for (const key of Object.keys(obj)) {
    const k = key.toLowerCase()
    if (k === 'mae' || k === 'pai') continue

    if (typeof obj[key] === 'object') {
      const res = findNome(obj[key])
      if (res) return res
    }
  }
  return ''
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // verify_jwt aceita a chave pública do site; quem consulta CPF precisa ser da equipe (22/12/2026).
  if (!(await isFuncionarioAtivoOuInterno(req))) {
    return new Response(JSON.stringify({ success: false, error: 'Não autorizado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const { cpf } = await req.json()

    if (!cpf) {
      throw new Error('CPF não informado')
    }

    const cleanCpf = cpf.replace(/\D/g, '')

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseKey)

    // Verificação no Cache Inteligente
    const { data: cacheData } = await supabase
      .from('clientes')
      .select('*')
      .eq('cpf', cleanCpf)
      .single()

    if (cacheData) {
      return new Response(JSON.stringify({ success: true, data: cacheData, cached: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const token = Deno.env.get('API_BRASIL_TOKEN')
    let result: any = {}

    if (!token) {
      // Mock dinâmico para ambiente sem token
      const nomes = [
        'João da Silva',
        'Maria Oliveira',
        'Pedro Santos',
        'Ana Costa',
        'Carlos Pereira',
        'Luiz Fernando Rodrigues de Araújo',
        'Roberto Carlos da Costa',
      ]
      const hash = cleanCpf
        .split('')
        .reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0)
      const nome = nomes[hash % nomes.length]

      await new Promise((resolve) => setTimeout(resolve, 600))

      result = {
        cpf: cleanCpf,
        nome: nome,
        rg: '123456789',
        data_nascimento: '15/08/1985',
        idade: '38 anos',
        sexo: hash % 2 === 0 ? 'M' : 'F',
        nome_mae: 'Mãe Silva',
        situacao_receita: 'REGULAR',
        situacao_receita_data: '2023-11-01',
        telefone: '(34) 99999-9999',
        email: 'mock@exemplo.com',
      }
    } else {
      const res = await fetch('https://gateway.apibrasil.io/api/v2/consulta/cpf/credits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cpf: cleanCpf,
          tipo: 'dados-cadastrais',
          homolog: false,
        }),
      })

      let data
      try {
        data = await res.json()
      } catch (e) {
        throw new Error(`Falha de comunicação com a API Brasil (Status: ${res.status}).`)
      }

      if (!res.ok || data?.error) {
        if (res.status === 401 || res.status === 403) {
          throw new Error('Token da API Brasil inválido ou expirado.')
        }
        throw new Error(
          data?.message || data?.error || `Erro desconhecido na API Brasil (Status: ${res.status})`,
        )
      }

      // Extração robusta conforme Acceptance Criteria
      const responseContent = data?.content || data?.conteudo || data
      const contentNome = responseContent?.nome?.conteudo || {}
      const nomeEncontrado = contentNome.nome || findNome(responseContent) || ''

      const telefonesArray = responseContent?.pesquisa_telefones?.conteudo || []
      let telefoneStr = ''
      let telefoneResidencial = ''
      let telefoneTrabalho = ''

      if (Array.isArray(telefonesArray)) {
        telefonesArray.forEach((t) => {
          const num = String(t?.telefone || t?.numero || '')
          const tipo = String(t?.tipo || t?.classificacao || '').toLowerCase()
          if (!num) return

          if (
            (tipo.includes('celular') || String(t?.prioridade).toLowerCase() === 'alta') &&
            !telefoneStr
          ) {
            telefoneStr = num
          } else if (
            (tipo.includes('fixo') || tipo.includes('residencial')) &&
            !telefoneResidencial
          ) {
            telefoneResidencial = num
          } else if (
            (tipo.includes('comercial') || tipo.includes('trabalho')) &&
            !telefoneTrabalho
          ) {
            telefoneTrabalho = num
          }
        })

        // Fallbacks
        if (!telefoneStr && telefonesArray.length > 0) {
          telefoneStr = String(
            telefonesArray[0]?.telefone || telefonesArray[0]?.numero || telefonesArray[0] || '',
          )
        }
      } else if (typeof telefonesArray === 'string') {
        telefoneStr = telefonesArray
      }

      const emailsArray = responseContent?.emails?.conteudo || []
      let emailStr = ''
      if (Array.isArray(emailsArray) && emailsArray.length > 0) {
        emailStr = typeof emailsArray[0] === 'string' ? emailsArray[0] : emailsArray[0]?.email || ''
      } else if (typeof emailsArray === 'string') {
        emailStr = emailsArray
      }

      const outrosDocs = responseContent?.outros_documentos || {}

      result = {
        cpf: cleanCpf,
        nome: nomeEncontrado,
        telefone: telefoneStr,
        telefone_residencial: telefoneResidencial,
        telefone_trabalho: telefoneTrabalho,
        email: emailStr,
        rg: outrosDocs.rg || responseContent?.rg || '',
        data_nascimento: contentNome.data_nascimento || responseContent?.data_nascimento || '',
        idade: contentNome.idade || responseContent?.idade || '',
        sexo: contentNome.sexo || responseContent?.sexo || responseContent?.genero || '',
        nome_mae: contentNome.mae || responseContent?.mae || responseContent?.nome_mae || '',
        situacao_receita:
          contentNome.situacao_receita ||
          responseContent?.situacao ||
          responseContent?.situacao_cadastral ||
          'REGULAR',
        situacao_receita_data:
          contentNome.situacao_receita_data || responseContent?.situacao_receita_data || '',
      }
    }

    // Sincronização Automática (Upsert)
    await supabase.from('clientes').upsert(
      {
        ...result,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'cpf' },
    )

    return new Response(JSON.stringify({ success: true, data: result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
