import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { verificarFuncionarioAtivo } from '@/services/usuarios'

export type SituacaoAcesso = 'conferindo' | 'liberado' | 'negado' | 'erro'

// Confere no banco se quem fez login é funcionário ativo. Sem login: 'negado'.
export function useFuncionarioAtivo() {
  const { user, loading } = useAuth()
  const userId = user?.id ?? null
  const [situacao, setSituacao] = useState<SituacaoAcesso>('conferindo')
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    if (loading) return
    if (!userId) {
      setSituacao('negado')
      return
    }
    let cancelado = false
    setSituacao('conferindo')
    verificarFuncionarioAtivo().then(({ data, error }) => {
      if (cancelado) return
      if (error) setSituacao('erro')
      else setSituacao(data ? 'liberado' : 'negado')
    })
    return () => {
      cancelado = true
    }
    // Depende só do id: a renovação do login (a cada hora) não recarrega o painel.
  }, [userId, loading, tentativa])

  return { situacao, tentarDeNovo: () => setTentativa((n) => n + 1) }
}
