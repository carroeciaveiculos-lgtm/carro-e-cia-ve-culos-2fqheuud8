import { assertEquals } from 'jsr:@std/assert@1'
import { clienteAceitouAviso, lerProcura, PERGUNTA_AVISO, registrarProcura } from './procura.ts'
import {
  clienteFalaEmNegociacao,
  clienteFalaEmTroca,
  removerNegociacao,
  textoAguardeConsultor,
} from './negociacao.ts'

Deno.test('troca e laudo vão para a IA; pagamento, desconto e fechamento não', () => {
  for (const m of [
    'Tem laudo cautelar?',
    'Aceita troca?',
    'Tenho um Ford Ka para a troca',
    'Pega meu Onix 2018 na troca?',
    'quero trocar meu carro',
    'tenho um Ford Ka 2015 pra dar de entrada',
    'meu gol 2012 de entrada',
    'Procuro carro até 25 mil',
    'Quanto vocês avaliam meu carro?',
  ])
    assertEquals(clienteFalaEmNegociacao(m), false, m)
  for (const m of [
    'Aceita troca e financia o resto?',
    'Tem desconto?',
    'dou 20 mil de entrada',
    'quero o carro com 10 mil de entrada',
    'precisa de entrada?',
    'quanto de entrada?',
    'Faz uma proposta no meu carro',
    'à vista tem desconto na troca?',
    'quero fechar negócio',
  ])
    assertEquals(clienteFalaEmNegociacao(m), true, m)
})

Deno.test('resposta da IA sobre troca passa; valor do carro do cliente é cortado', () => {
  for (const t of [
    'Aceitamos alguns veículos na troca, depois da avaliação. Qual é o ano do seu Ka?',
    'O consultor precisa avaliar o seu Ka aqui na loja. Consigo te esperar amanhã às 9h ou às 10h, qual prefere?',
    'Temos laudo cautelar, sim! O que mais você gostaria de saber?',
    'Podemos te avisar quando aparecer um carro assim? Vale por 90 dias.',
  ])
    assertEquals(removerNegociacao(t), { texto: t, cortou: false, vazio: false })
  const c = removerNegociacao(
    'Que legal, obrigada pelas informações do carro! O seu Ka vale uns R$ 30 mil. Quer trazer para avaliação?',
  )
  assertEquals(c.texto.includes('30 mil'), false)
  assertEquals(c.vazio, false)
  assertEquals(removerNegociacao('A diferença ficaria em R$ 20 mil.').vazio, true)
})

Deno.test('laudo "aprovado" vira a resposta certa, sem chamar o consultor', () => {
  const r = removerNegociacao('Sim, o laudo cautelar está 100% aprovado! Quer vir ver o carro?')
  assertEquals(r.vazio, false)
  assertEquals(r.texto.includes('aprovado'), false)
  assertEquals(r.texto.startsWith('Temos laudo cautelar, sim!'), true)
  assertEquals(r.texto.endsWith('Quer vir ver o carro?'), true)
  assertEquals(removerNegociacao('Tem laudo. Está aprovado.').vazio, false)
})

Deno.test('troca junto com pagamento: chama o consultor e pede os dados do carro', () => {
  const agora = new Date('2026-12-28T15:00:00Z')
  const falouEmTroca = clienteFalaEmTroca(['Aceita troca e financia o resto?'])
  assertEquals(falouEmTroca, true)
  assertEquals(clienteFalaEmTroca(['fez a troca de óleo?']), false)
  assertEquals(clienteFalaEmTroca(['tenho um Ka 2015 de entrada']), true)
  const t = textoAguardeConsultor({ agora, jaChamado: false, falouEmTroca })
  assertEquals(t.endsWith('qual é o modelo, o ano e a quilometragem?'), true)
  assertEquals(textoAguardeConsultor({ agora, jaChamado: false }).includes('troca'), false)
})

Deno.test('texto do consultor: telefone da equipe e pergunta final, com a loja aberta ou fechada', () => {
  for (const dia of ['2026-12-28T15:00:00Z', '2026-12-26T01:30:00Z'])
    for (const jaChamado of [true, false]) {
      const t = textoAguardeConsultor({ agora: new Date(dia), jaChamado })
      assertEquals(t.includes('somente com o nosso consultor'), true)
      assertEquals(t.includes('(34) 3315-9400 ou (34) 99289-3615'), true)
      assertEquals(t.endsWith('Posso te ajudar com algo mais? 😊'), true)
      assertEquals(t.includes('fechada'), dia.startsWith('2026-12-26'))
    }
})

