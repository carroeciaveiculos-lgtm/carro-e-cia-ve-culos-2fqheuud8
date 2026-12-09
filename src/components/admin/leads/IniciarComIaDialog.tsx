import { useEffect, useState } from 'react'
import { Loader2, Sparkles, AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

interface Sugestao {
  texto: string
  caso: string
  dentro_da_janela: boolean
  horas_sem_resposta: number | null
  template: { nome: string; parametros: string[] }
  usados: string[]
  fonte: 'ia' | 'reserva'
}

// Texto do template aprovado `retomar_conversa` (só para gravar no histórico igual ao que o cliente vê).
const textoTemplate = (nome: string) =>
  `Oi, ${nome}! Passando aqui pra saber se ainda tem interesse em continuar nossa conversa. Qualquer dúvida ou se quiser mais informações, é só responder! 😊`

interface Props {
  lead: any
  open: boolean
  onOpenChange: (open: boolean) => void
  onSent?: () => void
}

// "Iniciar com IA": a Clara SUGERE a primeira mensagem já sabendo o interesse do lead; nada sai
// sem um atendente ler e clicar em Enviar. Dentro de 24 h do último recado do cliente vai texto
// livre; fora disso a Meta só aceita template aprovado.
export function IniciarComIaDialog({ lead, open, onOpenChange, onSent }: Props) {
  const { toast } = useToast()
  const [carregando, setCarregando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [sugestao, setSugestao] = useState<Sugestao | null>(null)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  const gerar = async () => {
    if (!lead?.id) return
    setCarregando(true)
    setErro(null)
    setSugestao(null)
    const { data, error } = await supabase.functions.invoke('clara-sugerir-abertura', {
      body: { lead_id: lead.id },
    })
    if (error || !data?.texto) {
      setErro('Não foi possível pedir a sugestão à Clara agora. Tente de novo em instantes.')
    } else {
      setSugestao(data as Sugestao)
      setTexto((data as Sugestao).texto)
    }
    setCarregando(false)
  }

  useEffect(() => {
    if (open) gerar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id])

  const enviar = async () => {
    if (!sugestao || !lead?.telefone) return
    const fone = String(lead.telefone).replace(/\D/g, '')
    if (fone.length < 10) {
      toast({ title: 'Número inválido', variant: 'destructive' })
      return
    }
    setEnviando(true)
    try {
      const corpo = sugestao.dentro_da_janela
        ? { to: fone, text: texto.trim(), leadId: lead.id, origem: 'clara' }
        : {
            action: 'template',
            to: fone,
            templateName: sugestao.template.nome,
            components: [
              {
                type: 'body',
                parameters: sugestao.template.parametros.map((p) => ({ type: 'text', text: p })),
              },
            ],
            text: textoTemplate(sugestao.template.parametros[0] || ''),
            leadId: lead.id,
            // 'clara': grava como mensagem da IA e NÃO pausa a Clara (ao contrário do atendente).
            origem: 'clara',
          }
      const { error } = await supabase.functions.invoke('send-whatsapp', { body: corpo })
      if (error) throw error

      // Deixa a Clara ligada para responder quando o cliente escrever.
      await supabase
        .from('leads')
        .update({ ai_enabled: true, ai_desligada_auto_em: null })
        .eq('id', lead.id)

      toast({
        title: 'Mensagem enviada',
        description: 'A Clara responderá quando o cliente escrever.',
      })
      onSent?.()
      onOpenChange(false)
    } catch (err: any) {
      toast({
        title: 'Não foi possível enviar',
        description: err?.message || 'Erro desconhecido',
        variant: 'destructive',
      })
    } finally {
      setEnviando(false)
    }
  }

  const foraDaJanela = sugestao && !sugestao.dentro_da_janela

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Iniciar com IA
          </DialogTitle>
          <DialogDescription>
            A Clara escreveu uma sugestão usando o que já sabemos de {lead?.nome || 'este lead'}.
            Leia, ajuste se quiser e envie. Nada sai sem o seu clique.
          </DialogDescription>
        </DialogHeader>

        {carregando && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" /> A Clara está escrevendo…
          </div>
        )}

        {erro && (
          <div className="text-sm text-destructive flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {erro}
          </div>
        )}

        {sugestao && (
          <div className="space-y-3">
            {sugestao.usados.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <span>A Clara usou:</span>
                {sugestao.usados.map((u) => (
                  <Badge key={u} variant="secondary" className="font-normal">
                    {u}
                  </Badge>
                ))}
              </div>
            )}

            {sugestao.fonte === 'reserva' && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                A IA não respondeu bem desta vez, então este é um texto simples de reserva. Você
                pode editar.
              </p>
            )}

            {foraDaJanela ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm space-y-2">
                <p className="font-medium">
                  O cliente não escreve há mais de 24 h (ou nunca escreveu).
                </p>
                <p className="text-muted-foreground">
                  O WhatsApp só aceita mensagem pronta aprovada. Vai este modelo, que abre a
                  conversa; a Clara continua quando o cliente responder. É uma mensagem de marketing
                  e pode ter custo.
                </p>
                <p className="rounded bg-background/60 p-2 text-sm">
                  {textoTemplate(sugestao.template.parametros[0] || '')}
                </p>
              </div>
            ) : (
              <Textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={6}
                maxLength={900}
                aria-label="Mensagem sugerida pela Clara"
              />
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={enviando}>
            Cancelar
          </Button>
          {sugestao && !foraDaJanela && (
            <Button variant="outline" onClick={gerar} disabled={carregando || enviando}>
              Gerar outra
            </Button>
          )}
          <Button
            onClick={enviar}
            disabled={!sugestao || enviando || carregando || (!foraDaJanela && !texto.trim())}
          >
            {enviando ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
            Enviar para {lead?.nome?.split(' ')[0] || 'o lead'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
