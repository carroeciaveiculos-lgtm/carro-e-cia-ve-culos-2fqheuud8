// Descobre se saiu uma versão nova do site enquanto o painel está aberto (15/12/2026).
// Cada build gera um arquivo de entrada com nome único (assets/index-<código>.js).
// Comparamos o arquivo que este aparelho está rodando com o que a página publicada
// pede agora. Sem nada novo no build e sem dado de cliente: só o nome do arquivo.

const PADRAO_ENTRADA = /\/assets\/index-[\w-]+\.js/

/** Nome do arquivo de entrada que este aparelho carregou (ex.: /assets/index-C9Np021Y.js). */
export function entradaAtual(): string | null {
  // Lê o <head> inteiro (e não só script[src]) porque o Rocket Loader da Cloudflare
  // pode reescrever a tag do script.
  const achado = document.head.innerHTML.match(PADRAO_ENTRADA)
  return achado ? achado[0] : null
}

/** Pergunta ao servidor qual arquivo de entrada a página publicada pede agora. */
export async function entradaPublicada(): Promise<string | null> {
  try {
    const resp = await fetch(`/?_check=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
    })
    if (!resp.ok) return null
    const html = await resp.text()
    const achado = html.match(PADRAO_ENTRADA)
    return achado ? achado[0] : null
  } catch {
    return null
  }
}

/** true só quando os dois nomes são conhecidos e diferentes. Na dúvida, não avisa. */
export function haVersaoNova(atual: string | null, publicada: string | null): boolean {
  return Boolean(atual && publicada && atual !== publicada)
}
