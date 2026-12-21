import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { emReais, lerValorReais, PAGAMENTOS_VENDA } from '@/lib/negociacao'

export interface ValoresVenda {
  valor: string
  formaPagamento: string
  trocaDescricao: string
  trocaValor: string
}

export const VALORES_VAZIOS: ValoresVenda = {
  valor: '',
  formaPagamento: '',
  trocaDescricao: '',
  trocaValor: '',
}

/** Texto digitado que não é um valor em reais (vazio não conta como erro). */
export const valorInvalido = (texto: string) => texto.trim() !== '' && lerValorReais(texto) === null

interface Props {
  valores: ValoresVenda
  onChange: (v: ValoresVenda) => void
  /** Preço do anúncio, só como referência. */
  precoAnunciado?: number | null
}

export function CamposVenda({ valores, onChange, precoAnunciado }: Props) {
  const mudar = (campo: keyof ValoresVenda, valor: string) =>
    onChange({ ...valores, [campo]: valor })

  // Mostra o valor entendido, para um zero a mais não passar despercebido.
  const ajuda = (texto: string) => {
    if (valorInvalido(texto)) {
      return <p className="text-xs text-red-600 mt-1">Digite só o valor, por exemplo 85.900</p>
    }
    const n = lerValorReais(texto)
    return n ? <p className="text-xs text-muted-foreground mt-1">{emReais(n)}</p> : null
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <Label htmlFor="venda-valor" className="text-xs">
          Valor negociado
        </Label>
        <Input
          id="venda-valor"
          inputMode="decimal"
          placeholder="Ex.: 85.900"
          value={valores.valor}
          onChange={(e) => mudar('valor', e.target.value)}
        />
        {ajuda(valores.valor)}
        {precoAnunciado ? (
          <p className="text-xs text-muted-foreground mt-1">
            Preço anunciado: {emReais(precoAnunciado)}
          </p>
        ) : null}
      </div>
      <div>
        <Label htmlFor="venda-pagamento" className="text-xs">
          Forma de pagamento
        </Label>
        <Select value={valores.formaPagamento} onValueChange={(v) => mudar('formaPagamento', v)}>
          <SelectTrigger id="venda-pagamento">
            <SelectValue placeholder="Escolha" />
          </SelectTrigger>
          <SelectContent>
            {PAGAMENTOS_VENDA.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor="venda-troca" className="text-xs">
          Carro recebido na troca (se houve)
        </Label>
        <Input
          id="venda-troca"
          placeholder="Ex.: Onix 2019"
          maxLength={200}
          value={valores.trocaDescricao}
          onChange={(e) => mudar('trocaDescricao', e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="venda-troca-valor" className="text-xs">
          Valor do carro da troca
        </Label>
        <Input
          id="venda-troca-valor"
          inputMode="decimal"
          placeholder="Ex.: 45.000"
          value={valores.trocaValor}
          onChange={(e) => mudar('trocaValor', e.target.value)}
        />
        {ajuda(valores.trocaValor)}
      </div>
    </div>
  )
}
