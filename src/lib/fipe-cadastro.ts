// Regras puras da busca FIPE manual no cadastro de veículo (10/12/2026).
// Sem imports de propósito: dá para testar com `bun` sem Supabase nem navegador.

// A lista de modelos da FIPE vem com o nome completo ("Hilux SW4 SRX 4x4 2.8 TDI 16V Dies. Aut.").
// O cadastro tem "Modelo" e "Versão" separados e a FIPE não separa, então o quadro sugere a
// PRIMEIRA palavra como modelo e deixa a pessoa corrigir ("Hilux SW4", "Grand Siena"...).
export function sugerirModelo(nomeFipe: string): string {
  return (nomeFipe || '').trim().split(/\s+/)[0] || ''
}

// Compara códigos FIPE ignorando pontuação e caixa ("002146-6" = "0021466").
const normalizarCodigo = (c?: string | null) => (c || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// true quando a placa já trouxe um código FIPE e a pessoa escolheu outro (vale o aviso).
export function codigoFipeDiverge(atual?: string | null, escolhido?: string | null): boolean {
  const a = normalizarCodigo(atual)
  const e = normalizarCodigo(escolhido)
  return a !== '' && e !== '' && a !== e
}

// O ano "32000" da FIPE é a linha do 0 km, não um ano de modelo.
export function anoModeloValido(ano: number): boolean {
  return Number.isInteger(ano) && ano >= 1950 && ano <= 2100
}
