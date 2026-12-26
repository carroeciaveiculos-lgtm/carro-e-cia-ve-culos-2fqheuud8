import { useState, useEffect, useCallback, useRef } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, Search, AlertTriangle } from 'lucide-react'
import { PreflightModal } from '@/components/admin/portais/PreflightModal'
import { MLDiagnosisPanel } from '@/components/admin/portais/MLDiagnosisPanel'
import { DryRunModal } from '@/components/admin/portais/DryRunModal'
import { validateMLPreflight } from '@/lib/ml-preflight'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  fetchPlataformas,
  fetchVeiculosForPortais,
  toggleVehiclePublication,
  updateAdType,
  fetchMLErrors,
  triggerNapistaSync,
  getSituacaoOlx,
  type Plataforma,
  type SituacoesOlx,
  type VeiculoSync,
  type FiltrosPortais,
} from '@/services/plataformas'
import { getTiersForPlatform } from '@/lib/platform-tiers'
import { fetchPublicacoes } from '@/services/portais-sync'
import { syncVehicleToPlatform } from '@/services/sync-plataforma'
import { triggerWMSync } from '@/services/wm-sync'
import { supabase } from '@/lib/supabase/client'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import { useAuth } from '@/hooks/use-auth'
import { VehicleAccordion } from '@/components/admin/portais/VehicleAccordion'
import { GlobalActionsBar } from '@/components/admin/portais/GlobalActionsBar'
import { ErrorHistoryPanel } from '@/components/admin/portais/ErrorHistoryPanel'
import { SyncFailureModal } from '@/components/admin/portais/SyncFailureModal'
import { MapeamentoCatalogoDialog } from '@/components/admin/portais/MapeamentoCatalogoDialog'
import {
  isErroMapeamento,
  isPlataformaMapeavel,
  type PlataformaMapeavel,
} from '@/lib/mapeamento-catalogo'
import type { SyncFailure } from '@/components/admin/portais/SyncFailureModal'
import { ConversionMonitor } from '@/components/admin/portais/ConversionMonitor'
import { PlatformSyncPanel } from '@/components/admin/portais/PlatformSyncPanel'
import { ContadoresModalidadePanel } from '@/components/admin/portais/ContadoresModalidadePanel'
import { NapistaCatalogPanel } from '@/components/admin/portais/NapistaCatalogPanel'
import { OlxConexaoPanel } from '@/components/admin/portais/OlxConexaoPanel'
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@/components/ui/accordion'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'

const SLUG_MAP: Record<string, keyof VeiculoSync> = {
  mercadolivre: 'publicado_mercadolivre',
  webmotors: 'publicado_webmotors',
  olx: 'publicado_olx',
  icarros: 'publicado_icarros',
  napista: 'publicado_napista',
}

// OLX e iCarros não têm edge function nem fila de sincronização real ainda
// (12/08/2026, ver relatório) — só marcam uma flag interna. NaPista ganhou
// sync real em 14/08/2026 (napista-sync) — tirado da lista de "sem sync"
// nessa data, mas essa constante ficou esquecida sem o slug até 19/09/2026
// (achado ao lado do bug do botão "Sincronizar Selecionados" abaixo, que
// tinha o mesmo tipo de esquecimento: só rodava mercadolivre). Não incluir
// OLX/iCarros aqui até existir integração de verdade.
const PLATAFORMAS_COM_SYNC_REAL = ['webmotors', 'mercadolivre', 'napista']

