import { Badge } from '@/components/ui/badge'
import { ExternalLink, Loader2 } from 'lucide-react'
import type { Plataforma, SituacaoOlx } from '@/services/plataformas'

interface Props {
  plataforma: Plataforma
  situacao?: SituacaoOlx
  carregando: boolean
  aviso: string | null
}

const COR_ROTULO: Record<string, string> = {
  Publicado: 'bg-green-100 text-green-700',
  'Em análise': 'bg-amber-100 text-amber-700',
  Recusado: 'bg-red-100 text-red-700',
  Erro: 'bg-red-100 text-red-700',
}

function textoModalidade(situacao: SituacaoOlx | undefined, conferido: boolean): string {
  if (!situacao && !conferido) return 'não informada'
  if (!situacao?.publicado) return 'sem anúncio no ar'
  if (situacao.destaque === null) return 'não informada'
  return situacao.destaque ? 'Destaque Ouro' : 'Básico'
}

// 22/12/2026: a OLX tem cartão próprio. O PortalCard lia a flag `publicado_olx`, e os botões
// Publicar/Despublicar e o seletor "Básico/Completo" só mudavam essa flag, sem avisar a OLX.
// Aqui só aparece o que foi lido na OLX.
export function OlxVeiculoCard({ plataforma, situacao, carregando, aviso }: Props) {
  const rotulo = situacao?.rotulo ?? (aviso ? 'Não conferido' : 'Não publicado')
  return (
    <div className="border rounded-lg p-3 space-y-2 border-gray-200 bg-white">
      <div className="flex items-center gap-2">
        <div
          className="w-3 h-3 rounded-full shrink-0"
          style={{ backgroundColor: plataforma.cor || '#999' }}
        />
        <span className="font-medium text-sm flex-1 truncate">{plataforma.nome}</span>
        {!carregando && (
          <Badge className={`text-[10px] ${COR_ROTULO[rotulo] ?? 'bg-gray-100 text-gray-600'}`}>
            {rotulo}
          </Badge>
        )}
      </div>

      {carregando ? (
        <p className="text-xs text-gray-400 flex items-center gap-1.5">
          <Loader2 className="w-3 h-3 animate-spin" /> Consultando a OLX...
        </p>
      ) : (
        <>
          <p className="text-xs text-gray-500">
            Modalidade:{' '}
            <span className="font-medium text-gray-800">{textoModalidade(situacao, !aviso)}</span>
          </p>
          {situacao?.publicado && situacao.url && (
            <a
              href={situacao.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline inline-flex items-center gap-0.5 text-[10px]"
            >
              Ver anúncio <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
          {aviso && <p className="text-[10px] text-amber-700">{aviso}</p>}
        </>
      )}

      <p className="text-[10px] text-gray-400">
        Publicar, destacar ou tirar do ar ainda não é feito por esta tela: use o painel da OLX.
      </p>
    </div>
  )
}
