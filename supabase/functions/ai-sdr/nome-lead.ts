// Nome do lead que a Clara grava quando o cliente diz como se chama (12/12/2026, pedido da Adriana).
// Função pura, sem imports. Por que existe: no WhatsApp o nome do lead vem do PERFIL do aparelho
// ("Paulo Prado Corretor de Imóveis", "💋", "."), e o sistema nunca aprendia o nome que o cliente dizia.

const PARTICULAS = new Set(['de', 'da', 'do', 'dos', 'das', 'e'])

// Palavras que denunciam nome de empresa/perfil, não de pessoa.
const PALAVRAS_DE_PERFIL =
  /\b(corretor|corretora|im[oó]veis|oficial|store|shop|consultor|consultora|empresas?|ltda|loja|vendas|atendimento|comercial)\b/i

function limpar(nome: unknown): string {
  return String(nome ?? '')
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Nome informado pelo cliente: só letras, espaço, ponto, apóstrofo e hífen; 2 a 60 caracteres.
// Devolve o nome já com iniciais maiúsculas, ou null se não for um nome aceitável.
export function nomeDigitadoValido(nome: unknown): string | null {
  const s = limpar(nome)
  if (s.length < 2 || s.length > 60) return null
  if (!/^[\p{L} .'’-]+$/u.test(s)) return null
  if ((s.match(/\p{L}/gu) || []).length < 2) return null
  if (PALAVRAS_DE_PERFIL.test(s)) return null
  return s
    .split(' ')
    .map((p, i) => {
      const baixo = p.toLowerCase()
      if (i > 0 && PARTICULAS.has(baixo)) return baixo
      return baixo.charAt(0).toUpperCase() + baixo.slice(1)
    })
    .join(' ')
}

// O nome que já está no cadastro parece de uma pessoa de verdade (nome e sobrenome)?
// Se sim, a Clara NÃO sobrescreve: nunca troca um nome completo por outro.
export function nomeAtualPareceReal(nome: unknown): boolean {
  const s = limpar(nome)
  if (!/^[\p{L} .'’-]+$/u.test(s)) return false
  if (PALAVRAS_DE_PERFIL.test(s)) return false
  const palavras = s.split(' ').filter((p) => !PARTICULAS.has(p.toLowerCase()))
  return palavras.length >= 2 && palavras.every((p) => (p.match(/\p{L}/gu) || []).length >= 2)
}
