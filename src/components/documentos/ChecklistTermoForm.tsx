import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ITENS_CHECKLIST,
  ITENS_ENTREGUES,
  MOTIVOS_ENTREGA,
  NIVEIS_COMBUSTIVEL,
  type ChecklistTermoState,
  type StatusItem,
} from '@/lib/checklist-termo'

interface ChecklistTermoFormProps {
  value: ChecklistTermoState
  onChange: (v: ChecklistTermoState) => void
  mostrarMotivo: boolean
}

const OPCOES_STATUS: { value: Exclude<StatusItem, ''>; label: string }[] = [
  { value: 'ok', label: 'OK' },
  { value: 'obs', label: 'Obs.' },
  { value: 'na', label: 'N/A' },
]

export function ChecklistTermoForm({ value, onChange, mostrarMotivo }: ChecklistTermoFormProps) {
  const set = (patch: Partial<ChecklistTermoState>) => onChange({ ...value, ...patch })

  const setItem = (id: string, patch: Partial<{ status: StatusItem; obs: string }>) =>
    set({ itens: { ...value.itens, [id]: { ...value.itens[id], ...patch } } })

  const toggleEntregue = (item: string, marcado: boolean) =>
    set({
      entregues: marcado ? [...value.entregues, item] : value.entregues.filter((i) => i !== item),
    })

  let grupoAtual = ''

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 p-3">
      {mostrarMotivo && (
        <div className="space-y-1.5">
          <Label className="text-xs">Motivo da entrega *</Label>
          <Select value={value.motivo} onValueChange={(v) => set({ motivo: v })}>
            <SelectTrigger>
              <SelectValue placeholder="Escolha o motivo" />
            </SelectTrigger>
            <SelectContent>
              {MOTIVOS_ENTREGA.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Quilometragem no odômetro agora *</Label>
          <Input
            inputMode="numeric"
            value={value.km}
            onChange={(e) => set({ km: e.target.value })}
            placeholder="Ex.: 45.300"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Nível de combustível *</Label>
          <Select value={value.combustivel} onValueChange={(v) => set({ combustivel: v })}>
            <SelectTrigger>
              <SelectValue placeholder="Escolha" />
            </SelectTrigger>
            <SelectContent>
              {NIVEIS_COMBUSTIVEL.map((n) => (
                <SelectItem key={n} value={n}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">
          Check-list visual * (OK, com observação ou não se aplica)
        </p>
        {ITENS_CHECKLIST.map((item) => {
          const cabecalho = item.grupo !== grupoAtual
          grupoAtual = item.grupo
          const atual = value.itens[item.id]
          return (
            <div key={item.id}>
              {cabecalho && (
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground mt-2">
                  {item.grupo}
                </p>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 py-1">
                <span className="text-sm sm:w-64">{item.label}</span>
                <div className="flex gap-1" role="radiogroup" aria-label={item.label}>
                  {OPCOES_STATUS.map((op) => (
                    <button
                      key={op.value}
                      type="button"
                      role="radio"
                      aria-checked={atual?.status === op.value}
                      onClick={() => setItem(item.id, { status: op.value })}
                      className={`px-2.5 py-1 text-xs rounded border ${
                        atual?.status === op.value
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
                {atual?.status === 'obs' && (
                  <Input
                    className="h-8 text-sm sm:flex-1"
                    value={atual.obs}
                    onChange={(e) => setItem(item.id, { obs: e.target.value })}
                    placeholder="Descreva (ex.: risco de 10 cm na porta traseira direita)"
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Avarias que o carro já tem (cite o número da foto)</Label>
        <Textarea
          value={value.avarias}
          onChange={(e) => set({ avarias: e.target.value })}
          placeholder="Ex.: amassado no para-choque traseiro (foto 5)"
          className="min-h-[70px]"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium">Itens entregues com o carro</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {ITENS_ENTREGUES.map((item) => (
            <label key={item} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={value.entregues.includes(item)}
                onCheckedChange={(c) => toggleEntregue(item, c === true)}
              />
              {item}
            </label>
          ))}
        </div>
        <Input
          value={value.outrosItens}
          onChange={(e) => set({ outrosItens: e.target.value })}
          placeholder="Outros itens (opcional)"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Observações (opcional)</Label>
        <Textarea
          value={value.observacoes}
          onChange={(e) => set({ observacoes: e.target.value })}
          className="min-h-[60px]"
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Tire as fotos do carro (frente, traseira, laterais, painel com km e combustível, interior,
        pneus e cada avaria) no momento do termo. O documento diz que elas fazem parte dele.
      </p>
    </div>
  )
}
