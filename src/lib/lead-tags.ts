// Paleta das tags de leads (09/12/2026). O banco guarda só a chave (coluna tags.cor,
// com CHECK na migration 20261209140000); as classes ficam aqui, já com variante escura.

export type CorTag =
  | 'cinza'
  | 'azul'
  | 'verde'
  | 'amarelo'
  | 'laranja'
  | 'vermelho'
  | 'roxo'
  | 'rosa'

export interface Tag {
  id: string
  nome: string
  cor: CorTag
}

export const CORES_TAG: { chave: CorTag; rotulo: string; chip: string; ponto: string }[] = [
  {
    chave: 'cinza',
    rotulo: 'Cinza',
    chip: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
    ponto: 'bg-slate-500',
  },
  {
    chave: 'azul',
    rotulo: 'Azul',
    chip: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200',
    ponto: 'bg-blue-500',
  },
  {
    chave: 'verde',
    rotulo: 'Verde',
    chip: 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-200',
    ponto: 'bg-green-500',
  },
  {
    chave: 'amarelo',
    rotulo: 'Amarelo',
    chip: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-200',
    ponto: 'bg-yellow-500',
  },
  {
    chave: 'laranja',
    rotulo: 'Laranja',
    chip: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200',
    ponto: 'bg-orange-500',
  },
  {
    chave: 'vermelho',
    rotulo: 'Vermelho',
    chip: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200',
    ponto: 'bg-red-500',
  },
  {
    chave: 'roxo',
    rotulo: 'Roxo',
    chip: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200',
    ponto: 'bg-purple-500',
  },
  {
    chave: 'rosa',
    rotulo: 'Rosa',
    chip: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-200',
    ponto: 'bg-pink-500',
  },
]

export function classesDaTag(cor?: string) {
  return CORES_TAG.find((c) => c.chave === cor) ?? CORES_TAG[1]
}
