import { assertEquals } from 'jsr:@std/assert@1'
import { causaDaFalha, limparErro, tentarEmOrdem } from '../_shared/ia-reserva.ts'
import { podeTentarDeNovo, responderFalhas } from './falhas.ts'

const falha = (msg: string) => () => Promise.reject(new Error(msg))

Deno.test('passa para a próxima IA e, se todas falham, guarda todos os erros', async () => {
  const r = await tentarEmOrdem([
    { nome: 'a', executar: falha('Gemini API 503: x') },
    { nome: 'b', executar: () => Promise.resolve('ok') },
  ])
  assertEquals(r, 'ok')
  let erro = ''
  try {
    await tentarEmOrdem([
      { nome: 'a', executar: falha('Gemini API 503: alta demanda') },
      { nome: 'b', executar: falha('Groq API 404: sumiu') },
    ])
  } catch (e) {
    erro = (e as Error).message
  }
  assertEquals(erro, 'a: Gemini API 503: alta demanda || b: Groq API 404: sumiu')
  assertEquals(causaDaFalha(erro), 'ia_sobrecarregada')
  assertEquals(causaDaFalha('a: The operation timed out'), 'tempo_esgotado')
})

Deno.test('chave de API nunca vai para o registro', () => {
  const e = limparErro(
    new Error('error sending request for url (https://x/y?key=AIzaSEGREDO123456)'),
  )
  assertEquals(e.includes('SEGREDO'), false)
  assertEquals(limparErro('Bearer gsk_abcdefghijklmnop').includes('abcdef'), false)
})

const agora = Date.parse('2026-12-26T12:00:00Z')
const base = {
  aiLigada: true,
  telefone: '5534900000000',
  ultima: { sender: 'client', created_at: '2026-12-26T11:50:00Z' },
  tentativas: 0,
  agora,
}
Deno.test('só tenta de novo quando é a vez da Clara', () => {
  assertEquals(podeTentarDeNovo(base), true)
  assertEquals(podeTentarDeNovo({ ...base, tentativas: 3 }), false)
  assertEquals(podeTentarDeNovo({ ...base, aiLigada: false }), false)
  assertEquals(podeTentarDeNovo({ ...base, telefone: null }), false)
  assertEquals(podeTentarDeNovo({ ...base, ultima: { ...base.ultima, sender: 'human' } }), false)
  for (const created_at of ['2026-12-26T11:59:00Z', '2026-12-25T13:00:00Z'])
    assertEquals(podeTentarDeNovo({ ...base, ultima: { sender: 'client', created_at } }), false)
})

Deno.test('repete no máximo 3 vezes e para quando a resposta sai', async () => {
  const criado = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  // deno-lint-ignore no-explicit-any
  const logs: any[] = [{ status: 'falha', payload_erro: { lead_id: 'L' } }]
  const conversa = [{ sender: 'client', message_text: 'oi', created_at: criado }]
  const chamadas: unknown[] = []
  let iaFunciona = false
  const supabase = {
    from(tabela: string) {
      let status = ''
      let contar = false
      // deno-lint-ignore no-explicit-any
      const q: any = {
        select: (_: string, o?: { count?: string }) => ((contar = !!o?.count), q),
        eq: (c: string, v: string) => (c === 'status' && (status = v), q),
        // deno-lint-ignore no-explicit-any
        insert: (v: any) => (logs.push(v), Promise.resolve({ error: null })),
        maybeSingle: () =>
          Promise.resolve({
            data:
              tabela === 'leads'
                ? { telefone: '5534900000000', ai_enabled: true }
                : conversa[conversa.length - 1],
          }),
        // deno-lint-ignore no-explicit-any
        then: (ok: any) => {
          const l = logs.filter((x) => x.status === status)
          return ok({ data: tabela === 'leads' ? [] : l, count: contar ? l.length : null })
        },
      }
      for (const m of ['neq', 'gte', 'lt', 'order', 'limit']) q[m] = () => q
      return q
    },
    functions: {
      invoke: (_: string, o: unknown) => {
        chamadas.push(o)
        if (!iaFunciona) return Promise.resolve({ data: null, error: new Error('500') })
        conversa.push({ sender: 'bot', message_text: 'olá', created_at: new Date().toISOString() })
        return Promise.resolve({ data: { success: true }, error: null })
      },
    },
  }
  await responderFalhas(supabase, true)
  assertEquals([chamadas.length, logs.length], [0, 1])
  for (let i = 0; i < 5; i++) await responderFalhas(supabase, false)
  assertEquals(chamadas.length, 3)

  logs.splice(1)
  iaFunciona = true
  const r = await responderFalhas(supabase, false)
  assertEquals(r[0].resultado, 'respondeu')
  await responderFalhas(supabase, false)
  assertEquals(chamadas.length, 4)
})
