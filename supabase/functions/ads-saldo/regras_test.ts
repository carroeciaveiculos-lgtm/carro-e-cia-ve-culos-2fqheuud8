import { assertEquals } from 'jsr:@std/assert@1'
import { calcularSaldo, lerSaldoPrePago } from './regras.ts'

Deno.test('lê o saldo pré-pago do texto da Meta', () => {
  assertEquals(lerSaldoPrePago('Saldo disponível (R$127,99 BRL)'), 127.99)
  assertEquals(lerSaldoPrePago('Saldo disponível (R$1.234,50 BRL)'), 1234.5)
  assertEquals(lerSaldoPrePago('Visa ****1234'), null)
})

Deno.test('caso real de 23/12: limite quase no fim', () => {
  const s = calcularSaldo(
    {
      spend_cap: '108848',
      amount_spent: '97604',
      is_prepay_account: true,
      account_status: 1,
      funding_source_details: { display_string: 'Saldo disponível (R$127,99 BRL)' },
    },
    60,
  )
  assertEquals(s.restante_limite, 112.44)
  assertEquals(s.disponivel, 112.44)
  assertEquals(s.dias_restantes, 1.8)
  assertEquals(s.alerta, true)
})

Deno.test('sem limite e saldo folgado não alerta', () => {
  const s = calcularSaldo(
    {
      spend_cap: '0',
      amount_spent: '5000',
      is_prepay_account: true,
      account_status: 1,
      funding_source_details: { display_string: 'Saldo disponível (R$500,00 BRL)' },
    },
    60,
  )
  assertEquals(s.limite, null)
  assertEquals(s.disponivel, 500)
  assertEquals(s.alerta, false)
})

Deno.test('sem orçamento ativo não calcula dias', () => {
  const s = calcularSaldo({ spend_cap: '10000', amount_spent: '0' }, 0)
  assertEquals(s.dias_restantes, null)
  assertEquals(s.alerta, false)
})
