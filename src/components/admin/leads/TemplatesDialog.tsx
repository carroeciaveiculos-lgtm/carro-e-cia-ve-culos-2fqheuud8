import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

// "Ver templates do WhatsApp" do Conversador: só leitura. Enviar continua pela conversa do lead.
export function TemplatesDialog({ aberto, onClose }: { aberto: boolean; onClose: () => void }) {
  const [templates, setTemplates] = useState<any[]>([])
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setCarregando(true)
    supabase
      .from('whatsapp_templates')
      .select('id, nome, categoria, corpo, status, idioma')
      .neq('idioma', 'en_US')
      .order('status')
      .order('nome')
      .then(({ data }) => {
        setTemplates(data ?? [])
        setCarregando(false)
      })
  }, [aberto])

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Templates do WhatsApp</DialogTitle>
          <DialogDescription>
            Modelos de mensagem da Meta. Só os aprovados podem ser enviados. Para enviar, abra a
            conversa do lead e use "Enviar Template".
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-96 overflow-y-auto space-y-2">
          {carregando && <p className="text-xs text-muted-foreground">Carregando…</p>}
          {!carregando && templates.length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhum template cadastrado.</p>
          )}
          {templates.map((t) => (
            <div key={t.id} className="border rounded-lg p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm break-all">{t.nome}</span>
                <Badge
                  variant="outline"
                  className={
                    t.status === 'APPROVED'
                      ? 'text-green-700 dark:text-green-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {t.status === 'APPROVED' ? 'Aprovado' : (t.status ?? 'Sem status')}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">{t.categoria}</p>
              {t.corpo && <p className="text-xs whitespace-pre-wrap break-words">{t.corpo}</p>}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
