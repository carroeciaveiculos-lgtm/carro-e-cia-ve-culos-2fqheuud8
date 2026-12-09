import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { SetoresSelect } from './SetoresSelect'
import { normalizarWhatsApp } from '@/services/usuarios'
import { mensagemErroAmigavel } from '@/lib/friendly-error'

// A Auth do Supabase só conta como símbolo estes caracteres (lista da própria mensagem de erro dela,
// 07/12/2026). Espaço, acento, ç, € etc. NÃO contam: antes a tela aceitava e o servidor recusava.
// Barra invertida (92) e acento grave (96) por código, para não depender de escape.
const SIMBOLOS_AUTH =
  "!@#$%^&*()_+-=[]{};'" + String.fromCharCode(92) + ':"|<>?,./' + String.fromCharCode(96) + '~'

const MSG_REGRA_SENHA = `Use no mínimo 8 caracteres com letra minúscula, letra maiúscula, número e um destes símbolos: ${[...SIMBOLOS_AUTH].join(' ')} (sem espaço, acento ou ç).`

function senhaForte(s: string) {
  const semCaractereForaDaLista = [...s].every(
    (c) => /[A-Za-z0-9]/.test(c) || SIMBOLOS_AUTH.includes(c),
  )
  return (
    semCaractereForaDaLista &&
    /[a-z]/.test(s) &&
    /[A-Z]/.test(s) &&
    /[0-9]/.test(s) &&
    [...s].some((c) => SIMBOLOS_AUTH.includes(c))
  )
}

// Mensagem que já veio em português da function criar-usuario-admin: pode ser mostrada como está.
// Qualquer outro erro (rede, driver) passa por mensagemErroAmigavel para nunca aparecer em inglês.
class ErroEmPortugues extends Error {}

// Lê o corpo JSON da resposta de erro de uma Edge Function (FunctionsHttpError).
// Só devolve a mensagem do CORPO (já em português); a mensagem padrão do supabase-js é em inglês.
async function mensagemDoErro(error: any): Promise<string | null> {
  try {
    const corpo = await error?.context?.json?.()
    if (corpo?.error) return String(corpo.error)
  } catch {
    // corpo ausente ou não-JSON: cai na mensagem padrão
  }
  return null
}

interface CriarUsuarioModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function CriarUsuarioModal({ open, onOpenChange, onSuccess }: CriarUsuarioModalProps) {
  const { toast } = useToast()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [nivel, setNivel] = useState('operador')
  const [setorIds, setSetorIds] = useState<string[]>([])
  const [whatsapp, setWhatsapp] = useState('')
  const [endereco, setEndereco] = useState('')
  const [loading, setLoading] = useState(false)

  const reset = () => {
    setNome('')
    setEmail('')
    setSenha('')
    setNivel('operador')
    setSetorIds([])
    setWhatsapp('')
    setEndereco('')
  }

  const handleCreate = async () => {
    if (!nome || !email || !senha) {
      toast({ title: 'Preencha nome, e-mail e senha', variant: 'destructive' })
      return
    }
    if (senha.length < 8) {
      toast({ title: 'A senha precisa ter no mínimo 8 caracteres', variant: 'destructive' })
      return
    }
    // A Auth do Supabase exige as 4 classes de caractere (achado 07/12/2026: duas tentativas
    // recusadas sem a tela explicar o motivo). Avisa aqui, antes de chamar o servidor.
    if (!senhaForte(senha)) {
      toast({
        title: 'Senha fraca demais',
        description: MSG_REGRA_SENHA,
        variant: 'destructive',
      })
      return
    }

    if (whatsapp.trim() && !/^\d{12,13}$/.test(normalizarWhatsApp(whatsapp))) {
      toast({
        title: 'WhatsApp inválido',
        description: 'Use DDD + número, por exemplo (34) 99999-9999.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('criar-usuario-admin', {
        body: {
          nome,
          email,
          senha,
          nivel,
          setorIds,
          whatsapp: normalizarWhatsApp(whatsapp),
          endereco: endereco.trim(),
        },
      })

      if (error || data?.error) {
        // Resposta não-2xx: o supabase-js devolve `data` vazio e deixa o corpo (com a mensagem
        // real, já em português) em error.context. Sem ler isso, só aparecia "non-2xx status code".
        const detalhe = data?.error || (await mensagemDoErro(error))
        throw new ErroEmPortugues(
          detalhe || 'Não foi possível criar o usuário. Confira a conexão e tente de novo.',
        )
      }

      // A function devolve `warning` (em português) quando o usuário foi criado mas WhatsApp/endereço
      // ou setores falharam. Antes esse aviso era ignorado e aparecia só "criado com sucesso".
      if (data?.warning) {
        toast({ title: 'Usuário criado, com um aviso', description: data.warning })
      } else {
        toast({ title: 'Usuário criado com sucesso!' })
      }
      reset()
      onOpenChange(false)
      onSuccess()
    } catch (e: any) {
      toast({
        title: 'Erro ao criar usuário',
        description: e instanceof ErroEmPortugues ? e.message : mensagemErroAmigavel(e),
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[#0D47A1]">Criar Usuário</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Nome</Label>
            <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="senha">
              Senha (mín. 8, com maiúscula, minúscula, número e símbolo)
            </Label>
            <Input
              id="senha"
              type="text"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Combine a senha com a pessoa antes de criar"
            />
          </div>

          <div className="space-y-2">
            <Label>Nível de Acesso</Label>
            <Select value={nivel} onValueChange={setNivel}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin_master">Admin Master</SelectItem>
                <SelectItem value="gerente">Gerente</SelectItem>
                <SelectItem value="operador">Operador</SelectItem>
                <SelectItem value="bloqueado">Bloqueado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="whatsapp">WhatsApp (opcional)</Label>
              <Input
                id="whatsapp"
                inputMode="tel"
                placeholder="(34) 99999-9999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endereco">Endereço (opcional)</Label>
              <Input
                id="endereco"
                placeholder="Rua, número, bairro, cidade"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            WhatsApp e endereço ficam visíveis só para Admin Master e para a própria pessoa.
          </p>

          <div className="space-y-3">
            <Label>Setores (define o que a pessoa vê e acessa no painel)</Label>
            <SetoresSelect selecionados={setorIds} onChange={setSetorIds} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancelar
          </Button>
          <Button
            className="bg-[#1565C0] hover:bg-[#0D47A1]"
            onClick={handleCreate}
            disabled={loading}
          >
            {loading ? 'Criando...' : 'Criar Usuário'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
