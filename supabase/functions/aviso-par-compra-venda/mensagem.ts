import type { Ficha, Par } from './regras.ts'

// Sem nome nem telefone de cliente: o aviso chega a aparelho compartilhado e ao sino de toda a equipe.

/** Parâmetros de template não aceitam quebra de linha, tab nem 4+ espaços seguidos. */
const limpar = (v: string) => v.replace(/\s+/g, ' ').trim().slice(0, 200) || '-'

const carro = (f: Ficha) => [f.marca, f.modelo, f.ano].filter(Boolean).join(' ')

const reais = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

const procura = (f: Ficha) =>
  `${f.marca} ${f.modelo} a partir de ${f.ano}, até ${reais(f.valor ?? 0)}`

const responsaveis = (p: Par) =>
  [...new Set([p.comprador, p.vendedor].map((f) => f.responsavel_nome || 'sem responsável'))].join(
    ' e ',
  )

/** Um aviso só, mesmo que a ficha nova combine com várias: mostra um par e quantos há a mais. */
export function montarAviso(pares: Par[]) {
  const [par] = pares
  const mais = pares.length - 1
  const extra = mais ? ` (e mais ${mais} ${mais === 1 ? 'par' : 'pares'} no quadro)` : ''
  const parametros = [
    procura(par.comprador),
    `${carro(par.vendedor)}${extra}`,
    responsaveis(par),
  ].map(limpar)
  return {
    parametros,
    sino: `Um cliente procura ${parametros[0]}. Outro quer vender ${parametros[1]}. Quem atende: ${parametros[2]}. Abra Vendas → Compra e Venda.`,
  }
}
