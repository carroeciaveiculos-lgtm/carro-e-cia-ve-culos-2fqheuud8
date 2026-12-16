import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'

interface Props {
  erro?: boolean
  onTentarDeNovo?: () => void
}

// Mostrado quando a pessoa fez login mas não é funcionário ativo (ou o banco não respondeu).
export function AcessoNegado({ erro, onTentarDeNovo }: Props) {
  const { signOut } = useAuth()
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-semibold">
          {erro ? 'Não foi possível conferir seu acesso' : 'Acesso não liberado'}
        </h1>
        <p className="text-muted-foreground">
          {erro
            ? 'Verifique sua internet e tente de novo.'
            : 'Seu login não está ativo como funcionário. Fale com a administração da loja.'}
        </p>
        <div className="flex gap-2 justify-center">
          {erro && onTentarDeNovo && <Button onClick={onTentarDeNovo}>Tentar de novo</Button>}
          <Button variant="outline" onClick={() => signOut()}>
            Sair
          </Button>
        </div>
      </div>
    </div>
  )
}
