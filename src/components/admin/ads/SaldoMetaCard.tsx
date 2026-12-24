import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ExternalLink, RefreshCw, Wallet } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getSaldoMeta, type SaldoMeta } from '@/services/ads-monitoramento'

// 23/12/2026 (etapa 1 da Central de Campanhas, aprovada pela Dryka): saldo da conta da Meta, lido
// na hora. Só mostra; pagar ou mudar o limite é no Gerenciador de Anúncios.

const reais = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function SaldoMetaCard() {
  const [saldo, setSaldo] = useState<SaldoMeta | null>(null)
  const [conta, setConta] = useState<string | null>(null)
  const [lidoEm, setLidoEm] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(false)
    const { data, error } = await getSaldoMeta()
    if (error || !data) setErro(true)
    else {
      setSaldo(data.saldo)
      setConta(data.conta)
      setLidoEm(data.lido_em)
    }
    setCarregando(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const alerta = saldo?.alerta ?? false
  const dias =
    saldo?.dias_restantes === null || saldo?.dias_restantes === undefined
      ? null
      : String(saldo.dias_restantes).replace('.', ',')

  return (
    <Card className={alerta ? 'border-red-300 bg-red-50/50' : undefined}>
      <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            {alerta ? (
              <AlertTriangle className="h-4 w-4 text-red-600" />
            ) : (
              <Wallet className="h-4 w-4" />
            )}
            Saldo da Meta
          </CardTitle>
          <CardDescription>
            Lido agora na conta de anúncios.
            {lidoEm &&
              ` Atualizado às ${new Date(lidoEm).toLocaleTimeString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                hour: '2-digit',
                minute: '2-digit',
              })}.`}
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
            <RefreshCw className={`h-4 w-4 mr-1 ${carregando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          {conta && (
            <Button variant="outline" size="sm" asChild>
              <a
                href={`https://business.facebook.com/billing_hub/accounts/details?asset_id=${conta}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="h-4 w-4 mr-1" />
                Abrir pagamentos na Meta
              </a>
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {carregando && !saldo ? (
          <Skeleton className="h-16 w-full" />
        ) : erro ? (
          <p className="text-sm text-muted-foreground">
            Não foi possível ler o saldo agora. Tente "Atualizar" em alguns minutos.
          </p>
        ) : saldo ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
              <Item
                rotulo="Limite da conta"
                valor={saldo.limite === null ? 'Sem limite' : reais(saldo.limite)}
              />
              <Item rotulo="Já gasto no limite" valor={reais(saldo.gasto_acumulado)} />
              <Item rotulo="Falta até o limite" valor={reais(saldo.restante_limite)} />
              <Item rotulo="Saldo pré-pago" valor={reais(saldo.saldo_pre_pago)} />
              <Item rotulo="Verba por dia (ativos)" valor={reais(saldo.orcamento_diario)} />
            </div>
            <p
              className={`text-sm ${alerta ? 'text-red-700 font-medium' : 'text-muted-foreground'}`}
            >
              {dias === null
                ? 'Sem anúncio ativo com verba diária, então não dá para calcular quantos dias o saldo dura.'
                : `O dinheiro disponível (${reais(saldo.disponivel)}) dá para cerca de ${dias} dia(s) no ritmo atual.`}
              {alerta &&
                ' Suba o limite ou coloque saldo no Gerenciador para os anúncios não pararem.'}
            </p>
            {!saldo.conta_ativa && (
              <p className="text-sm text-red-700">
                A Meta não mostra a conta como ativa. Confira no Gerenciador de Anúncios.
              </p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Item({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{rotulo}</div>
      <div className="font-semibold">{valor}</div>
    </div>
  )
}
