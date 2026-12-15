import { useEffect, useState } from 'react'
import { entradaAtual, entradaPublicada, haVersaoNova } from '@/lib/versao-site'

const PRIMEIRA_CHECAGEM_MS = 30_000
const INTERVALO_MS = 5 * 60_000

/** Fica true quando o site publicado tem uma versão diferente da que está aberta. */
export function useVersaoNova(): boolean {
  const [novaVersao, setNovaVersao] = useState(false)

  useEffect(() => {
    const atual = entradaAtual()
    if (!atual) return // em desenvolvimento (vite dev) não há arquivo de entrada com código
    let cancelado = false

    const checar = async () => {
      if (cancelado || document.visibilityState !== 'visible') return
      const publicada = await entradaPublicada()
      if (!cancelado && haVersaoNova(atual, publicada)) setNovaVersao(true)
    }

    const primeira = window.setTimeout(checar, PRIMEIRA_CHECAGEM_MS)
    const intervalo = window.setInterval(checar, INTERVALO_MS)
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void checar()
    }
    document.addEventListener('visibilitychange', aoVoltar)

    return () => {
      cancelado = true
      window.clearTimeout(primeira)
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [])

  return novaVersao
}
