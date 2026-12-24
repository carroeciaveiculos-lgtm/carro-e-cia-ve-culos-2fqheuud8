import { assert, assertEquals } from 'jsr:@std/assert@1'
import {
  caberNoLimite,
  lerNome,
  textoCompleto,
  limparParametro,
  montarResumo,
  recomendar,
  type LinhaAnuncio,
} from './regras.ts'

const VENDA = 'CJ-UNICO 4177 | Estoque completo | Uberaba + 80km'
const CAPTA = 'CJ-CAPTACAO 4177 | Consignar e avaliar | Uberaba + 80km'
const meta = (nome: string, gasto: number, cliques: number, conversas: number, conjunto = VENDA) =>
  ({ plataforma: 'meta', nome, conjunto, gasto, cliques, conversas }) as LinhaAnuncio
const google = (nome: string, gasto: number, cliques: number, conversas = 0) =>
  ({ plataforma: 'google', nome, conjunto: null, gasto, cliques, conversas }) as LinhaAnuncio

const estoque = [
  { modelo: 'F-Pace', ano: 2025 },
  { modelo: 'Renegade', ano: 2021 },
  { modelo: 'COMPASS', ano: 2019 },
  { modelo: 'COMPASS', ano: 2022 },
]

Deno.test('encurta os nomes reais dos anúncios', () => {
  assertEquals(
    lerNome(meta('CEC_DEZ_Imagem_Consignacao_HATCH — Cópia', 1, 1, 1)).curto,
    'Consignação Hatch',
  )
  assertEquals(
    lerNome(meta('CEC_DEZ_Imagem_Consignacao_HATCH — Captação', 1, 1, 1, CAPTA)).curto,
    'Captação Hatch',
  )
  assertEquals(
    lerNome(meta('TR-B | Carrossel | SUVs, Sedans, Hatches e Esportivos (10) — Cópia', 1, 1, 1))
      .curto,
    'Carrossel TR-B',
  )
  const rampage = lerNome(meta('CEC_DEZ_Carrossel_Individual_RAMPAGE_REBEL_2024_SYT0B23', 1, 1, 0))
  assertEquals(rampage.curto, 'Rampage Rebel 2024')
  assertEquals(rampage.veiculo?.rotulo, 'Rampage 2024')
  assertEquals(
    lerNome(meta('CEC_DEZ_Imagem_Venda_FPACE — Cópia', 1, 1, 0), estoque).veiculo?.rotulo,
    'F-Pace 2025',
  )
  assertEquals(lerNome(meta('CEC_DEZ_Imagem_Venda_SUV — Cópia', 1, 1, 0), estoque).veiculo, null)
  const bmw = lerNome(google('CEC - [LEADS] - [BMW 120iA Sport 2.0 ActiveFlex/2019]', 1, 1))
  assertEquals(bmw.curto, 'BMW 120iA 2019')
  assertEquals(
    lerNome(google('CEC - [LEADS] - [RANGE ROVER EVOQUE Prestige Tech 2.0/2015]', 1, 1)).curto,
    'Range Rover Evoque 2015',
  )
  assertEquals(
    lerNome(google('G4 | Sedans e Hatches automaticos · anúncio 833959707572', 1, 1)).curto,
    'Sedans e Hatches automaticos',
  )
  // Mesmo carro na Meta e no Google cai na mesma chave.
  assertEquals(
    lerNome(meta('CEC_DEZ_Imagem_Venda_RENEGADE_2021', 1, 1, 1)).veiculo?.chave,
    lerNome(google('CEC - [LEADS] - [JEEP RENEGADE Longitude 1.8 Flex/2021]', 1, 1)).veiculo?.chave,
  )
})

Deno.test('parâmetro nunca leva quebra de linha nem passa do limite', () => {
  assertEquals(limparParametro('a\n\tb     c'), 'a b c')
  assert(limparParametro('x; '.repeat(200)).length <= 220)
  assertEquals(limparParametro('   '), '—')
})

