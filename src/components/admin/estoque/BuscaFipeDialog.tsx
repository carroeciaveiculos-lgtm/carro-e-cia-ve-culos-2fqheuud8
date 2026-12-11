import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getFipeAnos,
  getFipeMarcas,
  getFipeModelos,
  getFipePreco,
  getFipeReferencias,
  limparCacheFipe,
  precoParaNumero,
  type FipeItem,
  type FipePreco,
} from '@/services/fipe'
import { anoModeloValido, codigoFipeDiverge, sugerirModelo } from '@/lib/fipe-cadastro'

export interface EscolhaFipe {
  marca: string
  modelo: string
  versao: string
  codigoFipe: string
  valorFipe: number
  mesReferencia: string
  anoModelo: number | null
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  // Código FIPE que a placa já trouxe (se trouxe), para avisar quando o escolhido for diferente.
  codigoFipeAtual?: string | null
  onConfirmar: (escolha: EscolhaFipe) => void
}

// Busca FIPE manual (decisões da Adriana, 26/11/2026): marca -> modelo -> ano, botão opcional.
// Usa a API FIPE v2 direto do navegador (mesmas funções da página /tabela-fipe).
export function BuscaFipeDialog({ open, onOpenChange, codigoFipeAtual, onConfirmar }: Props) {
  const [ref, setRef] = useState('')
  const [marcas, setMarcas] = useState<FipeItem[]>([])
  const [modelos, setModelos] = useState<FipeItem[]>([])
  const [anos, setAnos] = useState<FipeItem[]>([])
  const [marca, setMarca] = useState('')
  const [modelo, setModelo] = useState('')
  const [ano, setAno] = useState('')
  const [filtro, setFiltro] = useState('')
  const [carregando, setCarregando] = useState<'marcas' | 'modelos' | 'anos' | 'preco' | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [preco, setPreco] = useState<FipePreco | null>(null)
  const [modeloCadastro, setModeloCadastro] = useState('')
  // Sobe a cada clique em "Atualizar tabela FIPE" para recarregar tudo da API.
  const [recarregar, setRecarregar] = useState(0)

  const atualizarTabela = () => {
    limparCacheFipe()
    setMarcas([])
    setRecarregar((n) => n + 1)
  }

  // Abre limpo e carrega as marcas do mês de referência mais recente.
  useEffect(() => {
    if (!open) return
    setMarca('')
    setModelo('')
    setAno('')
    setFiltro('')
    setModelos([])
    setAnos([])
    setPreco(null)
    setErro(null)
    setCarregando('marcas')
    ;(async () => {
      const refs = await getFipeReferencias()
      const atual = refs.data?.[0]?.code
      if (!atual) {
        setErro(refs.error || 'Não foi possível consultar a tabela FIPE agora.')
        setCarregando(null)
        return
      }
      setRef(String(atual))
      const m = await getFipeMarcas(String(atual))
      if (m.error || !m.data) setErro(m.error || 'Não foi possível carregar as marcas.')
      else setMarcas(m.data)
      setCarregando(null)
    })()
  }, [open, recarregar])

  const escolherMarca = async (valor: string) => {
    setMarca(valor)
    setModelo('')
    setAno('')
    setFiltro('')
    setModelos([])
    setAnos([])
    setPreco(null)
    setErro(null)
    setCarregando('modelos')
    const r = await getFipeModelos(valor, ref)
    if (r.error || !r.data) setErro(r.error || 'Não foi possível carregar os modelos.')
    else setModelos(r.data)
    setCarregando(null)
  }

  const escolherModelo = async (valor: string) => {
    setModelo(valor)
    setAno('')
    setAnos([])
    setPreco(null)
    setErro(null)
    setCarregando('anos')
    const r = await getFipeAnos(marca, valor, ref)
    if (r.error || !r.data) setErro(r.error || 'Não foi possível carregar os anos.')
    else setAnos(r.data)
    setCarregando(null)
  }

  const escolherAno = async (valor: string) => {
    setAno(valor)
    setPreco(null)
    setErro(null)
    setCarregando('preco')
    const r = await getFipePreco(marca, modelo, valor, ref)
    if (r.error || !r.data) setErro(r.error || 'Não foi possível carregar o valor.')
    else {
      setPreco(r.data)
      setModeloCadastro(sugerirModelo(r.data.model))
    }
    setCarregando(null)
  }

  const modelosFiltrados = useMemo(() => {
    const f = filtro.trim().toLowerCase()
    const lista = f ? modelos.filter((m) => m.name.toLowerCase().includes(f)) : modelos
    return lista.slice(0, 300)
  }, [modelos, filtro])

  const diverge = !!preco && codigoFipeDiverge(codigoFipeAtual, preco.codeFipe)

  const confirmar = () => {
    if (!preco) return
    onConfirmar({
      marca: preco.brand,
      modelo: modeloCadastro.trim() || sugerirModelo(preco.model),
      versao: preco.model,
      codigoFipe: preco.codeFipe,
      valorFipe: precoParaNumero(preco.price),
      mesReferencia: preco.referenceMonth,
      anoModelo: anoModeloValido(preco.modelYear) ? preco.modelYear : null,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Buscar na tabela FIPE</DialogTitle>
          <DialogDescription>
            Escolha marca, modelo e ano para corrigir marca, modelo, versão, código e valor FIPE do
            cadastro. O que a placa trouxe e a FIPE não tem (cor, chassi, ano de fabricação) não é
            apagado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label>Marca</Label>
            <Select value={marca} onValueChange={escolherMarca} disabled={carregando === 'marcas'}>
              <SelectTrigger>
                <SelectValue placeholder={carregando === 'marcas' ? 'Carregando…' : 'Escolha'} />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {marcas.map((m) => (
                  <SelectItem key={m.code} value={String(m.code)}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Modelo</Label>
            <Input
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Digite para filtrar (ex.: SW4, Civic, Argo)"
              disabled={!marca || carregando === 'modelos'}
              className="mb-2"
            />
            <Select value={modelo} onValueChange={escolherModelo} disabled={!marca}>
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    carregando === 'modelos'
                      ? 'Carregando…'
                      : modelos.length
                        ? `${modelosFiltrados.length} modelo(s)`
                        : 'Escolha a marca primeiro'
                  }
                />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {modelosFiltrados.map((m) => (
                  <SelectItem key={m.code} value={String(m.code)}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {modelos.length > 300 && !filtro && (
              <p className="text-xs text-muted-foreground mt-1">
                Mostrando os 300 primeiros de {modelos.length}. Use o filtro para achar o seu.
              </p>
            )}
          </div>

          <div>
            <Label>Ano</Label>
            <Select value={ano} onValueChange={escolherAno} disabled={!modelo}>
              <SelectTrigger>
                <SelectValue
                  placeholder={carregando === 'anos' ? 'Carregando…' : 'Escolha o modelo primeiro'}
                />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {anos.map((a) => (
                  <SelectItem key={a.code} value={String(a.code)}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {carregando === 'preco' && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Buscando o valor…
            </div>
          )}

          {erro && (
            <p className="text-sm text-destructive flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {erro}
            </p>
          )}

          {preco && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-2">
              <p className="font-medium">O cadastro vai receber:</p>
              <ul className="space-y-1 text-muted-foreground">
                <li>
                  <b>Marca:</b> {preco.brand}
                </li>
                <li>
                  <b>Versão (nome da FIPE):</b> {preco.model}
                </li>
                <li>
                  <b>Código FIPE:</b> {preco.codeFipe}
                </li>
                <li>
                  <b>Valor FIPE:</b> {preco.price} ({preco.referenceMonth})
                </li>
                {anoModeloValido(preco.modelYear) ? (
                  <li>
                    <b>Ano do modelo:</b> {preco.modelYear}
                  </li>
                ) : (
                  <li>Veículo 0 km: o ano do modelo não é alterado.</li>
                )}
              </ul>
              <div>
                <Label htmlFor="modelo-cadastro">Modelo (confira e corrija se precisar)</Label>
                <Input
                  id="modelo-cadastro"
                  value={modeloCadastro}
                  onChange={(e) => setModeloCadastro(e.target.value)}
                  placeholder="Ex.: Hilux SW4"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  A FIPE não separa modelo e versão. Sugeri a primeira palavra do nome.
                </p>
              </div>
              {diverge && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    A placa indicava o código <b>{codigoFipeAtual}</b> e você escolheu{' '}
                    <b>{preco.codeFipe}</b>. Confirme se é isso mesmo antes de salvar o cadastro.
                  </span>
                </p>
              )}
            </div>
          )}
        </div>

        <div className="text-xs text-muted-foreground">
          Não achou um modelo novo?{' '}
          <button
            type="button"
            onClick={atualizarTabela}
            disabled={carregando !== null}
            className="underline underline-offset-2 hover:text-foreground disabled:opacity-50"
          >
            Atualizar tabela FIPE
          </button>{' '}
          (apaga a cópia guardada neste navegador e consulta a FIPE de novo; não altera o estoque).
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={!preco || !modeloCadastro.trim()}>
            Usar no cadastro
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
