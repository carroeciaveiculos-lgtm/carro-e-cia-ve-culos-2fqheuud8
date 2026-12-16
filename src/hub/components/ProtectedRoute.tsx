import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useFuncionarioAtivo } from '@/hooks/use-funcionario-ativo'
import { AcessoNegado } from '@/components/AcessoNegado'

export function HubProtectedRoute() {
  const { session, loading } = useAuth()
  const { situacao, tentarDeNovo } = useFuncionarioAtivo()
  const isSubdomain = typeof window !== 'undefined' && window.location.hostname.startsWith('hub.')
  const basePath = isSubdomain ? '' : '/hub'

  if (loading || (session && situacao === 'conferindo')) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600 font-medium">Carregando MotoresHub...</p>
        </div>
      </div>
    )
  }

  if (!session) {
    return <Navigate to={`${basePath}/login`} replace />
  }

  // Bloco B (16/12/2026): login sozinho não basta, precisa ser funcionário ativo.
  if (situacao === 'negado') return <AcessoNegado />
  if (situacao === 'erro') return <AcessoNegado erro onTentarDeNovo={tentarDeNovo} />

  return <Outlet />
}
