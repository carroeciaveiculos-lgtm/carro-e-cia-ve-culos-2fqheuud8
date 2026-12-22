import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { FORMAS_AUTORIZACAO, type Lado } from '@/lib/compra-venda'

export const PERGUNTA_AUTORIZACAO: Record<Lado, string> = {
  comprar: 'Podemos te avisar quando aparecer um carro assim? Vale por 90 dias.',
  vender:
    'Podemos oferecer seu carro a interessados, sem passar seu nome nem telefone? Vale por 90 dias.',
}

export function SeletorForma({
  id,
  forma,
  onChange,
  invalido,
}: {
  id?: string
  forma: string
  onChange: (f: string) => void
  invalido?: boolean
}) {
  return (
    <Select value={forma} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label="Como o cliente autorizou" aria-invalid={invalido}>
        <SelectValue placeholder="Como ele autorizou?" />
      </SelectTrigger>
      <SelectContent>
        {FORMAS_AUTORIZACAO.map((f) => (
          <SelectItem key={f.id} value={f.id}>
            {f.rotulo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function CampoAutorizacao({
  lado,
  autorizado,
  forma,
  onChange,
  mostrarErros,
}: {
  lado: Lado
  autorizado: boolean
  forma: string
  onChange: (autorizado: boolean, forma: string) => void
  mostrarErros: boolean
}) {
  const id = useId()
  const falta = mostrarErros && autorizado && !forma
  return (
    <div className="rounded-md border p-3 space-y-2">
      <div className="flex items-start gap-3">
        <Switch id={id} checked={autorizado} onCheckedChange={(v) => onChange(v, v ? forma : '')} />
        <div className="space-y-1">
          <Label htmlFor={id}>
            {lado === 'comprar' ? 'Cliente aceitou ser avisado' : 'Dono autorizou oferecer o carro'}
          </Label>
          <p className="text-xs text-muted-foreground">
            Pergunte: "{PERGUNTA_AUTORIZACAO[lado]}" Sem o sim, a ficha fica salva, mas não entra na
            busca de pares.
          </p>
        </div>
      </div>
      {autorizado && (
        <SeletorForma forma={forma} invalido={falta} onChange={(f) => onChange(true, f)} />
      )}
      {falta && <p className="text-xs text-red-600">Informe como o cliente autorizou.</p>}
    </div>
  )
}
