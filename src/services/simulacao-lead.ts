import { supabase } from '@/lib/supabase/client'

// Simulador de financiamento vira lead (28/11/2026, autorizado pela Adriana).
// Antes: a simulação era gravada sem nome nem telefone e o lead só nascia se o cliente apertasse
// "enviar" no WhatsApp — quem desistia no caminho sumia. Agora o cliente deixa Nome e WhatsApp,
// o lead nasce na hora (origem site_simulador, Pedro avisado pelo gatilho aviso-lead-novo) e depois
// o WhatsApp abre como antes. O lead passa pelo receive-leads, que reaproveita lead ativo do mesmo
// telefone em vez de criar outro.

export type ContatoSimulacao = { nome: string; telefone: string }

export type DadosSimulacao = {
  veiculo: {
    id?: string
    marca?: string | null
    modelo?: string | null
    ano_modelo?: number | null
  } | null
  valorCarro: number
  entrada: number
  parcelas: number
  parcelaEstimada?: number
  pagina: string
}

const TEMPO_MAXIMO_MS = 6000

// Só dígitos; aceita DDD + número (10 ou 11 dígitos), com ou sem 55 na frente.
export function telefoneValido(telefone: string): boolean {
  const d = telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  return d.length === 10 || d.length === 11
}

export function contatoValido(c: ContatoSimulacao): boolean {
  return c.nome.trim().length >= 2 && telefoneValido(c.telefone)
}

const moeda = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(v)

function nomeVeiculo(v: DadosSimulacao['veiculo']): string {
  if (!v) return ''
  return [v.marca, v.modelo, v.ano_modelo].filter(Boolean).join(' ')
}

// Grava a simulação (com o contato) e cria/atualiza o lead. Nunca lança erro: se algo falhar,
// devolve a mensagem, registra em lead_errors e quem chama segue para o WhatsApp mesmo assim.
export async function registrarSimulacaoComLead(
  contato: ContatoSimulacao,
  sim: DadosSimulacao,
): Promise<{ erro: string | null }> {
  const nome = contato.nome.trim().slice(0, 120)
  const telefone = contato.telefone.trim()
  const veiculoTexto = nomeVeiculo(sim.veiculo)
  const entradaPercentual = sim.valorCarro ? (sim.entrada / sim.valorCarro) * 100 : 0

  const resumo = [
    `Simulação de financiamento pelo site (${sim.pagina}):`,
    veiculoTexto ? `veículo ${veiculoTexto} (${moeda(sim.valorCarro)})` : null,
    `entrada ${moeda(sim.entrada)}`,
    `${sim.parcelas}x${sim.parcelaEstimada ? ` de cerca de ${moeda(sim.parcelaEstimada)}` : ''}`,
  ]
    .filter(Boolean)
    .join(', ')

  const gravarSimulacao = sim.veiculo?.id
    ? supabase.from('simulacoes').insert({
        veiculo_id: sim.veiculo.id,
        valor_carro: sim.valorCarro,
        entrada_percentual: entradaPercentual,
        prazo_meses: sim.parcelas,
        status: 'Pendente',
        cliente_nome: nome,
        cliente_telefone: telefone.replace(/\D/g, ''),
      })
    : Promise.resolve({ error: null })

  const criarLead = supabase.functions.invoke('receive-leads', {
    body: {
      nome,
      telefone,
      origem: 'site_simulador',
      campanha: 'simulador_financiamento',
      veiculo_interesse: veiculoTexto || null,
      veiculo_id: sim.veiculo?.id || null,
      observacoes: resumo,
    },
  })

  // O WhatsApp abre trocando de página: não dá para esperar para sempre por uma rede lenta.
  const limite = new Promise<'tempo'>((r) => setTimeout(() => r('tempo'), TEMPO_MAXIMO_MS))
  const resultado = await Promise.race([Promise.allSettled([gravarSimulacao, criarLead]), limite])

  let erro: string | null = null
  if (resultado === 'tempo') {
    erro = 'tempo esgotado'
  } else {
    const [s, l] = resultado
    const erroSim = s.status === 'rejected' ? String(s.reason) : s.value.error?.message
    const erroLead = l.status === 'rejected' ? String(l.reason) : l.value.error?.message
    erro =
      [erroSim && `simulação: ${erroSim}`, erroLead && `lead: ${erroLead}`]
        .filter(Boolean)
        .join(' | ') || null
  }

  if (erro) {
    // Sem nome/telefone no registro de erro: dado de cliente não vai para log.
    await supabase
      .from('lead_errors')
      .insert({
        lead_data: { source: 'simulador', pagina: sim.pagina, veiculo_id: sim.veiculo?.id ?? null },
        error_message: erro.slice(0, 500),
      })
      .then(
        () => undefined,
        () => undefined,
      )
  }
  return { erro }
}