Deno.test('caso real de 23/12', () => {
  const ontem = [
    meta('CEC_DEZ_Imagem_Consignacao_HATCH — Cópia', 44.54, 10, 3),
    meta('TR-B | Carrossel | SUVs, Sedans, Hatches e Esportivos (10) — Cópia', 10.29, 5, 1),
    meta('TR-A | Carrossel | Picapes, Premium e SUVs (10) — Cópia', 9.0, 8, 1),
    meta('CEC_DEZ_Imagem_Venda_RENEGADE_2021', 7.88, 3, 2),
    meta('CEC_DEZ_Imagem_Consignacao_HATCH — Captação', 5.9, 1, 0, CAPTA),
    meta('CEC_DEZ_Carrossel_Individual_RAMPAGE_REBEL_2024_SYT0B23', 4.48, 3, 0),
    meta('CEC_DEZ_Imagem_Venda_COMPASS_2022', 3.41, 1, 0),
    meta('CEC_DEZ_Consignacao_Quer_Vender_Seu_Carro', 2.46, 1, 1, CAPTA),
    google('CEC - [LEADS] - [BMW 120iA Sport 2.0 ActiveFlex/2019]', 22.53, 109),
    google('CEC - [LEADS] - [JEEP COMPASS Longitude T270 1.3 Turbo 4x2 Flex/2022]', 7.82, 78),
    google('CEC - [LEADS] - [JEEP RENEGADE Longitude 1.8 Flex/2021]', 6.7, 77),
  ]
  const p = montarResumo({
    ontem: '2026-12-23',
    anteontem: '2026-12-22',
    linhasOntem: ontem,
    linhasAnteontem: [google('x', 112.04, 237, 2)],
    estoque,
    saldo: { disponivel: 89.36, dias_restantes: 1.4 },
  })
  assertEquals(p[0], '23/12')
  assertEquals(p[1], 'R$ 89,36 para gastar (cerca de 1,4 dias)')
  assertEquals(p[2], 'R$ 87,96 gastos | 8 conversas | R$ 11,00 por conversa')
  assert(p[3].startsWith('Consignação Hatch 3 (R$ 14,85 cada); Renegade 2021 2 (R$ 3,94 cada)'))
  assertEquals(p[4], 'Captação Hatch R$ 5,90; Rampage Rebel 2024 R$ 4,48; Compass 2022 R$ 3,41')
  assertEquals(p[6], '22/12, 2 conversas, R$ 56,02 cada')
  assertEquals(p[7], 'BMW 120iA 2019 (109); Jeep Compass 2022 (78); Jeep Renegade 2021 (77)')
  assertEquals(
    p[8],
    'BMW 120iA 2019 R$ 22,53 e nenhuma conversa; Renegade 2021 R$ 14,58 e 2 conversas; Compass 2022 R$ 11,23 e nenhuma conversa',
  )
  for (const x of p) assert(!/\n/.test(x) && x.length > 0)
})

Deno.test('recomendações: verba, trocar e aguardar, nunca pausar', () => {
  const r = recomendar([
    meta('CEC_DEZ_Imagem_Consignacao_HATCH — Cópia', 50, 20, 6), // R$ 8,33: abaixo da média
    meta('CEC_DEZ_Imagem_Venda_COMPASS_2022', 40, 5, 0), // gastou muito, nada
    meta('CEC_DEZ_Imagem_Venda_RENEGADE_2021', 8, 3, 2), // começou bem
    meta('CEC_DEZ_Imagem_Venda_YARIS_2023', 30, 4, 2), // R$ 15: acima da média, sem recomendação
  ])
  assertEquals(
    r,
    '🟢 Consignação Hatch: mais verba (6 conversas, R$ 8,33 cada); 🟡 Compass 2022: trocar foto ou texto (R$ 40,00 sem conversa); 🔵 Renegade 2021: começou bem, aguardar',
  )
  assert(!/paus/i.test(r))
  assertEquals(
    recomendar([meta('CEC_DEZ_Imagem_Venda_YARIS_2023', 2, 1, 0)]),
    'nada a mudar hoje, seguir como está',
  )
})

Deno.test('texto cabe no limite do WhatsApp cortando o fim das listas', () => {
  const longo = 'Anúncio com nome comprido 1 (R$ 10,00); '.repeat(5).slice(0, -2)
  const p = ['23/12', 'x', 'y', longo, longo, 'z', 'w', longo, longo, longo]
  assert(textoCompleto(p).length > 1000)
  const r = caberNoLimite(p)
  assert(textoCompleto(r).length <= 1000)
  assert(r[3].startsWith('Anúncio com nome comprido 1'))
})
