import { useEffect, useRef, useState } from 'react'
import { Loader2, Mic, Send, Square, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { formatoDeGravacao, prepararAudioGravado, type AudioPronto } from '@/lib/audio-ogg'

// Botão "Gravar áudio" do chat de Conversas (18/12/2026, pedido da Adriana).
// Grava pelo microfone do computador/celular, mostra o tempo, deixa ouvir antes e só envia no
// clique em Enviar. Limite de 5 minutos (o WhatsApp mostra o "play" direto até ~512 KB).
const LIMITE_SEGUNDOS = 5 * 60

type Estado = 'parado' | 'gravando' | 'pronto' | 'enviando'

function relogio(s: number): string {
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

export function GravadorAudio({
  desabilitado,
  onEnviar,
}: {
  desabilitado?: boolean
  onEnviar: (audio: AudioPronto) => Promise<boolean>
}) {
  const { toast } = useToast()
  const [estado, setEstado] = useState<Estado>('parado')
  const [segundos, setSegundos] = useState(0)
  const [pronto, setPronto] = useState<AudioPronto | null>(null)
  const [urlPrevia, setUrlPrevia] = useState<string | null>(null)
  const gravador = useRef<MediaRecorder | null>(null)
  const recursos = useRef<{ stream?: MediaStream; ctx?: AudioContext; timer?: number }>({})
  const inicio = useRef(0)
  const descartar = useRef(false)

  const liberar = () => {
    const r = recursos.current
    if (r.timer) window.clearInterval(r.timer)
    r.stream?.getTracks().forEach((t) => t.stop())
    r.ctx?.close().catch(() => {})
    recursos.current = {}
  }

  useEffect(
    () => () => {
      descartar.current = true
      if (gravador.current?.state === 'recording') gravador.current.stop()
      liberar()
    },
    [],
  )

  useEffect(
    () => () => {
      if (urlPrevia) URL.revokeObjectURL(urlPrevia)
    },
    [urlPrevia],
  )

  const iniciar = async () => {
    const tipo =
      typeof MediaRecorder === 'undefined'
        ? null
        : formatoDeGravacao((t) => MediaRecorder.isTypeSupported(t))
    if (!tipo || !navigator.mediaDevices?.getUserMedia) {
      toast({
        title: 'Este navegador não grava áudio',
        description: 'Use o Chrome, o Edge, o Firefox ou o Safari atualizado.',
        variant: 'destructive',
      })
      return
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      })
    } catch {
      toast({
        title: 'Microfone bloqueado',
        description:
          'Libere o microfone para este site no cadeado ao lado do endereço e tente de novo.',
        variant: 'destructive',
      })
      return
    }
    // O WhatsApp só aceita voz em MONO: o som passa por um mixador de 1 canal antes de gravar.
    let fonte: MediaStream = stream
    let ctx: AudioContext | undefined
    try {
      ctx = new AudioContext()
      const destino = ctx.createMediaStreamDestination()
      destino.channelCount = 1
      destino.channelCountMode = 'explicit'
      ctx.createMediaStreamSource(stream).connect(destino)
      fonte = destino.stream
    } catch {
      fonte = stream
    }
    const partes: Blob[] = []
    const rec = new MediaRecorder(fonte, { mimeType: tipo, audioBitsPerSecond: 32000 })
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) partes.push(e.data)
    }
    rec.onstop = async () => {
      liberar()
      if (descartar.current) {
        descartar.current = false
        setEstado('parado')
        return
      }
      const duracao = (Date.now() - inicio.current) / 1000
      try {
        const bytes = new Uint8Array(await new Blob(partes).arrayBuffer())
        const audio = prepararAudioGravado(bytes, rec.mimeType || tipo, duracao)
        setPronto(audio)
        setUrlPrevia(URL.createObjectURL(new Blob([audio.bytes], { type: audio.mime })))
        setEstado('pronto')
      } catch {
        toast({
          title: 'Não foi possível preparar o áudio',
          description: 'Grave de novo. Se repetir, envie uma mensagem escrita.',
          variant: 'destructive',
        })
        setEstado('parado')
      }
    }
    recursos.current = {
      stream,
      ctx,
      timer: window.setInterval(() => {
        const s = (Date.now() - inicio.current) / 1000
        setSegundos(s)
        if (s >= LIMITE_SEGUNDOS && rec.state === 'recording') rec.stop()
      }, 250),
    }
    gravador.current = rec
    inicio.current = Date.now()
    setSegundos(0)
    descartar.current = false
    rec.start(1000)
    setEstado('gravando')
  }

  const parar = () => {
    if (gravador.current?.state === 'recording') gravador.current.stop()
  }

  const cancelar = () => {
    if (gravador.current?.state === 'recording') {
      descartar.current = true
      gravador.current.stop()
    }
    setPronto(null)
    setUrlPrevia(null)
    setEstado('parado')
  }

  const enviar = async () => {
    if (!pronto) return
    setEstado('enviando')
    const ok = await onEnviar(pronto)
    if (ok) {
      setPronto(null)
      setUrlPrevia(null)
      setEstado('parado')
    } else {
      setEstado('pronto')
    }
  }

  if (estado === 'parado') {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60"
        title="Gravar áudio"
        aria-label="Gravar áudio"
        disabled={desabilitado}
        onClick={iniciar}
      >
        <Mic className="w-4 h-4" />
      </Button>
    )
  }

  return (
    <div
      className="flex items-center gap-2 rounded-full border bg-muted px-2 py-1 w-full sm:w-auto"
      role="group"
      aria-label="Gravação de áudio"
    >
      {estado === 'gravando' ? (
        <>
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" aria-hidden />
          <span className="text-xs tabular-nums font-medium" aria-live="polite">
            Gravando {relogio(segundos)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={cancelar}
            title="Descartar"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" className="h-7 px-2" onClick={parar} title="Parar e ouvir">
            <Square className="w-3.5 h-3.5 mr-1" /> Parar
          </Button>
        </>
      ) : (
        <>
          {urlPrevia && (
            <audio
              src={urlPrevia}
              controls
              className="h-8 w-[230px] max-w-full"
              aria-label="Ouvir antes de enviar"
            />
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={cancelar}
            disabled={estado === 'enviando'}
            title="Descartar"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            className="h-7 px-2 bg-blue-600 hover:bg-blue-700"
            onClick={enviar}
            disabled={estado === 'enviando'}
            title="Enviar áudio"
          >
            {estado === 'enviando' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <Send className="w-3.5 h-3.5 mr-1" /> Enviar
              </>
            )}
          </Button>
        </>
      )}
    </div>
  )
}
