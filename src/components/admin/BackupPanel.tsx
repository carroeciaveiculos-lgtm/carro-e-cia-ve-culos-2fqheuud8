import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { DatabaseBackup, RefreshCw, ShieldCheck } from 'lucide-react'
import { listarBackups, pedirBackupAgora, type BackupExecucao } from '@/services/backups'

// Aba "Backup" de Configurações (17/12/2026). Só admin e gerente veem a aba;
// a regra de verdade está no banco (RLS) e na function backup-agora.

const ORIGEM: Record<BackupExecucao['origem'], string> = {
  agendado: 'Automático',
  botao: 'Botão do painel',
  manual: 'Manual (GitHub)',
}

const EMAIL: Record<string, string> = {
  enviado_com_anexo: 'Enviado com anexo',
  enviado_com_link: 'Enviado com link',
  ensaio: 'Ensaio (sem e-mail)',
  sem_destino: 'Sem e-mail de destino',
  sem_resend: 'Resend não configurado',
  sem_r2: 'R2 não configurado',
}

function dataHora(iso: string | null) {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

function tamanho(bytes: number | null) {
  if (!bytes) return '-'
  return `${(bytes / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}

function Situacao({ b }: { b: BackupExecucao }) {
  if (b.status === 'ok')
    return <Badge className="bg-emerald-600 hover:bg-emerald-600">Concluído</Badge>
  if (b.status === 'erro') return <Badge variant="destructive">Falhou</Badge>
  return <Badge variant="secondary">{b.status === 'rodando' ? 'Em andamento' : 'Na fila'}</Badge>
}

export function BackupPanel() {
  const { toast } = useToast()
  const [itens, setItens] = useState<BackupExecucao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [pedindo, setPedindo] = useState(false)

  const carregar = useCallback(async () => {
    const { data, error } = await listarBackups()
    if (error) {
      toast({
        title: 'Não foi possível carregar os backups',
        description: 'Tente de novo em instantes.',
        variant: 'destructive',
      })
    }
    setItens(data)
    setCarregando(false)
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const emAndamento = itens.some((b) => b.status === 'solicitado' || b.status === 'rodando')

  // Enquanto houver backup em andamento, atualiza sozinho a cada 20 s.
  useEffect(() => {
    if (!emAndamento) return
    const t = setInterval(carregar, 20_000)
    return () => clearInterval(t)
  }, [emAndamento, carregar])

  const fazerAgora = async () => {
    setPedindo(true)
    const { error } = await pedirBackupAgora()
    setPedindo(false)
    if (error) {
      toast({ title: 'Backup não iniciado', description: error.message, variant: 'destructive' })
      return
    }
    toast({
      title: 'Backup iniciado',
      description: 'Leva alguns minutos. O e-mail chega quando terminar.',
    })
    carregar()
  }

  const ultimoOk = itens.find((b) => b.status === 'ok' && !b.ensaio)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DatabaseBackup className="w-5 h-5" /> Backup do sistema
          </CardTitle>
          <CardDescription>
            Todo dia, às 3h da manhã, o sistema faz uma cópia do banco inteiro e dos arquivos
            (contratos e documentos). A cópia é criptografada, guardada numa pasta privada e avisada
            por e-mail. A senha para abrir nunca vai no e-mail.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="text-sm text-slate-600">
              <span className="font-medium text-slate-800">Último backup concluído: </span>
              {ultimoOk
                ? `${dataHora(ultimoOk.concluido_em)} (${tamanho(ultimoOk.tamanho_bytes)})`
                : 'nenhum ainda'}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
                <RefreshCw className="w-4 h-4 mr-1" /> Atualizar
              </Button>
              <Button size="sm" onClick={fazerAgora} disabled={pedindo || emAndamento}>
                <DatabaseBackup className="w-4 h-4 mr-1" />
                {emAndamento
                  ? 'Backup em andamento…'
                  : pedindo
                    ? 'Iniciando…'
                    : 'Fazer backup agora'}
              </Button>
            </div>
          </div>
          <p className="text-xs text-slate-500 flex items-start gap-1">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Além desta cópia, o Supabase guarda sozinho 7 dias de cópia do banco (sem os arquivos).
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Últimos backups</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {carregando ? (
            <p className="text-sm text-slate-500">Carregando…</p>
          ) : itens.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum backup registrado ainda.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="py-2 pr-3">Início</th>
                  <th className="py-2 pr-3">Origem</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2 pr-3">Tamanho</th>
                  <th className="py-2 pr-3">E-mail</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((b) => (
                  <tr key={b.id} className="border-b last:border-0 align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{dataHora(b.criado_em)}</td>
                    <td className="py-2 pr-3">
                      {ORIGEM[b.origem]}
                      {b.ensaio ? ' · ensaio' : ''}
                    </td>
                    <td className="py-2 pr-3">
                      <Situacao b={b} />
                      {b.erro && <div className="text-xs text-red-600 mt-1">{b.erro}</div>}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{tamanho(b.tamanho_bytes)}</td>
                    <td className="py-2 pr-3">
                      {b.email_status ? (EMAIL[b.email_status] ?? 'Falha no envio') : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
