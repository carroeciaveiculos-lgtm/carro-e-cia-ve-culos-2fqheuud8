import { assert, assertEquals } from 'jsr:@std/assert@1'
import { CRM_FUNCTIONS } from '../_shared/gemini-client.ts'
import {
  ajustarFerramentasPrecoKm,
  lerPedidoPrecoKm,
  ocultarNaoPedido,
  tirarPrecoKmDoTexto,
} from './preco-km.ts'

const carro = {
  id: '1',
  modelo: 'Hilux',
  ano_modelo: 2022,
  quilometragem: 67370,
  preco_venda: 219900,
  valor_fipe: 230000,
  descricao: 'Com apenas 67.370 km, esta picape branca faz 10 km/l e sai por R$ 219.900.\n\nLinda.',
}

Deno.test('frases sem pedido de preço nem km', () => {
  for (const m of [
    'Acabei de ver o anúncio do Onix e quero mais informações',
    'Ainda está disponível?',
    'Me fala mais sobre ele',
    'Procuro um carro automático até 45 mil',
    'Olá! Vi o Toyota Corolla no site por R$ 119900. Ainda está disponível?',
    'O meu é um Ka 2015, 80 mil km, bem conservado',
    'tem 120.000 km rodados o meu',
    'meu gol tem 90 mil rodados',
  ])
    assertEquals(lerPedidoPrecoKm([m]), { preco: false, km: false }, m)
})

Deno.test('frases que pedem preço', () => {
  for (const m of ['Qual o valor?', 'Quanto custa', 'preço', 'Qto ta?', 'QUAL O PREÇO DELE'])
    assertEquals(lerPedidoPrecoKm([m]), { preco: true, km: false }, m)
})

Deno.test('frases que pedem km', () => {
  for (const m of ['Qual a km?', 'Quantos km tem?', 'e a quilometragem', 'ta com quantos rodados?'])
    assertEquals(lerPedidoPrecoKm([m]), { preco: false, km: true }, m)
})

Deno.test('o pedido vale para a conversa e os dois podem vir juntos', () => {
  assertEquals(lerPedidoPrecoKm(['oi', 'valor e km?', 'obrigado']), { preco: true, km: true })
})

Deno.test('estoque sem pedido: nenhum número chega à IA', () => {
  const r = ocultarNaoPedido([carro], { preco: false, km: false })
  const texto = JSON.stringify(r.veiculos)
  for (const n of ['67.370', '67370', '219900', '219.900', '230000'])
    assertEquals(texto.includes(n), false, n)
  assert(texto.includes('10 km/l'))
  assert(texto.includes('2022'))
  assert(r.aviso?.includes('cliente_pediu_preco') && r.aviso.includes('cliente_pediu_km'))
  assertEquals(carro.preco_venda, 219900)
})

Deno.test('estoque com pedido: volta só o que foi pedido', () => {
  const p = ocultarNaoPedido([carro], { preco: true, km: false })
  assertEquals(p.veiculos[0].preco_venda, 219900)
  assertEquals('quilometragem' in p.veiculos[0], false)
  const k = ocultarNaoPedido([carro], { preco: false, km: true })
  assertEquals(k.veiculos[0].quilometragem, 67370)
  assertEquals('preco_venda' in k.veiculos[0], false)
  assertEquals(ocultarNaoPedido([carro], { preco: true, km: true }), { veiculos: [carro] })
})

Deno.test('trechos reais das descrições do estoque', () => {
  const nada = { preco: false, km: false }
  for (const t of [
    'com apenas 27000 quilômetros rodados, este',
    'Seus 82.520 km rodados refletem',
    'conta com apenas 95.100 quilômetros rodados, laudo',
    'proporciona por R$ 119.897.\n\nHá mais',
    'KM: 38.000',
    'tem 38 mil km',
  ])
    assertEquals(/\d/.test(tirarPrecoKmDoTexto(t, nada)), false, t)
  for (const t of [
    'trabalhando com veículos 0km e seminovos',
    'trabalha com 0 km',
    '180 km/h',
    '2.0 Aut 5p 2014/2015',
  ])
    assertEquals(tirarPrecoKmDoTexto(t, nada), t)
})

Deno.test('ferramentas ganham os campos, sem mexer nas outras', () => {
  const f = ajustarFerramentasPrecoKm(CRM_FUNCTIONS)
  assertEquals(f.length, CRM_FUNCTIONS.length)
  const props = (n: string) => Object.keys(f.find((x) => x.name === n).parameters.properties)
  assert(props('consultar_estoque').includes('cliente_pediu_km'))
  assert(props('consultar_estoque').includes('preco_max'))
  assert(props('enviar_produto_catalogo').includes('cliente_pediu_preco'))
  assertEquals(props('enviar_midia_veiculo').includes('cliente_pediu_preco'), false)
})
