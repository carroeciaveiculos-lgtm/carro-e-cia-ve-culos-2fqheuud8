import { useEffect, useId, useState, type ReactNode } from 'react'
import { CurrencyInput } from '@/components/ui/currency-input'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { COMISSAO_MAX, COMISSAO_MIN, precoFinal, type Ficha, type Lado } from '@/lib/compra-venda'
import { emReais } from '@/lib/negociacao'
import { getMarcas, getModelos, type DadosFicha } from '@/services/compra-venda'

export interface ValoresCarro {
  marca: string
  modelo: string
  versao: string
  ano: string
  km: string
  valor: number | null
  comissao: string
  disponibilidade: string
  pendencias: string
}

export const CARRO_VAZIO: ValoresCarro = {
  marca: '',
  modelo: '',
  versao: '',
  ano: '',
  km: '',
  valor: null,
  comissao: String(COMISSAO_MIN),
  disponibilidade: '',
  pendencias: '',
}

export const valoresDaFicha = (f: Ficha): ValoresCarro => ({
  marca: f.marca,
  modelo: f.modelo,
  versao: f.versao ?? '',
  ano: f.ano?.toString() ?? '',
  km: f.km?.toString() ?? '',
  valor: f.valor,
  comissao: String(f.comissao_pct ?? COMISSAO_MIN).replace('.', ','),
  disponibilidade: f.disponibilidade ?? '',
  pendencias: f.pendencias ?? '',
})

const numero = (v: string) => {
  const d = v.replace(/\D/g, '')
  return d ? Number(d) : null
}
const comissao = (v: string) => Number(v.trim().replace(',', '.'))
const limpo = (v: string) => v.trim() || null

export function errosDoCarro(lado: Lado, v: ValoresCarro) {
  const erros: Partial<Record<keyof ValoresCarro, string>> = {}
  const ano = numero(v.ano)
  const maxAno = new Date().getFullYear() + 1
  if (!v.marca) erros.marca = 'Escolha a marca.'
  if (!v.modelo.trim()) erros.modelo = 'Informe o modelo.'
  if (lado === 'vender' && ano == null) erros.ano = 'Informe o ano do carro.'
  else if (ano != null && (ano < 1950 || ano > maxAno))
    erros.ano = `Use um ano de 1950 a ${maxAno}.`
  if ((numero(v.km) ?? 0) > 2_000_000) erros.km = 'Confira a quilometragem.'
  if (lado === 'vender') {
    if (!v.valor) erros.valor = 'Informe quanto o dono quer receber.'
    const c = comissao(v.comissao)
    if (!v.comissao.trim() || !(c >= COMISSAO_MIN && c <= COMISSAO_MAX))
      erros.comissao = `A comissão vai de ${COMISSAO_MIN}% a ${COMISSAO_MAX}%.`
  }
  return erros
}

export const dadosDoCarro = (lado: Lado, v: ValoresCarro): DadosFicha => ({
  lado,
  marca: v.marca,
  modelo: v.modelo.trim(),
  versao: limpo(v.versao),
  ano: numero(v.ano),
  km: lado === 'vender' ? numero(v.km) : null,
  valor: v.valor || null,
  comissao_pct: lado === 'vender' ? comissao(v.comissao) : null,
  disponibilidade: lado === 'vender' ? limpo(v.disponibilidade) : null,
  pendencias: lado === 'vender' ? limpo(v.pendencias) : null,
})

export function Campo({
  rotulo,
  id,
  obrigatorio,
  erro,
  ajuda,
  largo,
  children,
}: {
  rotulo: string
  id: string
  obrigatorio?: boolean
  erro?: string
  ajuda?: string
  largo?: boolean
  children: ReactNode
}) {
  return (
    <div className={largo ? 'space-y-1 sm:col-span-2' : 'space-y-1'}>
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio && <span className="text-red-600"> *</span>}
      </Label>
      {children}
      {ajuda && !erro && <p className="text-xs text-muted-foreground">{ajuda}</p>}
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}

interface Props {
  lado: Lado
  valores: ValoresCarro
  onChange: (v: ValoresCarro) => void
  mostrarErros: boolean
}

