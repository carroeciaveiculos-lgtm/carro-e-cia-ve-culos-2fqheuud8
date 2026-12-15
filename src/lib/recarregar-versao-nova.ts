// Recarrega buscando a versão NOVA do site (15/12/2026). Incidente de 15/12: um
// arquivo do painel deu erro 500 na Cloudflare e "Recarregar a página"
// (location.reload) podia reabrir a página guardada no aparelho (app da Tela de
// Início no iPhone). Trocar o endereço (parâmetro _v com a hora) obriga o
// navegador a pedir a página de novo ao servidor. O parâmetro é tirado do
// endereço assim que a página abre. Usado também pelo aviso "Nova versão" do sino.

const PARAM = '_v'

export function recarregarVersaoNova(): void {
  try {
    const url = new URL(window.location.href)
    url.searchParams.set(PARAM, String(Date.now()))
    window.location.replace(url.toString())
  } catch {
    window.location.reload()
  }
}

/** Tira o _v do endereço depois que a página nova abriu (não recarrega nada). */
export function limparParametroVersao(): void {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(PARAM)) return
    url.searchParams.delete(PARAM)
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {
    // sem history disponível: o parâmetro só fica no endereço, sem efeito
  }
}
