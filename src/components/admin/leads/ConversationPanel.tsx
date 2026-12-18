import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MiniaturaAnuncio } from './MiniaturaAnuncio'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { getCanalBadge } from '@/lib/lead-canal'
import { etapaDoLead } from '@/lib/lead-etapas'
import { getUltimaPausaIa } from '@/services/leads'
import { EVENTO_FOLLOWUPS, criarFollowup, dataHoraDoRetorno } from '@/services/followups'
import { mensagemErroAmigavel } from '@/lib/friendly-error'
import {
  MessageCircle,
  Phone,
  Send,
  Kanban,
  FilePlus,
  Calendar as CalendarIcon,
  Target,
  ImagePlus,
  Loader2,
  Pencil,
  RefreshCw,
  ArrowLeft,
  Plus,
  UserCheck,
  Sparkles,
  MoreVertical,
  Megaphone,
  Bot,
  ExternalLink,
  Trash2,
  Clock,
  AlertTriangle,
  UserCog,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { getWhatsAppLink } from '@/lib/whatsapp'
import { useAuth } from '@/hooks/use-auth'
import { usePermissoes } from '@/hooks/use-permissoes'
import { getOriginIcon } from '@/lib/lead-origin'
import { uploadToR2 } from '@/lib/r2-upload'
import { ACCEPT_IMAGEM_COM_HEIC, converterHeicParaJpeg } from '@/lib/heic-to-jpeg'
import { LeadFormModal } from '@/components/admin/leads/LeadFormModal'
import { rotuloVariavel } from '@/lib/whatsapp-templates-labels'
import { primeiroNome } from '@/lib/primeiro-nome'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  AvisoFalhaMensagem,
  IconeStatusMensagem,
  ReacaoMensagem,
} from '@/components/admin/leads/StatusMensagem'
import { assinaturaConversa, numeroSemEntrega } from '@/lib/whatsapp-status'
import { lerMarcadorArquivo } from '@/lib/lead-arquivo'
import { ArquivoDoLead } from '@/components/admin/leads/ArquivoDoLead'
import { GravadorAudio } from '@/components/admin/leads/GravadorAudio'
import { AudioDaConversa } from '@/components/admin/leads/AudioDaConversa'
import { VisualizadorFotos, type FotoDaConversa } from '@/components/admin/leads/VisualizadorFotos'
import { emBase64, type AudioPronto } from '@/lib/audio-ogg'
import { ehImagem } from '@/lib/lead-arquivo'
import {
  editarNotaInterna,
  excluirNotaInterna,
  marcarMensagemCorrigida,
} from '@/services/conversa-mensagens'

interface ConversationPanelProps {
  lead: any
  onBack?: () => void
  onLeadUpdated?: () => void
  // Celular (15/12/2026): os dados do lead não cabem ao lado do chat e abrem
  // numa gaveta; este botão aparece só quando a tela passa a função.
  onAbrirDados?: () => void
}

