import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  ativarPush,
  buscarChavePublica,
  desativarPush,
  enviarTestePush,
  situacaoPush,
  type SituacaoPush,
} from '@/services/push-avisos'

// Faixa no topo do sino de notificações: liga/desliga os avisos de lead novo NESTE aparelho
// (celular com o painel na Tela de Início, ou computador). 13/12/2026.
export function AvisosPushAparelho() {
  const [situacao, setSituacao] = useState<SituacaoPush | 'carregando'>('carregando')
  const [chave, setChave] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensagem, setMensagem] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    situacaoPush().then((s) => {
      if (!vivo) return
      setSituacao(s)
      // A chave é buscada ANTES do toque: a Apple exige que o pedido de permissão saia direto
      // do toque, sem espera de rede no meio.
      if (s === 'desligado') {
        buscarChavePublica().then(({ data }) => vivo && setChave(data))
      }
    })
    return () => {
      vivo = false
    }
  }, [])

  const ativar = async () => {
    if (!chave) {
      setMensagem('Os avisos ainda não foram ligados no servidor. Fale com o suporte técnico.')
      return
    }
    setOcupado(true)
    setMensagem(null)
    const { error } = await ativarPush(chave)
    setOcupado(false)
    if (error) {
      setMensagem(error)
      setSituacao(await situacaoPush())
      return
    }
    setSituacao('ativo')
    setMensagem('Avisos ligados neste aparelho.')
  }

  const testar = async () => {
    setOcupado(true)
    setMensagem(null)
    const { data, error } = await enviarTestePush()
    setOcupado(false)
    setMensagem(
      error ||
        (data && data.enviados > 0
          ? 'Teste enviado. Deve aparecer em alguns segundos.'
          : 'Nenhum aparelho seu está inscrito. Toque em "Ativar" de novo.'),
    )
  }

  const desligar = async () => {
    setOcupado(true)
    const { error } = await desativarPush()
    setOcupado(false)
    setMensagem(error || 'Avisos desligados neste aparelho.')
    if (!error) {
      setSituacao('desligado')
      if (!chave) buscarChavePublica().then(({ data }) => setChave(data))
    }
  }

  if (situacao === 'carregando' || situacao === 'sem-suporte') return null
  // Servidor ainda sem as chaves de push: não oferece um botão que não funcionaria.
  if (situacao === 'desligado' && !chave) return null

  return (
    <div className="px-4 py-2 border-b bg-amber-50 text-xs text-amber-900 space-y-1.5">
      {situacao === 'iphone-precisa-instalar' && (
        <p>
          Para receber aviso de lead novo no iPhone: toque em <strong>Compartilhar</strong> →{' '}
          <strong>Adicionar à Tela de Início</strong>, abra o painel pelo ícone novo e ative aqui.
          (Precisa de iOS 16.4 ou mais novo.)
        </p>
      )}
      {situacao === 'bloqueado' && (
        <p>
          Avisos bloqueados neste aparelho. No iPhone: Ajustes → Notificações → Carro e Cia CRM. No
          computador: cadeado ao lado do endereço do site → Notificações → Permitir.
        </p>
      )}
      {situacao === 'desligado' && (
        <div className="flex items-center justify-between gap-2">
          <span>Receba aviso de lead novo neste aparelho, mesmo com o painel fechado.</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs shrink-0"
            onClick={ativar}
            disabled={ocupado}
          >
            Ativar
          </Button>
        </div>
      )}
      {situacao === 'ativo' && (
        <div className="flex items-center justify-between gap-2">
          <span>Avisos de lead novo ligados neste aparelho.</span>
          <div className="flex gap-1 shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={testar}
              disabled={ocupado}
            >
              Enviar teste
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={desligar}
              disabled={ocupado}
            >
              Desligar
            </Button>
          </div>
        </div>
      )}
      {mensagem && <p className="text-[11px] text-amber-800">{mensagem}</p>}
    </div>
  )
}
