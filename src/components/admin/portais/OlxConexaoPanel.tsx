import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import {
  getOlxAuthUrl,
  getOlxStatus,
  registrarChatOlx,
  type OlxStatus,
} from '@/services/plataformas'
import { mensagemErroAmigavel } from '@/lib/friendly-error'

// Conexão da conta da OLX (OAuth). Só prepara o terreno: o envio de anúncios ainda não
// existe. Ver docs/olx-integracao.md. O botão só funciona depois que a OLX entregar o
// client_id e a chave e elas forem cadastradas como segredos no Supabase.
export function OlxConexaoPanel() {
  const [status, setStatus] = useState<OlxStatus | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [conectando, setConectando] = useState(false)
  const [registrando, setRegistrando] = useState(false)
  const { toast } = useToast()

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await getOlxStatus()
    setStatus(data)
    setErro(error ? mensagemErroAmigavel(error) : null)
    setCarregando(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const conectar = async () => {
    setConectando(true)
    const { url, error } = await getOlxAuthUrl()
    setConectando(false)
    if (error || !url) {
      toast({
        title: 'Não foi possível iniciar a conexão com a OLX',
        description: error || 'Tente novamente.',
        variant: 'destructive',
      })
      return
    }
    // Abre o login da OLX em outra janela; ao terminar, o botão "Atualizar" mostra o estado.
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const registrarChat = async () => {
    setRegistrando(true)
    const { mensagem, error } = await registrarChatOlx()
    setRegistrando(false)
    toast(
      error
        ? {
            title: 'Não foi possível cadastrar o chat na OLX',
            description: error,
            variant: 'destructive',
          }
        : { title: mensagem || 'Chat cadastrado na OLX.' },
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        Conexão da conta da loja na OLX. Por enquanto só a conexão está pronta: o envio dos veículos
        para a OLX ainda será construído.
      </p>

      {carregando ? (
        <p className="text-xs text-gray-500 flex items-center gap-2">
          <Loader2 className="w-3 h-3 animate-spin" /> Verificando conexão...
        </p>
      ) : erro ? (
        <p className="text-xs text-red-600 flex items-center gap-2">
          <AlertCircle className="w-3 h-3" /> {erro}
        </p>
      ) : status?.conectado ? (
        <p className="text-xs text-green-700 flex items-center gap-2">
          <CheckCircle2 className="w-3 h-3" /> Conta OLX conectada
          {status.conectado_em
            ? ` em ${new Date(status.conectado_em).toLocaleString('pt-BR')}`
            : ''}
          .
        </p>
      ) : !status?.configurado ? (
        <p className="text-xs text-amber-700 flex items-center gap-2">
          <AlertCircle className="w-3 h-3" /> Aguardando a OLX liberar o client_id e a chave de
          segurança do aplicativo.
        </p>
      ) : (
        <p className="text-xs text-gray-600">Credenciais cadastradas. Falta autorizar a conta.</p>
      )}

      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={conectar}
          disabled={conectando || carregando || !status?.configurado}
        >
          {conectando && <Loader2 className="w-3 h-3 mr-2 animate-spin" />}
          {status?.conectado ? 'Reconectar OLX' : 'Conectar OLX'}
        </Button>
        <Button size="sm" variant="outline" onClick={carregar} disabled={carregando}>
          Atualizar
        </Button>
      </div>

      {status?.conectado && (
        <div className="border-t pt-3 space-y-2">
          <p className="text-xs text-gray-500">
            Chat da OLX: cadastra na OLX o endereço que recebe as mensagens dos compradores (com
            nome, e-mail e telefone). Precisa ter reconectado a OLX com a permissão de chat.
          </p>
          <Button size="sm" variant="outline" onClick={registrarChat} disabled={registrando}>
            {registrando && <Loader2 className="w-3 h-3 mr-2 animate-spin" />}
            Cadastrar chat na OLX
          </Button>
        </div>
      )}
    </div>
  )
}