export default function Portais() {
  const { toast } = useToast()
  const { user } = useAuth()
  const [plataformas, setPlataformas] = useState<Plataforma[]>([])
  const [vehicles, setVehicles] = useState<VeiculoSync[]>([])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncProgress, setSyncProgress] = useState<{
    current: number
    total: number
    label: string
  } | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [sortBy, setSortBy] = useState('marca_modelo')
  const [preflightOpen, setPreflightOpen] = useState(false)
  const [preflightResults, setPreflightResults] = useState<
    Array<{ vehicleId: string; vehicleName: string; issues: string[] }>
  >([])
  const [dryRunOpen, setDryRunOpen] = useState(false)
  const [dryRunVehicleId, setDryRunVehicleId] = useState<string | null>(null)
  const [dryRunVehicleName, setDryRunVehicleName] = useState<string>('')
  const [mlErrors, setMLErrors] = useState<
    Array<{ veiculo_id: string; marca: string; modelo: string; error: string }>
  >([])
  const [activePortalFilter, setActivePortalFilter] = useState<string | null>(null)
  // Filtros de busca do cabeçalho (28/08/2026, pedido da Adriana) — distintos
  // do activePortalFilter acima, que é um atalho de seleção pra sync em lote
  // (GlobalActionsBar). Esses aqui mudam a query real (fetchVeiculosForPortais),
  // não só o que já foi carregado na página atual.
  const [filtroPlataforma, setFiltroPlataforma] = useState<string>('todas')
  const [filtroModalidade, setFiltroModalidade] = useState<string>('todas')
  const [filtroTempoEstoque, setFiltroTempoEstoque] = useState<string>('todos')
  const [filtroStatusPublicacao, setFiltroStatusPublicacao] = useState<string>('todos')
  const [showDiagnosis, setShowDiagnosis] = useState(false)
  const preflightProceedRef = useRef<(() => void) | null>(null)
  const [syncFailures, setSyncFailures] = useState<SyncFailure[]>([])
  const [failureModalOpen, setFailureModalOpen] = useState(false)
  // Veículo/plataforma cujo erro de mapeamento está sendo resolvido na tela
  // (MapeamentoCatalogoDialog) — aberto na hora em que a publicação falha.
  const [mapeamentoAlvo, setMapeamentoAlvo] = useState<{
    veiculoId: string
    plataforma: PlataformaMapeavel
    nome: string
  } | null>(null)

  useEffect(() => {
    fetchPlataformas()
      .then(setPlataformas)
      .catch(() => toast({ title: 'Erro ao carregar plataformas', variant: 'destructive' }))
  }, [toast])

  // Situação de cada carro lida na própria OLX (null = ainda consultando).
  const [situacoesOlx, setSituacoesOlx] = useState<SituacoesOlx | null>(null)
  useEffect(() => {
    getSituacaoOlx()
      .then(setSituacoesOlx)
      .catch(() =>
        setSituacoesOlx({ veiculos: new Map(), aviso: 'Não consegui conferir a OLX agora.' }),
      )
  }, [])

  const loadVeiculos = useCallback(async () => {
    setLoading(true)
    try {
      const filtros: FiltrosPortais = {
        plataforma: filtroPlataforma !== 'todas' ? filtroPlataforma : null,
        modalidade: filtroModalidade !== 'todas' ? filtroModalidade : null,
        tempoEstoque:
          filtroTempoEstoque !== 'todos'
            ? (filtroTempoEstoque as FiltrosPortais['tempoEstoque'])
            : null,
        statusPublicacao:
          filtroStatusPublicacao !== 'todos'
            ? (filtroStatusPublicacao as FiltrosPortais['statusPublicacao'])
            : null,
      }
      const { vehicles: data, total: count } = await fetchVeiculosForPortais(
        search,
        page,
        pageSize,
        sortBy,
        filtros,
      )
      const ids = data.map((v) => v.id)
      const pubMap = ids.length > 0 ? await fetchPublicacoes(ids) : {}
      setVehicles(data.map((v) => ({ ...v, publicacoes: pubMap[v.id] || [] })))
      setTotal(count)
    } catch {
      setVehicles([])
    } finally {
      setLoading(false)
    }
  }, [
    search,
    page,
    pageSize,
    sortBy,
    filtroPlataforma,
    filtroModalidade,
    filtroTempoEstoque,
    filtroStatusPublicacao,
  ])

  useEffect(() => {
    const timer = setTimeout(loadVeiculos, 300)
    return () => clearTimeout(timer)
  }, [loadVeiculos])

  useEffect(() => {
    fetchMLErrors()
      .then(setMLErrors)
      .catch(() => {})
  }, [loadVeiculos])

  const filteredVehicles = activePortalFilter
    ? vehicles.filter((v) =>
        activePortalFilter === 'olx'
          ? (situacoesOlx?.veiculos.get(v.id)?.publicado ?? false)
          : (v[SLUG_MAP[activePortalFilter]] as boolean),
      )
    : vehicles

  const allSelected =
    filteredVehicles.length > 0 && filteredVehicles.every((v) => selectedIds.has(v.id))

  const handleSelectAll = (checked: boolean) =>
    setSelectedIds(checked ? new Set(filteredVehicles.map((v) => v.id)) : new Set())

  const handleSelect = (id: string, checked: boolean) => {
    const next = new Set(selectedIds)
    if (checked) next.add(id)
    else next.delete(id)
    setSelectedIds(next)
  }

  const handleBulkSync = async (skipPreflight = false) => {
    if (selectedIds.size === 0) return
    setSyncing(true)

    if (!skipPreflight) {
      const allIssues = vehicles
        .filter((v) => selectedIds.has(v.id))
        .map((v) => ({
          vehicleId: v.id,
          vehicleName: `${v.marca} ${v.modelo}`,
          issues: validateMLPreflight(v),
        }))
        .filter((v) => v.issues.length > 0)

      if (allIssues.length > 0) {
        setPreflightResults(allIssues)
        preflightProceedRef.current = () => {
          handleBulkSync(true)
        }
        setPreflightOpen(true)
        setSyncing(false)
        return
      }
    }

    try {
      const ids = [...selectedIds]
      // Achado 19/09/2026 (pedido da Adriana): "Sincronizar Selecionados" só
      // rodava Mercado Livre — batchSyncVehicles mandava 'mercadolivre' fixo,
      // e a function no servidor (sync-plataforma) recusa qualquer outra
      // plataforma. Agora roda todas as PLATAFORMAS_COM_SYNC_REAL pra cada
      // veículo selecionado, reaproveitando o mesmo caminho do botão
      // individual de cada card (executarSyncPlataforma).
      //
      // Achado testando ao vivo: `vehicles` é só a lista carregada pro filtro
      // atual da tela — se a Adriana trocar a busca/filtro depois de marcar
      // um veículo (fluxo normal: marca um, busca outro, marca de novo), o
      // veículo já selecionado some de `vehicles` e o nome caía pro ID cru
      // (UUID) no progresso e no modal de falha. Busca o nome de todos os
      // selecionados direto no banco antes de começar, independente do que
      // estiver carregado na tela naquele momento.
      const { data: nomesSelecionados } = await supabase
        .from('veiculos')
        .select('id, marca, modelo')
        .in('id', ids)
      const nomePorId = new Map(
        (nomesSelecionados || []).map((v) => [v.id, `${v.marca} ${v.modelo}`]),
      )

      const failures: SyncFailure[] = []
      let successCount = 0
      let failCount = 0
      const totalPasso = ids.length * PLATAFORMAS_COM_SYNC_REAL.length
      let passoAtual = 0

      for (const id of ids) {
        const nomeVeiculo = nomePorId.get(id) || id
        for (const slug of PLATAFORMAS_COM_SYNC_REAL) {
          const nomePlataforma = plataformas.find((p) => p.slug === slug)?.nome || slug
          passoAtual++
          setSyncProgress({
            current: passoAtual,
            total: totalPasso,
            label: `${nomeVeiculo} — ${nomePlataforma}`,
          })
          const result = await executarSyncPlataforma(slug, id, true)
          if (result.success) {
            successCount++
          } else {
            failCount++
            failures.push({
              vehicleId: id,
              vehicleName: `${nomeVeiculo} — ${nomePlataforma}`,
              error: result.message,
              platform: isPlataformaMapeavel(slug) ? slug : undefined,
              precisaMapeamento: isPlataformaMapeavel(slug) && isErroMapeamento(result.message),
            })
          }
          await new Promise((r) => setTimeout(r, 2000))
        }
      }
      if (failures.length > 0) {
        setSyncFailures(failures)
        setFailureModalOpen(true)
      }

      toast({
        title: 'Sincronização concluída',
        description: `${successCount} sucesso, ${failCount} falha(s) em ${PLATAFORMAS_COM_SYNC_REAL.length} plataformas`,
      })
      setSelectedIds(new Set())
      loadVeiculos()
    } catch (err: any) {
      toast({
        title: 'Erro na sincronização',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setSyncing(false)
      setSyncProgress(null)
    }
  }

  const handleDryRun = () => {
    const targetId = [...selectedIds][0]
    if (!targetId) return
    const vehicle = vehicles.find((v) => v.id === targetId)
    if (!vehicle) return
    setDryRunVehicleId(targetId)
    setDryRunVehicleName(`${vehicle.marca} ${vehicle.modelo}`)
    setDryRunOpen(true)
  }

  // Grava quem decidiu publicar/despublicar manualmente e quando — pedido
  // da Adriana em 17/08/2026, pra diferenciar decisão de alguém de ação
  // automática (venda/devolução/cron), que não passa por aqui.
  const registrarAcaoManual = async (veiculoId: string, platform: string) => {
    if (!user) return
    await supabase
      .from('estoque_publicacoes')
      .update({
        alterado_manualmente_por: user.id,
        alterado_manualmente_em: new Date().toISOString(),
      })
      .eq('veiculo_id', veiculoId)
      .eq('platform', platform)
  }

  // Achado 18/09/2026: o card de status (PortalCard, badge "Erro"/"Publicado")
  // lê de veiculo.publicacoes, que é só um retrato tirado uma vez em
  // loadVeiculos() — handleSync nunca buscava esse dado de novo depois de
  // sincronizar. O status real no banco (estoque_publicacoes) já tinha
  // atualizado certinho, mas o card continuava mostrando "Erro" até a
  // página inteira ser recarregada, mesmo depois de remapear e sincronizar
  // com sucesso de verdade na plataforma.
  const refreshPublicacaoVeiculo = async (veiculoId: string) => {
    const pubMap = await fetchPublicacoes([veiculoId])
    setVehicles((prev) =>
      prev.map((v) => (v.id !== veiculoId ? v : { ...v, publicacoes: pubMap[veiculoId] || [] })),
    )
  }

  const handleSync = async (
    slug: string,
    veiculoId: string,
    publicar: boolean,
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const result = await executarSyncPlataforma(slug, veiculoId, publicar)
      // Erro de mapeamento de catálogo não é fim de linha: abre o diálogo que
      // resolve ali mesmo e reenvia sozinho (pedido da Adriana, 01/10/2026).
      if (
        !result.success &&
        publicar &&
        isPlataformaMapeavel(slug) &&
        isErroMapeamento(result.message)
      ) {
        const v = vehicles.find((x) => x.id === veiculoId)
        setMapeamentoAlvo({
          veiculoId,
          plataforma: slug,
          nome: v ? `${v.marca} ${v.modelo}` : 'Veículo',
        })
      }
      return result
    } finally {
      await refreshPublicacaoVeiculo(veiculoId)
    }
  }

  // Mapeamento resolvido no diálogo -> reenvia o veículo pra plataforma na
  // hora, tira a falha da lista e atualiza o card.
  const reenviarAposMapeamento = async (veiculoId: string, plataforma: PlataformaMapeavel) => {
    setMapeamentoAlvo(null)
    const nomePlataforma = plataformas.find((p) => p.slug === plataforma)?.nome || plataforma
    try {
      const result = await executarSyncPlataforma(plataforma, veiculoId, true)
      if (result.success) {
        toast({ title: `Publicado na ${nomePlataforma}!`, description: result.message })
        setSyncFailures((prev) =>
          prev.filter((f) => !(f.vehicleId === veiculoId && f.platform === plataforma)),
        )
      } else {
        toast({
          title: `Mapeado, mas o envio para a ${nomePlataforma} falhou`,
          description: result.message,
          variant: 'destructive',
        })
      }
    } finally {
      await refreshPublicacaoVeiculo(veiculoId)
    }
  }

  const executarSyncPlataforma = async (
    slug: string,
    veiculoId: string,
    publicar: boolean,
  ): Promise<{ success: boolean; message: string }> => {
    if (slug === 'mercadolivre') {
      // Achado real (12/08/2026, veículo City): sincronizar um veículo por
      // vez aqui não passava pelo preflight (só o "sincronizar selecionados"
      // em lote passava). Confere antes de gastar uma chamada à API do ML.
      if (publicar) {
        const veiculo = vehicles.find((v) => v.id === veiculoId)
        const issues = veiculo ? validateMLPreflight(veiculo) : []
        if (issues.length > 0) {
          return {
            success: false,
            message: `Corrija antes de sincronizar: ${issues.join('; ')}.`,
          }
        }
      }
      const result = await syncVehicleToPlatform(
        veiculoId,
        'mercadolivre',
        publicar ? 'publish' : 'unpublish',
      )
      setVehicles((prev) =>
        prev.map((v) => {
          if (v.id !== veiculoId) return v
          return { ...v, [`publicado_${slug}`]: result.success ? publicar : !publicar }
        }),
      )
      await registrarAcaoManual(veiculoId, 'mercadolivre')
      if (!result.success) {
        toast({
          title: 'Erro na sincronização',
          description: result.message,
          variant: 'destructive',
        })
      }
      return result
    } else if (slug === 'webmotors' || slug === 'napista') {
      try {
        // A5 (24/11/2026): ao despublicar, confere a ficha ANTES de mexer na
        // marcação. Antes, a marcação era desligada primeiro; o gatilho do
        // banco (trigger_*_sync_on_veiculo_change) criava uma 2ª ficha e a
        // busca abaixo, que esperava uma só (maybeSingle), falhava — a tela
        // dizia "não tem anúncio ativo" e a marcação ficava desligada com o
        // anúncio ainda no ar (caso do Audi PQE7D92).
        let fichaAtiva: { id: string; post_id: string | null } | null = null
        if (!publicar) {
          const { data: fichas, error: erroFichas } = await supabase
            .from('estoque_publicacoes')
            .select('id, post_id')
            .eq('veiculo_id', veiculoId)
            .eq('platform', slug)
            .neq('status', 'despublicado')
            .not('post_id', 'is', null)
            .order('created_at', { ascending: false })
            .limit(1)
          if (erroFichas) return { success: false, message: mensagemErroAmigavel(erroFichas) }
          fichaAtiva = fichas?.[0] ?? null
          if (!fichaAtiva) {
            // Marcação NÃO é alterada: se o anúncio estiver no portal, ele
            // continua visível como publicado aqui até a ficha ser recriada.
            return {
              success: false,
              message:
                'Não há código de anúncio registrado no sistema para esta plataforma. Se o anúncio aparece no portal, avise o suporte para recriar a ficha antes de despublicar.',
            }
          }
        }

        await toggleVehiclePublication(slug, veiculoId, publicar)
        setVehicles((prev) =>
          prev.map((v) => (v.id !== veiculoId ? v : { ...v, [`publicado_${slug}`]: publicar })),
        )

        // Sem isso, o toggle só marcava a flag local e nunca disparava a
        // sincronização de verdade — o veículo ficava marcado como
        // "publicado" no nosso banco sem nenhuma tentativa real na
        // plataforma. Garante que existe uma linha pendente antes de chamar.
        // Pega a ficha mais recente (pode haver várias por veículo, inclusive
        // a que o gatilho acabou de criar) em vez de exigir uma só.
        let existingPub: { id: string; status: string; post_id: string | null } | null = null
        if (publicar) {
          const { data: ultimas } = await supabase
            .from('estoque_publicacoes')
            .select('id, status, post_id')
            .eq('veiculo_id', veiculoId)
            .eq('platform', slug)
            .order('created_at', { ascending: false })
            .limit(1)
          existingPub = ultimas?.[0] ?? null
        } else if (fichaAtiva) {
          // Se o gatilho já criou um pending_close pro mesmo anúncio, reusa
          // ele; senão, a própria ficha ativa vira pending_close. Evita dois
          // pedidos de encerramento pro mesmo anúncio.
          const { data: jaPendente } = await supabase
            .from('estoque_publicacoes')
            .select('id, status, post_id')
            .eq('veiculo_id', veiculoId)
            .eq('platform', slug)
            .eq('status', 'pending_close')
            .eq('post_id', fichaAtiva.post_id as string)
            .order('created_at', { ascending: false })
            .limit(1)
          existingPub = jaPendente?.[0] ?? { ...fichaAtiva, status: 'publicado' }
        }

        const novoStatus = publicar
          ? existingPub?.post_id
            ? 'pending_update'
            : 'pending_create'
          : 'pending_close'
        if (existingPub) {
          await supabase
            .from('estoque_publicacoes')
            .update({
              status: novoStatus,
              erro_msg: null,
              alterado_manualmente_por: user?.id ?? null,
              alterado_manualmente_em: new Date().toISOString(),
            })
            .eq('id', existingPub.id)
        } else {
          await supabase.from('estoque_publicacoes').insert({
            veiculo_id: veiculoId,
            platform: slug,
            status: novoStatus,
            alterado_manualmente_por: user?.id ?? null,
            alterado_manualmente_em: new Date().toISOString(),
          })
        }

        const syncResult =
          slug === 'webmotors'
            ? await triggerWMSync(veiculoId)
            : await triggerNapistaSync(veiculoId)
        const nomePlataforma = slug === 'webmotors' ? 'Webmotors' : 'NaPista'
        if (!syncResult.success) {
          setVehicles((prev) =>
            prev.map((v) => (v.id !== veiculoId ? v : { ...v, [`publicado_${slug}`]: !publicar })),
          )
          return {
            success: false,
            message: syncResult.error || `Falha ao sincronizar com a ${nomePlataforma}`,
          }
        }
        return {
          success: true,
          message: `${syncResult.processed ?? 0} processado(s) na ${nomePlataforma}`,
        }
      } catch (err: any) {
        return { success: false, message: err.message }
      }
    } else {
      try {
        await toggleVehiclePublication(slug, veiculoId, publicar)
        setVehicles((prev) =>
          prev.map((v) => (v.id !== veiculoId ? v : { ...v, [`publicado_${slug}`]: publicar })),
        )
        return { success: true, message: 'Status atualizado' }
      } catch (err: any) {
        return { success: false, message: err.message }
      }
    }
  }

  const handleUpdateAdType = async (veiculoId: string, platform: string, adType: string) => {
    try {
      await updateAdType(veiculoId, platform, adType)
      setVehicles((prev) =>
        prev.map((v) => {
          if (v.id !== veiculoId) return v
          if (platform === 'mercadolivre') return { ...v, ml_listing_type: adType }
          return { ...v, ad_types: { ...(v.ad_types || {}), [platform]: adType } }
        }),
      )
      toast({ title: 'Modalidade atualizada com sucesso!' })
    } catch (err: any) {
      toast({ title: 'Erro ao atualizar', description: err.message, variant: 'destructive' })
    }
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="p-4 md:p-8 max-w-[1600px] mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-800">Sincronização de Portais</h1>
      </div>

      <GlobalActionsBar
        plataformas={plataformas}
        selectedCount={selectedIds.size}
        allSelected={allSelected}
        onSelectAll={handleSelectAll}
        onBulkSync={() => handleBulkSync()}
        onDryRun={handleDryRun}
        onToggleDiagnosis={() => setShowDiagnosis((p) => !p)}
        activePortalFilter={activePortalFilter}
        onPortalFilter={setActivePortalFilter}
        syncing={syncing}
        syncProgress={syncProgress}
      />

      {mlErrors.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Erros de Sincronização - Mercado Livre</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4 text-sm">
              {mlErrors.map((e, i) => (
                <li key={i}>
                  {e.marca} {e.modelo}: {e.error}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex gap-2 items-center">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Buscar veículo..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={sortBy}
          onValueChange={(v) => {
            setSortBy(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Ordenar por" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="marca_modelo">Marca + Modelo</SelectItem>
            <SelectItem value="recentes">Mais Recentes</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2 items-center bg-white rounded-lg border p-2">
        <span className="text-xs font-bold text-gray-600 mr-1">Filtros:</span>

        <Select
          value={filtroPlataforma}
          onValueChange={(v) => {
            setFiltroPlataforma(v)
            setFiltroModalidade('todas')
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[160px] h-8 text-xs">
            <SelectValue placeholder="Plataforma" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as plataformas</SelectItem>
            {plataformas.map((p) => (
              <SelectItem key={p.slug} value={p.slug}>
                {p.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {getTiersForPlatform(filtroPlataforma).length > 0 && (
          <Select
            value={filtroModalidade}
            onValueChange={(v) => {
              setFiltroModalidade(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[160px] h-8 text-xs">
              <SelectValue placeholder="Modalidade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as modalidades</SelectItem>
              {getTiersForPlatform(filtroPlataforma).map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select
          value={filtroTempoEstoque}
          onValueChange={(v) => {
            setFiltroTempoEstoque(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-[170px] h-8 text-xs">
            <SelectValue placeholder="Tempo no estoque" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Qualquer tempo no estoque</SelectItem>
            <SelectItem value="ate_30">Até 30 dias</SelectItem>
            <SelectItem value="30_60">30 a 60 dias</SelectItem>
            <SelectItem value="60_90">60 a 90 dias</SelectItem>
            <SelectItem value="mais_90">Mais de 90 dias</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filtroStatusPublicacao}
          onValueChange={(v) => {
            setFiltroStatusPublicacao(v)
            setPage(1)
          }}
          disabled={filtroPlataforma === 'todas'}
        >
          <SelectTrigger className="w-[150px] h-8 text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Publicado e não publicado</SelectItem>
            <SelectItem value="publicado">Só publicados</SelectItem>
            <SelectItem value="nao_publicado">Só não publicados</SelectItem>
          </SelectContent>
        </Select>

        {(filtroPlataforma !== 'todas' ||
          filtroModalidade !== 'todas' ||
          filtroTempoEstoque !== 'todos' ||
          filtroStatusPublicacao !== 'todos') && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-gray-500"
            onClick={() => {
              setFiltroPlataforma('todas')
              setFiltroModalidade('todas')
              setFiltroTempoEstoque('todos')
              setFiltroStatusPublicacao('todos')
              setPage(1)
            }}
          >
            Limpar filtros
          </Button>
        )}
      </div>

      <ContadoresModalidadePanel />

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      ) : filteredVehicles.length === 0 ? (
        <div className="bg-white rounded-lg border text-center py-20 text-gray-500">
          {activePortalFilter
            ? 'Nenhum veículo publicado neste portal.'
            : 'Nenhum veículo encontrado.'}
        </div>
      ) : (
        <div className="bg-white rounded-lg border overflow-hidden">
          {filteredVehicles.map((v) => (
            <VehicleAccordion
              key={v.id}
              veiculo={v}
              plataformas={plataformas}
              situacoesOlx={situacoesOlx}
              isSelected={selectedIds.has(v.id)}
              onSelect={(c) => handleSelect(v.id, c)}
              onSync={handleSync}
              onUpdateAdType={handleUpdateAdType}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-sm text-gray-500">
            Página {page} de {totalPages} · {total} veículos
          </span>
          <div className="flex items-center gap-2">
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v))
                setPage(1)
              }}
            >
              <SelectTrigger className="w-[80px] h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-8">
        <div className="bg-white rounded-lg border p-4">
          <h2 className="text-sm font-bold text-gray-800 mb-3">Histórico de Erros</h2>
          <ErrorHistoryPanel />
        </div>
        <div className="bg-white rounded-lg border p-4">
          <h2 className="text-sm font-bold text-gray-800 mb-3">Monitoramento de Conversão</h2>
          <ConversionMonitor />
        </div>
      </div>

      <div className="bg-white rounded-lg border mt-8">
        <h2 className="text-sm font-bold text-gray-800 p-4 border-b">
          Log de sincronização por plataforma
        </h2>
        <Accordion type="multiple" className="px-4">
          {plataformas
            .filter((p) => PLATAFORMAS_COM_SYNC_REAL.includes(p.slug))
            .map((p) => (
              <AccordionItem key={p.slug} value={p.slug}>
                <AccordionTrigger>
                  <span className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.cor || '#999' }}
                    />
                    {p.nome}
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <PlatformSyncPanel platformSlug={p.slug} platformColor={p.cor || '#2563eb'} />
                  {/* 02/12/2026: o painel de catálogo/pendências do NaPista (com o
                      botão "Remapear") ficava só no bloco de plataformas SEM sync —
                      como o NaPista sincroniza, ele nunca aparecia (achado da Nina). */}
                  {p.slug === 'napista' && (
                    <div className="border-t pt-4 mt-4">
                      <NapistaCatalogPanel />
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          {plataformas
            .filter((p) => !PLATAFORMAS_COM_SYNC_REAL.includes(p.slug))
            .map((p) => (
              <AccordionItem key={p.slug} value={p.slug}>
                <AccordionTrigger>
                  <span className="flex items-center gap-2 text-gray-400">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.cor || '#999' }}
                    />
                    {p.nome}
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <p className="text-xs text-gray-500 px-1">
                    {p.slug === 'olx'
                      ? 'O cartão de cada veículo mostra a situação lida na própria OLX. O anúncio de carro vendido ou devolvido sai sozinho, em geral em até 20 minutos. Publicar e destacar ainda não é feito por esta tela.'
                      : `Sem integração real com ${p.nome} ainda — o botão de publicar aqui só marca uma flag interna, não avisa a plataforma. Nenhum anúncio é criado, atualizado ou removido lá de verdade.`}
                  </p>
                  {p.slug === 'olx' && (
                    <div className="border-t pt-4 mt-4">
                      <OlxConexaoPanel />
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
        </Accordion>
      </div>

      {showDiagnosis && (
        <div className="mt-8 animate-fade-in">
          <MLDiagnosisPanel />
        </div>
      )}

      <DryRunModal
        open={dryRunOpen}
        onOpenChange={setDryRunOpen}
        vehicleId={dryRunVehicleId}
        vehicleName={dryRunVehicleName}
      />

      <PreflightModal
        open={preflightOpen}
        onOpenChange={setPreflightOpen}
        results={preflightResults}
        onProceed={() => {
          setPreflightOpen(false)
          preflightProceedRef.current?.()
          preflightProceedRef.current = null
        }}
      />

      <SyncFailureModal
        open={failureModalOpen}
        onOpenChange={setFailureModalOpen}
        failures={syncFailures}
        onResolverMapeamento={(f) =>
          setMapeamentoAlvo({
            veiculoId: f.vehicleId,
            plataforma: f.platform as PlataformaMapeavel,
            nome: f.vehicleName,
          })
        }
      />

      <MapeamentoCatalogoDialog
        veiculoId={mapeamentoAlvo?.veiculoId ?? null}
        plataforma={mapeamentoAlvo?.plataforma ?? null}
        nomeVeiculo={mapeamentoAlvo?.nome}
        onClose={() => setMapeamentoAlvo(null)}
        onResolvido={reenviarAposMapeamento}
      />
    </div>
  )
}