Deno.test('lerProcura exige valor e algum detalhe', () => {
  assertEquals('error' in lerProcura({ modelo: 'Onix' }), true)
  assertEquals('error' in lerProcura({ valor_maximo: 25000 }), true)
  assertEquals('error' in lerProcura({ modelo: 'Onix', valor_maximo: 25 }), true)
  assertEquals(
    lerProcura({ marca: 'Chevrolet', modelo: 'Onix', ano_minimo: 2014, valor_maximo: 25000 }),
    { marca: 'Chevrolet', modelo: 'Onix', versao: null, ano: 2014, km: null, valor: 25000 },
  )
  const d = lerProcura({ detalhes: 'hatch, fone 34 99999-0000, placa ABC1D23', valor_maximo: 0 })
  assertEquals('error' in d ? null : /\d/.test(d.versao!), false)
  assertEquals('error' in d ? 0 : d.valor, null)
})

const bot = (message_text: string) => ({ sender: 'bot', message_text })
const cliente = (message_text: string) => ({ sender: 'client', message_text })

Deno.test('autorização só com pergunta feita e sim claro', () => {
  assertEquals(clienteAceitouAviso([bot(PERGUNTA_AVISO), cliente('Pode sim')]), true)
  assertEquals(clienteAceitouAviso([bot(PERGUNTA_AVISO), cliente('não precisa')]), false)
  assertEquals(clienteAceitouAviso([bot(PERGUNTA_AVISO), cliente('hum')]), false)
  assertEquals(clienteAceitouAviso([bot(PERGUNTA_AVISO)]), false)
  assertEquals(clienteAceitouAviso([bot('Quer agendar?'), cliente('sim')]), false)
  assertEquals(
    clienteAceitouAviso([bot(PERGUNTA_AVISO), cliente('hum'), bot('Tudo bem?'), cliente('sim')]),
    false,
  )
})

// Banco falso: só o que registrarProcura usa.
function bancoFalso(historico: { sender: string; message_text: string }[]) {
  // deno-lint-ignore no-explicit-any
  const fichas: any[] = []
  const from = (tabela: string) => {
    // deno-lint-ignore no-explicit-any
    let mudanca: any = null
    // deno-lint-ignore no-explicit-any
    const q: any = {
      select: () => q,
      order: () => q,
      limit: () => q,
      eq: (campo: string, valor: string) => {
        if (mudanca && campo === 'id')
          Object.assign(
            fichas.find((f) => f.id === valor),
            mudanca,
          )
        return q
      },
      update: (v: unknown) => ((mudanca = v), q),
      insert: (v: object) => (
        fichas.push({ id: String(fichas.length), criado_por: null, autorizado: false, ...v }), q
      ),
      // deno-lint-ignore no-explicit-any
      then: (ok: any) =>
        ok({
          data: tabela === 'conversation_history' ? [...historico].reverse() : [...fichas],
          error: null,
        }),
    }
    return q
  }
  return { fichas, from }
}

Deno.test('cadastra, completa sem duplicar e só autoriza com o sim', async () => {
  const historico = [cliente('procuro carro até 25 mil')]
  const banco = bancoFalso(historico)
  const args = { detalhes: 'hatch para cidade', valor_maximo: 25000 }
  const r1 = await registrarProcura(banco, { ...args, aceita_aviso: true }, 'lead')
  assertEquals([r1.cadastrado, r1.aviso_autorizado], [true, false])
  assertEquals(banco.fichas[0].autorizado, false)

  historico.push(bot(PERGUNTA_AVISO), cliente('pode'))
  const onix = { marca: 'Chevrolet', modelo: 'Onix', valor_maximo: 25000, aceita_aviso: true }
  const r2 = await registrarProcura(banco, onix, 'lead')
  assertEquals(r2.aviso_autorizado, true)
  assertEquals(banco.fichas.length, 1)
  assertEquals(banco.fichas[0].modelo, 'Onix')
  assertEquals(banco.fichas[0].versao, 'hatch para cidade')
  assertEquals(banco.fichas[0].autorizacao_forma, 'whatsapp')

  await registrarProcura(banco, { ...args, valor_maximo: 30000 }, 'lead')
  assertEquals(
    [banco.fichas.length, banco.fichas[0].modelo, banco.fichas[0].valor],
    [1, 'Onix', 30000],
  )
  assertEquals(banco.fichas[0].autorizado, true)

  banco.fichas[0].criado_por = 'vendedor'
  const r4 = await registrarProcura(banco, { ...onix, valor_maximo: 99000 }, 'lead')
  assertEquals([r4.ja_cadastrado, banco.fichas[0].valor], [true, 30000])
})
