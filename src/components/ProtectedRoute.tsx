import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useFuncionarioAtivo } from '@/hooks/use-funcionario-ativo'
import { AcessoNegado } from '@/components/AcessoNegado'

export function ProtectedRoute() {
  const { user, loading } = useAuth()
  const { situacao, tentarDeNovo } = useFuncionarioAtivo()

  if (loading || (user && situacao === 'conferindo')) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Carregando painel administrativo...
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/admin/login" replace />
  }

  // Bloco B (16/12/2026): login sozinho não basta, precisa ser funcionário ativo.
  if (situacao === 'negado') return <AcessoNegado />
  if (situacao === 'erro') return <AcessoNegado erro onTentarDeNovo={tentarDeNovo} />

  return <Outlet />
}
