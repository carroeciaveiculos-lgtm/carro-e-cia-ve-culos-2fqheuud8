import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ContatoSimulacao } from '@/services/simulacao-lead'

// Nome + WhatsApp do simulador de financiamento (página /financiamento e página do veículo).
export function SimulacaoContatoCampos({
  valor,
  onChange,
  idPrefixo,
}: {
  valor: ContatoSimulacao
  onChange: (v: ContatoSimulacao) => void
  idPrefixo: string
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefixo}-nome`} className="text-sm font-bold">
            Seu nome *
          </Label>
          <Input
            id={`${idPrefixo}-nome`}
            autoComplete="name"
            placeholder="Como podemos te chamar?"
            value={valor.nome}
            maxLength={120}
            onChange={(e) => onChange({ ...valor, nome: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefixo}-whatsapp`} className="text-sm font-bold">
            Seu WhatsApp *
          </Label>
          <Input
            id={`${idPrefixo}-whatsapp`}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(34) 99999-9999"
            value={valor.telefone}
            maxLength={20}
            onChange={(e) => onChange({ ...valor, telefone: e.target.value })}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Nossa equipe recebe sua simulação e te chama no WhatsApp com as condições.
      </p>
    </div>
  )
}
