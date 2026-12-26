// 26/12/2026: ordem das IAs quando a principal falha. Em 25/12 o Gemini respondeu 503 (alta demanda)
// e a reserva do Groq dava 404, porque o modelo dela foi desligado em 16/08/2026. O erro que sobrava
// era só o da reserva, e a causa real ficava escondida. Aqui o erro final traz todas as tentativas.
// Funções puras, para testar fora do Deno.

export type TentativaIA<T> = { nome: string; executar: () => Promise<T> }

/** Tira chave de API que possa vir no texto do erro (o Deno põe a URL inteira em falha de rede). */
export function limparErro(erro: unknown): string {
  return String((erro as Error)?.message ?? erro)
    .replace(/([?&]key=)[^\s&)"']+/gi, '$1***')
    .replace(/\b(AIza|gsk_|sk-)[\w-]{10,}/g, '***')
    .replace(/(Bearer )\S+/gi, '$1***')
    .replace(/\s+/g, ' ')
    .slice(0, 300)
}

export async function tentarEmOrdem<T>(tentativas: TentativaIA<T>[]): Promise<T> {
  const erros: string[] = []
  for (const t of tentativas) {
    try {
      return await t.executar()
    } catch (e) {
      const erro = `${t.nome}: ${limparErro(e)}`
      console.error('IA falhou, tentando a próxima:', erro)
      erros.push(erro)
    }
  }
  throw new Error(erros.join(' || ') || 'Nenhum provedor de IA disponível')
}

export type CausaFalhaIA =
  | 'ia_sobrecarregada'
  | 'limite_de_uso'
  | 'chave_recusada'
  | 'modelo_inexistente'
  | 'tempo_esgotado'
  | 'outro'

/** Causa da falha da IA principal (a primeira da lista), para o registro. */
export function causaDaFalha(erro: string): CausaFalhaIA {
  const e = erro.split(' || ')[0]
  if (/API (500|502|503|504)\b/.test(e)) return 'ia_sobrecarregada'
  if (/API 429\b/.test(e)) return 'limite_de_uso'
  if (/API (401|403)\b|API key not valid/i.test(e)) return 'chave_recusada'
  if (/API 404\b/.test(e)) return 'modelo_inexistente'
  if (/timed? ?out|timeout|aborted/i.test(e)) return 'tempo_esgotado'
  return 'outro'
}