// Extraído de src/pages/admin/Leads.tsx (Fase 4 do plano "Clara ponta a
// ponta") pra ser reaproveitado também pela tela /admin/conversas, sem
// duplicar a lógica de chat.
export function ConversationPanel({
  lead,
  onBack,
  onLeadUpdated,
  onAbrirDados,
}: ConversationPanelProps) {
  const { user } = useAuth()
  const { toast } = useToast()
  const { nivel, setorNomes } = usePermissoes()
  const podeCriarTemplate = nivel === 'admin_master' || setorNomes.includes('Marketing')

  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  // "Resumo com IA" (08/12/2026): grava leads.ai_summary pela function resumir-lead.
  const [resumo, setResumo] = useState<string | null>(lead?.ai_summary ?? null)
  const [gerandoResumo, setGerandoResumo] = useState(false)
  useEffect(() => {
    setResumo(lead?.ai_summary ?? null)
  }, [lead?.id, lead?.ai_summary])

  const gerarResumo = async () => {
    setGerandoResumo(true)
    try {
      const { data, error } = await supabase.functions.invoke('resumir-lead', {
        body: { lead_id: lead.id },
      })
      if (error) {
        // Em resposta não-2xx o corpo real vem em error.context (Response).
        let motivo = 'Não foi possível gerar o resumo agora.'
        try {
          const corpo = await (error as any).context?.json?.()
          if (corpo?.error) motivo = corpo.error
        } catch {
          /* mantém a mensagem padrão */
        }
        toast({ title: 'Resumo não gerado', description: motivo, variant: 'destructive' })
        return
      }
      setResumo(data?.summary ?? null)
      onLeadUpdated?.()
    } finally {
      setGerandoResumo(false)
    }
  }
  const navigate = useNavigate()
  // "IA pausada por <quem> em <data>" (como no Skalo): vem do histórico do lead (lead_eventos).
  const [pausaIa, setPausaIa] = useState<{ por: string; em: string } | null>(null)
  useEffect(() => {
    setPausaIa(null)
    if (!lead?.id || lead.ai_enabled !== false) return
    let ativo = true
    getUltimaPausaIa(lead.id).then((p) => {
      if (ativo) setPausaIa(p)
    })
    return () => {
      ativo = false
    }
  }, [lead?.id, lead?.ai_enabled])

  const alternarIa = async () => {
    const novo = lead.ai_enabled === false
    const { error } = await supabase.from('leads').update({ ai_enabled: novo }).eq('id', lead.id)
    if (error) {
      toast({
        title: 'Não foi possível mudar a IA',
        description: error.message,
        variant: 'destructive',
      })
      return
    }
    toast({ title: novo ? 'IA ativada para este lead' : 'IA pausada para este lead' })
    onLeadUpdated?.()
  }

  // Arquivar não apaga nada: só esconde a conversa da lista até o cliente escrever de novo.
  const arquivarConversa = async () => {
    const arquivar = !lead.conversa_arquivada_em
    const { error } = await supabase
      .from('leads')
      .update({ conversa_arquivada_em: arquivar ? new Date().toISOString() : null })
      .eq('id', lead.id)
    if (error) {
      toast({
        title: 'Não foi possível arquivar a conversa',
        description: error.message,
        variant: 'destructive',
      })
      return
    }
    toast({ title: arquivar ? 'Conversa arquivada' : 'Conversa restaurada' })
    onLeadUpdated?.()
  }

  const [carregouConversa, setCarregouConversa] = useState(false)
  useEffect(() => {
    setCarregouConversa(false)
  }, [lead?.id])
  const [message, setMessage] = useState('')
  const [isInternalNote, setIsInternalNote] = useState(false)
  const [conversation, setConversation] = useState<any[]>([])
  // 17/12/2026: editar/excluir nota interna e corrigir mensagem já enviada.
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [textoEdicao, setTextoEdicao] = useState('')
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)
  const [corrigindo, setCorrigindo] = useState<any>(null)
  const [textoCorrecao, setTextoCorrecao] = useState('')
  const [enviandoCorrecao, setEnviandoCorrecao] = useState(false)
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false)
  const preSelecionarTemplate = useRef<string | null>(null)
  const [templates, setTemplates] = useState<any[]>([])
  // Templates já enviados à Meta que ainda não foram aprovados (ou foram recusados).
  const [templatesPendentes, setTemplatesPendentes] = useState<any[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [templateSelecionado, setTemplateSelecionado] = useState<any>(null)
  const [valoresVariaveis, setValoresVariaveis] = useState<Record<number, string>>({})
  const [enviandoTemplate, setEnviandoTemplate] = useState(false)
  const [criandoTemplate, setCriandoTemplate] = useState(false)
  const [novoNome, setNovoNome] = useState('')
  const [novaCategoria, setNovaCategoria] = useState('MARKETING')
  const [novoCorpo, setNovoCorpo] = useState('')
  const [novosExemplos, setNovosExemplos] = useState<Record<number, string>>({})
  const [salvandoTemplate, setSalvandoTemplate] = useState(false)
  const [followupDate, setFollowupDate] = useState<Date | undefined>(new Date())
  const [followupHora, setFollowupHora] = useState('09:00')
  const [followupAberto, setFollowupAberto] = useState(false)
  const [agendandoFollowup, setAgendandoFollowup] = useState(false)
  const [enviandoImagem, setEnviandoImagem] = useState(false)
  // 18/12/2026: índice da foto aberta no visualizador (null = fechado).
  const [fotoAberta, setFotoAberta] = useState<number | null>(null)
  const [nomeAtendente, setNomeAtendente] = useState('')

  useEffect(() => {
    if (lead?.id) {
      loadConversation(lead.id)
      marcarComoLida(lead.id)
    }
  }, [lead?.id])

  // Nome de quem está logado, pra preencher a frase padrão de "assumir
  // conversa" (17/09/2026) — sempre da conta de quem já está autenticado,
  // nunca um seletor manual (cada atendente tem login próprio, sem risco de
  // mandar em nome de outra pessoa).
  useEffect(() => {
    if (!user) return
    supabase
      .from('usuarios')
      .select('nome')
      .eq('id', user.id)
      .single()
      .then(({ data }) => setNomeAtendente(data?.nome || ''))
  }, [user])

  useEffect(() => {
    if (!lead?.id) return

    const messagesChannel = supabase
      .channel(`conversation-panel-${lead.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'conversation_history',
          filter: `lead_id=eq.${lead.id}`,
        },
        (payload) => {
          setConversation((prev) =>
            prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new],
          )
          marcarComoLida(lead.id)
        },
      )
      // Status de entrega (entregue/lido/falhou) e reação do cliente chegam como UPDATE
      // da mesma linha da mensagem (receive-leads grava pelo wamid).
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'conversation_history',
          filter: `lead_id=eq.${lead.id}`,
        },
        (payload) => {
          setConversation((prev) =>
            prev.map((m) => (m.id === payload.new.id ? { ...m, ...payload.new } : m)),
          )
        },
      )
      .subscribe()

    // Rede de proteção: se o Realtime cair em silêncio (rede, aba em segundo plano),
    // o painel ainda se atualiza sozinho a cada 10 s enquanto a aba está visível.
    const recarregar = setInterval(() => {
      if (!document.hidden) loadConversation(lead.id)
    }, 10000)

    return () => {
      clearInterval(recarregar)
      supabase.removeChannel(messagesChannel)
    }
  }, [lead?.id])

  useEffect(() => {
    if (isTemplateModalOpen) {
      setTemplateSelecionado(null)
      setValoresVariaveis({})
      setCriandoTemplate(false)
      setNovoNome('')
      setNovaCategoria('MARKETING')
      setNovoCorpo('')
      setNovosExemplos({})
      // Atalho "Retomar conversa": depois de carregar a lista, já abre o formulário desse template.
      const nomePreSelecionado = preSelecionarTemplate.current
      preSelecionarTemplate.current = null
      carregarTemplates().then((lista) => {
        const t = nomePreSelecionado && lista.find((x: any) => x.nome === nomePreSelecionado)
        if (t) abrirTemplate(t)
      })
    }
  }, [isTemplateModalOpen])

  const variaveisNovoTemplate = [...novoCorpo.matchAll(/\{\{(\d+)\}\}/g)]
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b)

  // Etapa 3 do plano de templates (15/09/2026) — envia direto pra
  // aprovação da Meta. Não é instantâneo: fica PENDING até a Meta revisar
  // (minutos a alguns dias), o status real só aparece depois de clicar
  // "Atualizar" na lista.
  const criarTemplate = async () => {
    const exemplosFaltando = variaveisNovoTemplate.some((v) => !novosExemplos[v]?.trim())
    if (exemplosFaltando) {
      toast({
        title: 'Preencha um exemplo pra cada variável',
        description: 'A Meta exige isso pra revisar o template.',
        variant: 'destructive',
      })
      return
    }
    setSalvandoTemplate(true)
    try {
      const { data, error } = await supabase.functions.invoke('create-whatsapp-template', {
        body: {
          nome: novoNome.trim(),
          categoria: novaCategoria,
          corpo: novoCorpo.trim(),
          exemplos: variaveisNovoTemplate.map((v) => novosExemplos[v]),
        },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      toast({
        title: `Enviado pra aprovação da Meta como ${novaCategoria === 'MARKETING' ? 'Marketing' : 'Utility'}!`,
        description:
          'Pode levar de minutos a alguns dias. Clique em "Atualizar" mais tarde pra ver o status.',
      })
      setCriandoTemplate(false)
      await carregarTemplates()
    } catch (err: any) {
      toast({ title: 'Erro ao criar template', description: err.message, variant: 'destructive' })
    } finally {
      setSalvandoTemplate(false)
    }
  }

  // Só templates aprovados e em pt_BR — hello_world é o template de teste
  // padrão que toda conta nova do WhatsApp Business já vem com, sem uso
  // real (mostrar ele pro vendedor só confunde).
  const carregarTemplates = async () => {
    const { data } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('status', 'APPROVED')
      .neq('idioma', 'en_US')
      .order('nome')
    // 15/12/2026 (Dryka, padrão "Adriana"): quando a versão com Adriana de um modelo já está
    // aprovada (ex.: atendimento_luiz_adriana), a antiga que diz "Clara" sai da lista de envio.
    const nomesAprovados = new Set((data ?? []).map((t) => t.nome))
    const aprovados = (data ?? []).filter((t) => {
      const base = t.nome.replace(/_clara$/, '')
      return t.nome.endsWith('_adriana') || !nomesAprovados.has(`${base}_adriana`)
    })
    setTemplates(aprovados)

    // 07/12/2026: template recém-criado fica PENDING na Meta e sumia da tela (parecia que não
    // tinha salvo). Mostra os não aprovados numa seção à parte, só para acompanhamento.
    const { data: naoAprovados } = await supabase
      .from('whatsapp_templates')
      .select('id, nome, corpo, status, categoria, created_at')
      .neq('status', 'APPROVED')
      .neq('idioma', 'en_US')
      .order('created_at', { ascending: false })
      .limit(20)
    if (naoAprovados) setTemplatesPendentes(naoAprovados)
    return aprovados
  }

  // Etapa 1 do plano de templates (15/09/2026) — puxa da Meta o que foi
  // aprovado/rejeitado e atualiza a tabela antes de recarregar a lista.
  const atualizarTemplates = async () => {
    setLoadingTemplates(true)
    try {
      await supabase.functions.invoke('sync-whatsapp-templates')
      await carregarTemplates()
    } catch (err: any) {
      toast({
        title: 'Erro ao atualizar templates',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setLoadingTemplates(false)
    }
  }

  const abrirTemplate = (t: any) => {
    if (!t.variaveis || t.variaveis.length === 0) {
      enviarTemplate(t, {})
      return
    }
    setTemplateSelecionado(t)
    const iniciais: Record<number, string> = {}
    t.variaveis.forEach((v: number) => {
      iniciais[v] = rotuloVariavel(t.nome, v) === 'Nome do cliente' ? primeiroNome(lead?.nome) : ''
    })
    setValoresVariaveis(iniciais)
  }

  // Manda como mensagem de template de verdade (action:'template'), não
  // como texto livre — funciona mesmo se o cliente não responde há mais de
  // 24h, diferente de mensagem de texto comum que a Meta recusa nesse caso.
  const enviarTemplate = async (t: any, valores: Record<number, string>) => {
    if (!lead?.telefone) {
      toast({ title: 'Lead sem telefone cadastrado', variant: 'destructive' })
      return
    }
    const cleanPhone = lead.telefone.replace(/\D/g, '')
    if (cleanPhone.length < 10) {
      toast({ title: 'Número inválido', variant: 'destructive' })
      return
    }
    if (!confirmarEnvioSemEntrega()) return

    const variaveisOrdenadas = [...(t.variaveis || [])].sort((a, b) => a - b)
    const components =
      variaveisOrdenadas.length > 0
        ? [
            {
              type: 'body',
              parameters: variaveisOrdenadas.map((v) => ({
                type: 'text',
                text: valores[v] || '',
              })),
            },
          ]
        : []
    let textoFinal = t.corpo
    variaveisOrdenadas.forEach((v) => {
      textoFinal = textoFinal.replace(`{{${v}}}`, valores[v] || `{{${v}}}`)
    })

    setEnviandoTemplate(true)
    try {
      const { error } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          action: 'template',
          to: cleanPhone,
          templateName: t.nome,
          components,
          text: textoFinal,
          leadId: lead.id,
          origem: 'atendente',
        },
      })
      if (error) throw error
      toast({ title: 'Template enviado!' })
      await loadConversation(lead.id)
      setIsTemplateModalOpen(false)
      setTemplateSelecionado(null)
    } catch (err: any) {
      toast({ title: 'Erro ao enviar template', description: err.message, variant: 'destructive' })
    } finally {
      setEnviandoTemplate(false)
    }
  }

  const loadConversation = async (leadId: string) => {
    const { data } = await supabase
      .from('conversation_history')
      .select('*')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: true })
    // Só troca o estado se algo mudou (mensagem nova, status ou reação): evita redesenhar à toa.
    if (data) {
      setConversation((prev) =>
        assinaturaConversa(prev) === assinaturaConversa(data) ? prev : data,
      )
      setCarregouConversa(true)
    }
  }

  // Indicador de não lida (Fase 4, item 3 do plano): grava quando um humano
  // abriu essa conversa, pra comparar depois com a mensagem mais recente.
  const marcarComoLida = async (leadId: string) => {
    await supabase
      .from('leads')
      .update({ ultima_leitura_humana: new Date().toISOString() })
      .eq('id', leadId)
  }

  // 10/11/2026 (achado real, caso Janetty): o envio falhava em silêncio e a mensagem enviada
  // só aparecia se o Realtime avisasse. Agora toda falha vira aviso vermelho e o texto fica na caixa.
  const avisarFalhaEnvio = async (error: any) => {
    let detalhe: string = error?.message || 'Falha desconhecida ao enviar.'
    try {
      const corpo = await error?.context?.json?.()
      const erroMeta = corpo?.details?.error
      if (erroMeta) {
        detalhe = `${erroMeta.message || 'A Meta recusou o envio'}${erroMeta.code ? ` (código ${erroMeta.code})` : ''}`
      }
    } catch {
      // corpo da resposta ilegível: fica a mensagem genérica acima
    }
    toast({ title: 'Mensagem NÃO enviada', description: detalhe, variant: 'destructive' })
  }

  // ---- Editar / excluir nota interna e corrigir mensagem enviada (17/12/2026) ----
  // A trava de verdade está no banco (gatilho conversation_history_trava_edicao); aqui só
  // decide quais botões aparecem.
  const podeMexerNaNota = (msg: any) =>
    msg.sender === 'internal_note' &&
    !!msg.autor_id &&
    !msg.excluida_em &&
    (msg.autor_id === user?.id || nivel === 'admin_master' || nivel === 'gerente')

  // A API do WhatsApp não edita nem apaga mensagem já entregue: dá para "corrigir", mandando
  // o texto certo como resposta à mensagem errada.
  const podeCorrigir = (msg: any) => {
    const t = String(msg.message_text || '')
    return (
      msg.sender === 'human' &&
      !msg.corrigida_em &&
      !!lead?.telefone &&
      msg.status_envio !== 'falhou' &&
      !t.startsWith('[IMAGEM]') &&
      !t.startsWith('[Documento') &&
      !t.startsWith('[Card do') &&
      !t.startsWith('[Localiza') &&
      !lerMarcadorArquivo(t)
    )
  }

  const salvarEdicaoNota = async (id: string) => {
    const texto = textoEdicao.trim()
    if (!texto) {
      toast({ title: 'A nota não pode ficar vazia', variant: 'destructive' })
      return
    }
    setSalvandoEdicao(true)
    const { data, error } = await editarNotaInterna(id, texto)
    setSalvandoEdicao(false)
    if (error || !data?.length) {
      toast({
        title: 'Não foi possível editar a nota',
        description: error
          ? mensagemErroAmigavel(error)
          : 'Você não tem permissão para editar esta nota.',
        variant: 'destructive',
      })
      return
    }
    setEditandoId(null)
    setTextoEdicao('')
    toast({ title: 'Nota editada' })
    await loadConversation(lead.id)
  }

  const excluirNota = async (id: string) => {
    if (
      !window.confirm('Excluir esta nota interna? Ela some do chat (o registro fica guardado).')
    ) {
      return
    }
    const { data, error } = await excluirNotaInterna(id)
    if (error || !data?.length) {
      toast({
        title: 'Não foi possível excluir a nota',
        description: error
          ? mensagemErroAmigavel(error)
          : 'Você não tem permissão para excluir esta nota.',
        variant: 'destructive',
      })
      return
    }
    toast({ title: 'Nota excluída' })
    await loadConversation(lead.id)
  }

  const abrirCorrecao = (msg: any) => {
    setCorrigindo(msg)
    setTextoCorrecao(String(msg.message_text || ''))
  }

  const enviarCorrecao = async () => {
    const texto = textoCorrecao.trim()
    if (!corrigindo || !texto || !lead?.telefone) return
    if (janelaFechadaCorrecao) {
      toast({
        title: 'Janela de 24 h encerrada',
        description: 'O WhatsApp só aceita template agora, então não dá para mandar a correção.',
        variant: 'destructive',
      })
      return
    }
    if (!confirmarEnvioSemEntrega()) return
    setEnviandoCorrecao(true)
    try {
      const { data, error } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          action: 'text',
          to: lead.telefone.replace(/\D/g, ''),
          text: `*Correção:* ${texto}`,
          leadId: lead.id,
          origem: 'atendente',
          responderA: corrigindo.wamid || undefined,
        },
      })
      if (error || data?.error) {
        await avisarFalhaEnvio(error || { message: data?.error })
        return
      }
      const marca = await marcarMensagemCorrigida(corrigindo.id)
      if (marca.error) {
        // A correção já foi enviada; só a etiqueta "corrigida" falhou. Não é grave.
        toast({
          title: 'Correção enviada',
          description: 'Não consegui marcar a mensagem antiga como corrigida.',
        })
      } else {
        toast({ title: 'Correção enviada ao cliente' })
      }
      setCorrigindo(null)
      setTextoCorrecao('')
      await loadConversation(lead.id)
    } finally {
      setEnviandoCorrecao(false)
    }
  }

  const sendMessage = async () => {
    if (!message.trim() || !lead) return
    try {
      if (isInternalNote) {
        await supabase
          .from('conversation_history')
          .insert([{ lead_id: lead.id, sender: 'internal_note', message_text: message }])
        setMessage('')
        setIsInternalNote(false)
        await loadConversation(lead.id)
        return
      }

      if (lead.telefone) {
        const cleanPhone = lead.telefone.replace(/\D/g, '')
        if (cleanPhone.length < 10) {
          toast({ title: 'Número inválido', variant: 'destructive' })
          return
        }
        // Passadas 24 h da última mensagem do cliente a Meta recusa texto livre (erro 131047): em vez de
        // tentar e falhar, leva o atendente ao template. O texto digitado fica no campo.
        if (janelaFechada) {
          toast({
            title: 'Janela de 24 h encerrada',
            description: 'O WhatsApp só aceita template agora. Escolha um para retomar a conversa.',
          })
          preSelecionarTemplate.current = 'retomar_conversa'
          setIsTemplateModalOpen(true)
          return
        }
        if (!confirmarEnvioSemEntrega()) return
        const { data, error } = await supabase.functions.invoke('send-whatsapp', {
          body: {
            action: 'text',
            to: cleanPhone,
            text: message,
            leadId: lead.id,
            origem: 'atendente',
          },
        })
        if (error || data?.error) {
          await avisarFalhaEnvio(error || { message: data?.error })
          return
        }
        if (data?.ia_desligada_agora) {
          toast({
            title: 'Clara pausada pra este lead',
            description:
              'Você assumiu a conversa por texto. Se o cliente escrever e ficar 2 h sem resposta, a Clara volta sozinha. Para desligar de vez, use o botão da Clara.',
          })
        }
      } else {
        await supabase
          .from('conversation_history')
          .insert([{ lead_id: lead.id, sender: 'human', message_text: message }])
      }
      setMessage('')
      // Mostra na hora a mensagem enviada, sem depender do Realtime.
      await loadConversation(lead.id)
    } catch (err: any) {
      toast({ title: 'Erro ao enviar', description: err.message, variant: 'destructive' })
    }
  }

  // Achado 23/08/2026 (a pedido da Adriana): o painel nunca teve como o
  // atendente mandar uma foto pro cliente — send-whatsapp já sabia mandar
  // imagem (a Clara usa isso pra fotos de veículo), só faltava essa UI.
  const enviarImagem = async (arquivo: File) => {
    if (!lead?.telefone) {
      toast({ title: 'Lead sem telefone cadastrado', variant: 'destructive' })
      return
    }
    const cleanPhone = lead.telefone.replace(/\D/g, '')
    if (cleanPhone.length < 10) {
      toast({ title: 'Número inválido', variant: 'destructive' })
      return
    }
    if (!confirmarEnvioSemEntrega()) return
    setEnviandoImagem(true)
    try {
      // HEIC/HEIF (iPhone) vira JPEG no navegador: a Meta só aceita JPEG/PNG.
      const file = await converterHeicParaJpeg(arquivo)
      const ext = file.name.split('.').pop() || 'jpg'
      const fileName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`
      // Bucket 'media' (padrão de uploadToR2) — get-r2-presigned-url só
      // aceita uma lista fechada de buckets, sem 'leads-anexos' nela.
      const { publicUrl } = await uploadToR2(file, fileName, file.type, 'media')

      const { error } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          action: 'image',
          to: cleanPhone,
          documentUrl: publicUrl,
          text: '',
          leadId: lead.id,
          origem: 'atendente',
        },
      })
      if (error) throw error
      await loadConversation(lead.id)
    } catch (err: any) {
      toast({ title: 'Erro ao enviar imagem', description: err.message, variant: 'destructive' })
    } finally {
      setEnviandoImagem(false)
    }
  }

  // 18/12/2026 (pedido da Adriana): áudio gravado no chat vai como MENSAGEM DE VOZ (OGG/OPUS).
  // O arquivo segue para a function send-whatsapp, que manda à Meta e guarda uma cópia no bucket
  // PRIVADO do lead (para a equipe ouvir depois). Como resposta de texto, assume a conversa (pausa a IA).
  const enviarAudio = async (audio: AudioPronto): Promise<boolean> => {
    if (!lead?.telefone) {
      toast({ title: 'Lead sem telefone cadastrado', variant: 'destructive' })
      return false
    }
    const cleanPhone = lead.telefone.replace(/\D/g, '')
    if (cleanPhone.length < 10) {
      toast({ title: 'Número inválido', variant: 'destructive' })
      return false
    }
    if (!confirmarEnvioSemEntrega()) return false
    try {
      const { data, error } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          action: 'audio',
          to: cleanPhone,
          leadId: lead.id,
          origem: 'atendente',
          audioBase64: emBase64(audio.bytes),
          audioMime: audio.mime,
        },
      })
      if (error) {
        let motivo = 'Tente de novo em instantes.'
        try {
          const corpo = await (error as any).context?.json?.()
          if (corpo?.motivo) motivo = corpo.motivo
          else if (corpo?.details?.error?.message) motivo = 'O WhatsApp recusou o áudio.'
        } catch {
          /* mantém a mensagem padrão */
        }
        toast({ title: 'Áudio não enviado', description: motivo, variant: 'destructive' })
        return false
      }
      if (data?.ia_desligada_agora) {
        toast({ title: 'Áudio enviado', description: 'A IA foi pausada: você assumiu a conversa.' })
      }
      await loadConversation(lead.id)
      return true
    } catch (err: any) {
      toast({
        title: 'Áudio não enviado',
        description: mensagemErroAmigavel(err),
        variant: 'destructive',
      })
      return false
    }
  }

  // 16/12/2026: o retorno passa a ter HORA e vira aviso de verdade (sino + celular) na hora
  // combinada, pela rotina avisar_followups_vencidos(). Antes gravava sem conferir o erro e
  // mostrava "sucesso" mesmo quando falhava.
  const scheduleFollowup = async () => {
    if (!lead || !followupDate) return
    const quando = dataHoraDoRetorno(followupDate, followupHora)
    if (!quando) {
      toast({ title: 'Informe a hora do retorno (ex.: 09:00).', variant: 'destructive' })
      return
    }
    if (quando.getTime() < Date.now() - 60 * 1000) {
      toast({
        title: 'Essa data e hora já passaram. Escolha um horário futuro.',
        variant: 'destructive',
      })
      return
    }
    setAgendandoFollowup(true)
    const { error } = await criarFollowup({
      leadId: lead.id,
      quando,
      responsavelId: user?.id ?? null,
    })
    setAgendandoFollowup(false)
    if (error) {
      toast({
        title: 'Não foi possível agendar o retorno',
        description: mensagemErroAmigavel(error),
        variant: 'destructive',
      })
      return
    }
    setFollowupAberto(false)
    window.dispatchEvent(new Event(EVENTO_FOLLOWUPS))
    toast({
      title: 'Retorno agendado',
      description: `Você será avisado em ${quando.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.`,
    })
  }

  if (!lead) {
    return (
      <div className="flex-1 min-w-0 md:min-w-[400px] flex items-center justify-center text-muted-foreground bg-muted/50 h-full">
        <Target className="w-12 h-12 opacity-20 mr-2" /> Selecione uma conversa
      </div>
    )
  }

  // Janela de 24 h do WhatsApp: mensagem livre só até 24 h depois da última mensagem do cliente.
  const ultimaDoCliente = [...conversation].reverse().find((m) => m.sender === 'client')
  const janelaAberta =
    !!ultimaDoCliente &&
    Date.now() - new Date(ultimaDoCliente.created_at).getTime() < 24 * 60 * 60 * 1000
  const janelaFechada = carregouConversa && !!lead.telefone && !janelaAberta && !isInternalNote
  const janelaFechadaCorrecao = carregouConversa && !!lead.telefone && !janelaAberta
  // 11/12/2026: número que a Meta já recusou (131026/130472) e nunca recebeu nada.
  const avisoEntrega = lead.telefone ? numeroSemEntrega(conversation) : null
  // Não bloqueia: o cliente pode ter trocado de aparelho. Só pede confirmação antes de insistir.
  const confirmarEnvioSemEntrega = () =>
    !avisoEntrega ||
    window.confirm(`${avisoEntrega.titulo}.\n\n${avisoEntrega.detalhe}\n\nEnviar mesmo assim?`)

  // Mensagens que aparecem na tela (mesmo filtro da lista abaixo).
  const mensagensVisiveis = conversation.filter(
    (m) =>
      !m.excluida_em &&
      !(m.sender === 'internal_note' && String(m.message_text).startsWith('midia_enviada:')),
  )
  // 18/12/2026: todas as fotos da conversa, na ordem, para o visualizador passar de uma à outra.
  const fotosDaConversa: FotoDaConversa[] = []
  const indiceDaFoto = new Map<number, number>()
  mensagensVisiveis.forEach((m, i) => {
    const texto = String(m.message_text ?? '')
    const arq = lerMarcadorArquivo(texto)
    if (arq && ehImagem(arq.mime)) {
      indiceDaFoto.set(i, fotosDaConversa.length)
      fotosDaConversa.push({
        tipo: 'privada',
        caminho: arq.caminho,
        nome: arq.nome,
        legenda: arq.legenda,
      })
    } else if (texto.startsWith('[IMAGEM]')) {
      const [primeira, ...resto] = texto.slice('[IMAGEM]'.length).split('\n')
      if (/^https:\/\//.test(primeira)) {
        indiceDaFoto.set(i, fotosDaConversa.length)
        fotosDaConversa.push({ tipo: 'url', url: primeira, legenda: resto.join('\n').trim() })
      }
    }
  })
  // 18/12/2026: "Ligar" abre o discador do aparelho de quem atende (decisão da Adriana).
  const digitosTelefone = String(lead.telefone ?? '').replace(/\D/g, '')
  const telefoneParaLigar =
    digitosTelefone.length === 10 || digitosTelefone.length === 11
      ? `+55${digitosTelefone}`
      : digitosTelefone.length >= 12
        ? `+${digitosTelefone}`
        : null

  return (
    <div className="flex-1 min-w-0 md:min-w-[400px] flex flex-col bg-card h-full relative">
      <div className="p-3 border-b bg-card flex flex-wrap justify-between items-center gap-2 shadow-sm shrink-0">
        <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
          {onBack && (
            <Button
              size="icon"
              variant="ghost"
              className="md:hidden h-9 w-9 -ml-1 shrink-0"
              onClick={onBack}
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}
          <Avatar className="h-10 w-10 border shrink-0 hidden sm:flex">
            <AvatarFallback className="bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold">
              {lead.nome?.substring(0, 2).toUpperCase() || 'U'}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h3 className="font-bold flex items-center gap-2 flex-wrap">
              <span className="truncate">{lead.nome}</span>
              <Badge
                className={cn(
                  'text-[10px] h-4 px-1.5 font-medium',
                  getCanalBadge(lead.origem, lead.source).className,
                )}
              >
                {getCanalBadge(lead.origem, lead.source).label}
              </Badge>
              <Badge
                className={cn('text-[10px] h-4 px-1.5 font-medium', etapaDoLead(lead.status).badge)}
              >
                {etapaDoLead(lead.status).title}
              </Badge>
            </h3>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="w-3 h-3" /> {lead.telefone || 'Sem telefone'}
            </span>
            <span
              className={cn(
                'mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium',
                lead.ai_enabled === false
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-green-700 dark:text-green-400',
              )}
            >
              <Bot className="w-3 h-3" />
              {lead.ai_enabled === false
                ? pausaIa
                  ? `IA pausada por ${pausaIa.por} em ${new Date(pausaIa.em).toLocaleString(
                      'pt-BR',
                      {
                        timeZone: 'America/Sao_Paulo',
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      },
                    )}`
                  : 'IA pausada'
                : 'IA ativa'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onBack && (
            <Button size="sm" variant="outline" onClick={onBack} className="hidden md:inline-flex">
              <Kanban className="w-4 h-4 mr-2" /> Voltar ao Board
            </Button>
          )}
          {onAbrirDados && (
            <Button size="sm" variant="outline" onClick={onAbrirDados} className="md:hidden">
              <UserCog className="w-4 h-4 mr-1.5" /> Dados
            </Button>
          )}
          {telefoneParaLigar && (
            <Button size="sm" variant="outline" asChild title="Ligar para o cliente pelo telefone">
              <a href={`tel:${telefoneParaLigar}`} aria-label="Ligar para o cliente">
                <Phone className="w-4 h-4 md:mr-2" />
                <span className="hidden md:inline">Ligar</span>
              </a>
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={gerarResumo}
            disabled={gerandoResumo}
            title="Resumo com IA"
          >
            {gerandoResumo ? (
              <Loader2 className="w-4 h-4 md:mr-2 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 md:mr-2" />
            )}
            <span className="hidden md:inline">Resumo com IA</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="outline" className="h-8 w-8" title="Mais opções">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={() => navigate(`/admin/crm?lead_id=${lead.id}`)}>
                <Kanban className="w-4 h-4 mr-2" /> Abrir no pipeline
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setIsEditModalOpen(true)}>
                <Pencil className="w-4 h-4 mr-2" /> Abrir detalhes do lead
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setIsTemplateModalOpen(true)}>
                <FilePlus className="w-4 h-4 mr-2" /> Enviar template WA
              </DropdownMenuItem>
              <DropdownMenuItem onClick={alternarIa}>
                <Bot className="w-4 h-4 mr-2" />
                {lead.ai_enabled === false ? 'Ativar IA' : 'Pausar IA'}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!lead.telefone}
                onClick={() =>
                  lead.telefone && window.open(getWhatsAppLink('Olá!', lead.telefone), '_blank')
                }
              >
                <MessageCircle className="w-4 h-4 mr-2" /> Abrir no WhatsApp
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={arquivarConversa}>
                <Trash2 className="w-4 h-4 mr-2" />{' '}
                {lead.conversa_arquivada_em ? 'Restaurar conversa' : 'Arquivar conversa'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {lead.possivel_propaganda && (
        <div
          role="alert"
          className="px-4 py-2 border-b bg-orange-100 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200 text-sm flex gap-2 items-start shrink-0"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-orange-600" />
          <span>
            <strong>Possível propaganda de fornecedor</strong>, não parece um comprador. A Adriana
            não responde este lead. Confira a mensagem e, se for propaganda, marque o lead como
            perdido.
          </span>
        </div>
      )}

      {(lead.anuncio_titulo || lead.anuncio_texto || lead.anuncio_thumbnail_url) && (
        <div className="px-4 py-2 border-b bg-indigo-50 dark:bg-indigo-950/30 flex gap-3 items-start shrink-0">
          {lead.anuncio_thumbnail_url && (
            <MiniaturaAnuncio
              imagem={lead.anuncio_thumbnail_url}
              titulo={lead.anuncio_titulo}
              texto={lead.anuncio_texto}
              video={lead.anuncio_video_url}
            />
          )}
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1">
              <Megaphone className="w-3.5 h-3.5" /> Esta conversa foi iniciada em um anúncio da Meta
            </p>
            {lead.anuncio_titulo && <p className="font-medium mt-0.5">{lead.anuncio_titulo}</p>}
            {lead.anuncio_texto && (
              <p className="text-muted-foreground line-clamp-3 mt-0.5">{lead.anuncio_texto}</p>
            )}
            {lead.anuncio_video_url && (
              <a
                href={lead.anuncio_video_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 mt-1 text-blue-600 dark:text-blue-400 hover:underline"
              >
                Ver anúncio <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}

      {(resumo || lead.ai_score != null) && (
        <div className="px-4 py-2 border-b bg-muted text-xs text-muted-foreground space-y-1">
          {lead.ai_score != null && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-foreground">
                Nota {lead.ai_score}/100
                {lead.temperatura ? ` · ${lead.temperatura}` : ''}
              </span>
              {Array.isArray(lead.score_detalhe) &&
                lead.score_detalhe.map((l: { motivo: string; pontos: number }) => (
                  <span key={l.motivo} className="text-muted-foreground">
                    {l.motivo} {l.pontos > 0 ? `+${l.pontos}` : l.pontos}
                  </span>
                ))}
            </div>
          )}
          {resumo && <p className="whitespace-pre-line text-foreground">{resumo}</p>}
        </div>
      )}

      <Dialog
        open={!!corrigindo}
        onOpenChange={(aberto) => {
          if (!aberto && !enviandoCorrecao) {
            setCorrigindo(null)
            setTextoCorrecao('')
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Corrigir mensagem enviada</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            O WhatsApp não permite editar nem apagar uma mensagem que já chegou ao cliente. O texto
            certo vai como uma nova mensagem, respondendo à errada, começando com
            &quot;Correção:&quot;. A mensagem antiga fica riscada aqui no CRM.
          </p>
          <Textarea
            value={textoCorrecao}
            onChange={(e) => setTextoCorrecao(e.target.value)}
            className="min-h-[120px]"
            aria-label="Texto corrigido"
          />
          {janelaFechadaCorrecao && (
            <p className="text-sm text-destructive">
              Passaram-se mais de 24 h desde a última mensagem do cliente: o WhatsApp só aceita
              template agora, então a correção não pode ser enviada.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setCorrigindo(null)
                setTextoCorrecao('')
              }}
              disabled={enviandoCorrecao}
            >
              Cancelar
            </Button>
            <Button
              onClick={enviarCorrecao}
              disabled={enviandoCorrecao || !textoCorrecao.trim() || janelaFechadaCorrecao}
            >
              {enviandoCorrecao ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Enviar correção
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <LeadFormModal
        open={isEditModalOpen}
        onOpenChange={setIsEditModalOpen}
        lead={lead}
        onSuccess={() => onLeadUpdated?.()}
      />

      <ScrollArea className="flex-1 p-4 bg-muted/30">
        <div className="max-w-3xl mx-auto space-y-4">
          {mensagensVisiveis
            // Marcas que a Clara grava para não repetir mídia: não são notas da equipe.
            // 17/12/2026: nota excluída pela equipe fica guardada no banco, mas some da tela.
            .map((msg, idx) => {
              const isInternal = msg.sender === 'internal_note'
              const isBot = msg.sender === 'bot'
              // 18/12/2026: o áudio do cliente chega como '[ÁUDIO] "transcrição"' (receive-leads);
              // a checagem antiga só olhava '[AUDIO]' sem acento e nunca casava.
              const textoMsg = String(msg.message_text ?? '')
              const isAudio =
                !!msg.audio_caminho ||
                textoMsg.includes('[AUDIO]') ||
                textoMsg.startsWith('[ÁUDIO]')
              const textClean = textoMsg
                .replace('[AUDIO]', '')
                .replace(/^\[ÁUDIO\]\s*/, '')
                .trim()
              const indiceFoto = indiceDaFoto.get(idx)
              // Imagem recebida do cliente (achado 23/08/2026 — antes sumia
              // em silêncio, corrigido em receive-leads). Formato:
              // "[IMAGEM]<url>" + legenda opcional numa linha depois.
              // 12/12/2026: foto/documento do cliente no bucket privado ("[ARQUIVO]...").
              const arquivoDoCliente = lerMarcadorArquivo(msg.message_text)
              const isImage = msg.message_text.startsWith('[IMAGEM]')
              const imageUrl = isImage
                ? msg.message_text.slice('[IMAGEM]'.length).split('\n')[0]
                : ''
              const imageCaption = isImage
                ? msg.message_text.slice('[IMAGEM]'.length + imageUrl.length).trim()
                : ''

              return (
                <div
                  key={idx}
                  className={cn(
                    'max-w-[85%] p-3 shadow-sm border border-border flex flex-col',
                    isInternal
                      ? 'self-center bg-yellow-50 dark:bg-yellow-950/40 rounded-2xl w-[90%] border-yellow-200 dark:border-yellow-800'
                      : isBot
                        ? 'self-start bg-blue-50 dark:bg-blue-950/40 rounded-2xl rounded-tl-none border-blue-200 dark:border-blue-800'
                        : msg.sender === 'client'
                          ? 'self-start bg-card rounded-2xl rounded-tl-none'
                          : 'self-end bg-green-50 dark:bg-green-950/40 rounded-2xl rounded-tr-none border-green-200 dark:border-green-800',
                  )}
                >
                  {isInternal && (
                    <p className="text-[10px] text-yellow-700 dark:text-yellow-300 font-bold mb-1">
                      📝 Nota Interna da Equipe
                    </p>
                  )}
                  {isAudio ? (
                    <div className="flex flex-col gap-2">
                      {msg.audio_caminho ? (
                        <AudioDaConversa
                          caminho={msg.audio_caminho}
                          rotulo={msg.sender === 'client' ? 'Áudio do cliente' : 'Áudio enviado'}
                        />
                      ) : (
                        <div className="flex items-center gap-2 bg-muted p-2 rounded-lg border w-fit">
                          <MessageCircle className="w-4 h-4 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground font-medium">
                            Áudio (o arquivo não foi guardado)
                          </span>
                        </div>
                      )}
                      {msg.sender === 'client' ? (
                        <p className="text-xs text-muted-foreground italic border-l-2 border-border pl-2">
                          Transcrição (IA): {textClean || 'Áudio processado.'}
                        </p>
                      ) : null}
                    </div>
                  ) : arquivoDoCliente ? (
                    <ArquivoDoLead
                      arquivo={arquivoDoCliente}
                      onAbrirImagem={
                        indiceFoto !== undefined ? () => setFotoAberta(indiceFoto) : undefined
                      }
                    />
                  ) : isImage ? (
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        className="text-left"
                        title="Ver a foto na tela"
                        aria-label="Ver a foto na tela"
                        onClick={() => indiceFoto !== undefined && setFotoAberta(indiceFoto)}
                      >
                        <img
                          src={imageUrl}
                          alt="Imagem da conversa"
                          className="max-w-[220px] max-h-[220px] rounded-lg border object-cover hover:opacity-90 transition-opacity"
                        />
                      </button>
                      {imageCaption && (
                        <p className="text-sm text-foreground whitespace-pre-wrap">
                          {imageCaption}
                        </p>
                      )}
                    </div>
                  ) : editandoId === msg.id ? (
                    <div className="flex flex-col gap-2">
                      <Textarea
                        value={textoEdicao}
                        onChange={(e) => setTextoEdicao(e.target.value)}
                        className="text-sm min-h-[80px] bg-background"
                        autoFocus
                        aria-label="Editar nota interna"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditandoId(null)
                            setTextoEdicao('')
                          }}
                          disabled={salvandoEdicao}
                        >
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => salvarEdicaoNota(msg.id)}
                          disabled={salvandoEdicao || !textoEdicao.trim()}
                        >
                          {salvandoEdicao && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                          Salvar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p
                      className={cn(
                        'text-sm text-foreground whitespace-pre-wrap',
                        msg.corrigida_em && 'text-muted-foreground line-through',
                      )}
                    >
                      {msg.message_text}
                    </p>
                  )}
                  {msg.corrigida_em && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                      Corrigida: o texto certo foi enviado ao cliente logo depois.
                    </p>
                  )}
                  {!isInternal && msg.sender !== 'client' && <AvisoFalhaMensagem msg={msg} />}
                  {!isInternal && msg.sender !== 'client' && <ReacaoMensagem msg={msg} />}
                  <div className="flex justify-end items-center mt-1 gap-4">
                    {msg.editada_em && (
                      <span
                        className="text-[10px] text-muted-foreground italic"
                        title={`Editada em ${new Date(msg.editada_em).toLocaleString('pt-BR')}`}
                      >
                        editada
                      </span>
                    )}
                    {editandoId !== msg.id && (podeMexerNaNota(msg) || podeCorrigir(msg)) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground"
                            aria-label="Opções da mensagem"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {podeMexerNaNota(msg) && (
                            <>
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditandoId(msg.id)
                                  setTextoEdicao(String(msg.message_text || ''))
                                }}
                              >
                                <Pencil className="w-4 h-4 mr-2" /> Editar nota
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => excluirNota(msg.id)}
                              >
                                <Trash2 className="w-4 h-4 mr-2" /> Excluir nota
                              </DropdownMenuItem>
                            </>
                          )}
                          {podeCorrigir(msg) && (
                            <DropdownMenuItem onClick={() => abrirCorrecao(msg)}>
                              <Pencil className="w-4 h-4 mr-2" /> Corrigir mensagem
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    <span className="text-[10px] text-muted-foreground text-right shrink-0">
                      {new Date(msg.created_at).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                      })}{' '}
                      {new Date(msg.created_at).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {!isInternal && msg.sender !== 'client' && <IconeStatusMensagem msg={msg} />}
                  </div>
                </div>
              )
            })}
        </div>
      </ScrollArea>

      <div
        className={cn(
          'p-3 border-t flex flex-col gap-2 shrink-0 transition-colors',
          isInternalNote ? 'bg-yellow-50 dark:bg-yellow-950/40' : 'bg-card',
        )}
      >
        <div className="flex items-center gap-2 mb-1 px-1">
          <div className="flex items-center gap-1.5 bg-muted rounded-full px-2 py-1">
            <Switch
              checked={isInternalNote}
              onCheckedChange={setIsInternalNote}
              className="data-[state=checked]:bg-yellow-500 scale-75"
              id="nota-interna-switch"
            />
            <Label
              htmlFor="nota-interna-switch"
              className="text-xs text-muted-foreground font-semibold cursor-pointer select-none"
            >
              Nota Interna
            </Label>
          </div>
          <div className="flex-1" />
          <Popover open={followupAberto} onOpenChange={setFollowupAberto}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60"
                title="Agendar Follow-up"
              >
                <CalendarIcon className="w-4 h-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={followupDate}
                onSelect={setFollowupDate}
                initialFocus
              />
              <div className="p-2 border-t space-y-2">
                <div className="flex items-center gap-2">
                  <Label htmlFor="followup-hora" className="text-xs text-muted-foreground">
                    Hora
                  </Label>
                  <Input
                    id="followup-hora"
                    type="time"
                    className="h-8"
                    value={followupHora}
                    onChange={(e) => setFollowupHora(e.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  className="w-full bg-blue-600 hover:bg-blue-700"
                  onClick={scheduleFollowup}
                  disabled={agendandoFollowup || !followupDate}
                >
                  {agendandoFollowup ? 'Agendando...' : 'Agendar Retorno'}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60"
            title="Assumir conversa"
            disabled={!nomeAtendente}
            onClick={() =>
              setMessage(
                `Olá, eu sou o/a ${nomeAtendente} e darei continuidade ao seu atendimento, como posso ajudar?`,
              )
            }
          >
            <UserCheck className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60"
            title="Templates"
            onClick={() => setIsTemplateModalOpen(true)}
          >
            <FilePlus className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60"
            title="Enviar imagem"
            disabled={enviandoImagem}
            onClick={() => document.getElementById('conversation-panel-image-input')?.click()}
          >
            {enviandoImagem ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImagePlus className="w-4 h-4" />
            )}
          </Button>
          <input
            id="conversation-panel-image-input"
            type="file"
            accept={ACCEPT_IMAGEM_COM_HEIC}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) enviarImagem(file)
              e.target.value = ''
            }}
          />
          {!isInternalNote && lead.telefone && (
            <GravadorAudio desabilitado={janelaFechada} onEnviar={enviarAudio} />
          )}
        </div>
        {avisoEntrega && !isInternalNote && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs space-y-1"
          >
            <p className="flex items-center gap-1.5 font-semibold text-red-900 dark:text-red-300">
              <AlertTriangle className="w-3.5 h-3.5" /> {avisoEntrega.titulo}
            </p>
            <p className="text-red-900/80 dark:text-red-200/80">{avisoEntrega.detalhe}</p>
          </div>
        )}
        {/* 12/12/2026 (pedido da Adriana): o campo de envio fica SEMPRE visível. Passadas 24 h da última
            mensagem do cliente, só um aviso discreto + o caminho do template (a Meta recusa texto livre). */}
        {janelaFechada && !isInternalNote && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-amber-50/70 dark:bg-amber-950/20 px-2.5 py-1.5 text-xs text-amber-900/90 dark:text-amber-200/90"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Passou de 24 h sem resposta: o WhatsApp só aceita template para retomar.</span>
            <Button
              size="sm"
              variant="link"
              className="h-auto p-0 text-xs"
              title="Abre o template aprovado de retomada já com o nome do cliente; você confere e clica em Enviar"
              onClick={() => {
                preSelecionarTemplate.current = 'retomar_conversa'
                setIsTemplateModalOpen(true)
              }}
            >
              Retomar conversa
            </Button>
            <Button
              size="sm"
              variant="link"
              className="h-auto p-0 text-xs"
              onClick={() => setIsTemplateModalOpen(true)}
            >
              Ver templates
            </Button>
          </div>
        )}
        <div className="flex gap-2 items-center">
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              isInternalNote
                ? 'Digite uma nota invisível para o cliente...'
                : !lead.telefone
                  ? 'Sem telefone: o texto fica só no histórico. Responda pelo app do portal.'
                  : janelaFechada
                    ? 'Janela de 24 h encerrada: use um template para retomar...'
                    : 'Digite uma mensagem...'
            }
            className={cn(
              'flex-1',
              isInternalNote
                ? 'bg-yellow-100/50 border-yellow-300 dark:border-yellow-800'
                : 'bg-muted',
            )}
            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
          />
          <Button
            onClick={sendMessage}
            className={
              isInternalNote ? 'bg-yellow-600 hover:bg-yellow-700' : 'bg-blue-600 hover:bg-blue-700'
            }
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <VisualizadorFotos
        fotos={fotosDaConversa}
        indice={fotoAberta}
        onIndice={setFotoAberta}
        onFechar={() => setFotoAberta(null)}
      />

      <Dialog open={isTemplateModalOpen} onOpenChange={setIsTemplateModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 pr-6">
              <span className="flex items-center gap-2">
                {(templateSelecionado || criandoTemplate) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => {
                      setTemplateSelecionado(null)
                      setCriandoTemplate(false)
                    }}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </Button>
                )}
                {templateSelecionado
                  ? templateSelecionado.nome
                  : criandoTemplate
                    ? 'Novo Template'
                    : 'Templates aprovados (Meta)'}
              </span>
              {!templateSelecionado && !criandoTemplate && (
                <div className="flex items-center gap-1">
                  {podeCriarTemplate && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setCriandoTemplate(true)}
                    >
                      <Plus className="w-3.5 h-3.5 mr-1.5" />
                      Novo
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={loadingTemplates}
                    onClick={atualizarTemplates}
                  >
                    {loadingTemplates ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Atualizar
                  </Button>
                </div>
              )}
            </DialogTitle>
          </DialogHeader>

          {criandoTemplate ? (
            <div className="space-y-4 py-2">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">
                  Nome (sem espaço, ex: aviso_promocao)
                </Label>
                <Input
                  value={novoNome}
                  onChange={(e) =>
                    setNovoNome(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))
                  }
                  placeholder="aviso_promocao"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Categoria</Label>
                <Select value={novaCategoria} onValueChange={setNovaCategoria}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UTILITY">Utility (atualização/atendimento)</SelectItem>
                    <SelectItem value="MARKETING">Marketing (promocional)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground mt-1">
                  <strong>Utility</strong>: confirmação, lembrete, retorno de algo que o cliente já
                  pediu — mais barato, revisão mais rápida. <strong>Marketing</strong>:
                  oferta/promoção — cobra mais e a Meta é mais rígida na revisão. Escolha errado
                  pode gerar custo indevido ou até restrição da conta.
                </p>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">
                  Corpo da mensagem (use {'{{1}}'}, {'{{2}}'}... pra parte que muda por cliente)
                </Label>
                <Textarea
                  value={novoCorpo}
                  onChange={(e) => setNovoCorpo(e.target.value)}
                  rows={4}
                  placeholder="Oi {{1}}! ..."
                />
              </div>
              {variaveisNovoTemplate.map((v) => (
                <div key={v}>
                  <Label className="text-xs text-muted-foreground mb-1 block">
                    Exemplo de preenchimento pra {'{{' + v + '}}'}
                  </Label>
                  <Input
                    value={novosExemplos[v] || ''}
                    onChange={(e) => setNovosExemplos((prev) => ({ ...prev, [v]: e.target.value }))}
                    placeholder="Ex: João"
                  />
                </div>
              ))}
              <Button
                className="w-full bg-blue-600 hover:bg-blue-700"
                disabled={salvandoTemplate || !novoNome.trim() || !novoCorpo.trim()}
                onClick={criarTemplate}
              >
                {salvandoTemplate ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Enviar pra Aprovação da Meta (
                {novaCategoria === 'MARKETING' ? 'Marketing' : 'Utility'})
              </Button>
            </div>
          ) : templateSelecionado ? (
            <div className="space-y-4 py-2">
              <p className="text-xs text-muted-foreground bg-muted p-2 rounded border">
                {templateSelecionado.corpo}
              </p>
              {(templateSelecionado.variaveis as number[]).map((v) => (
                <div key={v}>
                  <Label className="text-xs text-muted-foreground mb-1 block">
                    {rotuloVariavel(templateSelecionado.nome, v)}
                  </Label>
                  <Input
                    value={valoresVariaveis[v] || ''}
                    onChange={(e) =>
                      setValoresVariaveis((prev) => ({ ...prev, [v]: e.target.value }))
                    }
                  />
                </div>
              ))}
              <Button
                className="w-full bg-blue-600 hover:bg-blue-700"
                disabled={enviandoTemplate}
                onClick={() => enviarTemplate(templateSelecionado, valoresVariaveis)}
              >
                {enviandoTemplate ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Enviar Template
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 py-4 max-h-[60vh] overflow-y-auto">
              {templates.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Nenhum template aprovado ainda. Clique em "Atualizar" pra conferir com a Meta.
                </p>
              )}
              {templates.map((t) => (
                <div
                  key={t.id}
                  className="border p-3 rounded-lg hover:bg-muted cursor-pointer"
                  onClick={() => abrirTemplate(t)}
                >
                  <p className="font-bold text-sm">
                    {t.nome}
                    <span className="ml-2 text-[10px] font-normal text-muted-foreground">
                      {t.categoria === 'MARKETING' ? 'Marketing' : 'Utility'}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">{t.corpo}</p>
                </div>
              ))}
              {templatesPendentes.length > 0 && (
                <div className="border-t pt-3">
                  <p className="text-xs font-semibold text-muted-foreground mb-2">
                    Aguardando aprovação da Meta (não podem ser enviados ainda)
                  </p>
                  {templatesPendentes.map((t) => (
                    <div key={t.id} className="border p-3 rounded-lg bg-muted mb-2 opacity-80">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-sm">
                          {t.nome}
                          <span className="ml-2 text-[10px] font-normal text-muted-foreground">
                            {t.categoria === 'MARKETING' ? 'Marketing' : 'Utility'}
                          </span>
                        </p>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            t.status === 'PENDING'
                              ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                              : 'bg-red-100 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                          }`}
                        >
                          {t.status === 'PENDING'
                            ? 'Em análise'
                            : t.status === 'REJECTED'
                              ? 'Recusado'
                              : t.status}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{t.corpo}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
