import { useCallback, useEffect, useState } from 'react'

// Tema claro/escuro das telas do CRM (Kanban, Conversador e ficha do lead).
// Pedido da Adriana em 09/12/2026: o Skalo tem o botão sol/lua e o operador escolhe.
//
// A classe `dark` vai no <html> (o Tailwind usa darkMode: ['class'] e as variáveis
// `.dark` já existem em main.css). Ela é tirada ao sair da tela, para não vazar para
// o resto do painel (que ainda tem cores fixas) nem para o site público.
// A escolha fica guardada neste navegador (localStorage), por operador.

export type TemaCrm = 'claro' | 'escuro'

const CHAVE = 'crm-tema'

function lerTemaSalvo(): TemaCrm {
  try {
    return window.localStorage.getItem(CHAVE) === 'escuro' ? 'escuro' : 'claro'
  } catch {
    return 'claro'
  }
}

export function useCrmTheme() {
  const [tema, setTema] = useState<TemaCrm>(lerTemaSalvo)

  useEffect(() => {
    const raiz = document.documentElement
    raiz.classList.toggle('dark', tema === 'escuro')
    return () => {
      raiz.classList.remove('dark')
    }
  }, [tema])

  const alternar = useCallback(() => {
    setTema((atual) => {
      const novo: TemaCrm = atual === 'escuro' ? 'claro' : 'escuro'
      try {
        window.localStorage.setItem(CHAVE, novo)
      } catch {
        /* sem armazenamento: vale só nesta sessão */
      }
      return novo
    })
  }, [])

  return { tema, alternar }
}