export function CamposCarro({ lado, valores, onChange, mostrarErros }: Props) {
  const base = useId()
  const [marcas, setMarcas] = useState<{ nome_crm: string; codigo_wm: string | null }[]>([])
  const [modelos, setModelos] = useState<string[]>([])
  const vende = lado === 'vender'
  const erros = errosDoCarro(lado, valores)
  const erro = (c: keyof ValoresCarro) => (mostrarErros ? erros[c] : undefined)
  const mudar = (c: Partial<ValoresCarro>) => onChange({ ...valores, ...c })

  useEffect(() => {
    getMarcas().then(({ data }) => setMarcas(data))
  }, [])

  const codigo = marcas.find((m) => m.nome_crm === valores.marca)?.codigo_wm
  useEffect(() => {
    setModelos([])
    if (!codigo) return
    let vivo = true
    // Sem a lista, o modelo continua podendo ser digitado.
    getModelos(codigo).then(({ data }) => vivo && setModelos(data))
    return () => {
      vivo = false
    }
  }, [codigo])

  // Marca gravada que saiu do catálogo continua aparecendo ao editar.
  const nomes = [...new Set([valores.marca, ...marcas.map((m) => m.nome_crm)])].filter(Boolean)
  const pct = comissao(valores.comissao)
  const final =
    vende && valores.valor && pct >= COMISSAO_MIN && pct <= COMISSAO_MAX
      ? precoFinal(valores.valor, pct)
      : null

  const texto = (
    campo: Exclude<keyof ValoresCarro, 'valor' | 'marca'>,
    rotulo: string,
    o: {
      obrigatorio?: boolean
      placeholder?: string
      max?: number
      numerico?: boolean
      ajuda?: string
      largo?: boolean
      lista?: string
    } = {},
  ) => (
    <Campo
      rotulo={rotulo}
      id={base + campo}
      obrigatorio={o.obrigatorio}
      erro={erro(campo)}
      ajuda={o.ajuda}
      largo={o.largo}
    >
      <Input
        id={base + campo}
        list={o.lista}
        autoComplete="off"
        inputMode={o.numerico ? 'numeric' : undefined}
        placeholder={o.placeholder}
        maxLength={o.max ?? 80}
        aria-invalid={!!erro(campo)}
        value={valores[campo]}
        onChange={(e) => mudar({ [campo]: e.target.value })}
      />
    </Campo>
  )

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo rotulo="Marca" id={base + 'marca'} obrigatorio erro={erro('marca')}>
        <Select value={valores.marca} onValueChange={(marca) => mudar({ marca, modelo: '' })}>
          <SelectTrigger id={base + 'marca'} aria-invalid={!!erro('marca')}>
            <SelectValue placeholder="Escolha" />
          </SelectTrigger>
          <SelectContent>
            {nomes.map((n) => (
              <SelectItem key={n} value={n}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Campo>
      {texto('modelo', 'Modelo', {
        obrigatorio: true,
        placeholder: 'Ex.: Yaris',
        lista: base + 'modelos',
        ajuda: 'Só o modelo, sem a versão.',
      })}
      <datalist id={base + 'modelos'}>
        {modelos.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      {texto('versao', vende ? 'Versão' : 'Versão preferida', { placeholder: 'Ex.: XLS 1.5 CVT' })}
      {texto('ano', vende ? 'Ano do modelo' : 'A partir de que ano', {
        obrigatorio: vende,
        numerico: true,
        placeholder: 'Ex.: 2020',
        max: 4,
      })}
      {vende &&
        texto('km', 'Quilometragem', { numerico: true, placeholder: 'Ex.: 45.000', max: 9 })}
      <Campo
        rotulo={vende ? 'Quanto o dono quer receber' : 'Valor máximo'}
        id={base + 'valor'}
        obrigatorio={vende}
        erro={erro('valor')}
      >
        <CurrencyInput
          id={base + 'valor'}
          inputMode="numeric"
          placeholder="R$ 0,00"
          aria-invalid={!!erro('valor')}
          value={valores.valor}
          onChange={(valor) => mudar({ valor })}
        />
      </Campo>
      {vende && (
        <>
          {texto('comissao', 'Comissão da loja (%)', {
            obrigatorio: true,
            max: 5,
            ajuda: final
              ? `Preço para o comprador: ${emReais(final)}`
              : 'De 10% a 15% do preço final.',
          })}
          {texto('disponibilidade', 'Quando pode trazer o carro', {
            placeholder: 'Ex.: sábados de manhã',
            max: 120,
          })}
          {texto('pendencias', 'Multas, sinistro ou financiamento em aberto', {
            placeholder: 'Ex.: 8 parcelas de financiamento',
            max: 200,
            largo: true,
            ajuda: 'Toda a equipe vê. Não escreva nome, telefone, placa nem documento.',
          })}
        </>
      )}
    </div>
  )
}
