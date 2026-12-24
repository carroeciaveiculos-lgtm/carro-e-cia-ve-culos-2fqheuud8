// Retirada automática da OLX (24/12/2026): decide quais anúncios de carros que saíram do estoque
// podem ser retirados agora. Parte pura, sem rede nem banco, para poder testar.

// Só saída definitiva do estoque. "rascunho" fica de fora: o carro pode estar só sendo corrigido.
export const STATUS_FORA_DO_ESTOQUE = ['vendido', 'devolvido', 'excluido']

// Mais que isto de uma vez parece engano (ex.: mudança em massa no estoque): nada é retirado.
export const MAX_RETIRADAS = 5
export const MAX_TENTATIVAS_24H = 3
// Tempo para a OLX processar um envio antes de tentar de novo.
const ESPERA_MS = 30 * 60 * 1000

export interface LinhaRetirada {
  veiculo_id: string
  status: string
  import_token_em: string | null
}

export function decidirRetirada(
  linhas: LinhaRetirada[],
  tentativas: Map<string, number>,
  agora: number,
): { freio: boolean; retirar: string[]; aguardando: string[]; esgotados: string[] } {
  const saida = {
    freio: linhas.length > MAX_RETIRADAS,
    retirar: [] as string[],
    aguardando: [] as string[],
    esgotados: [] as string[],
  }
  if (saida.freio) return saida
  for (const l of linhas) {
    const enviadoEm = l.import_token_em ? Date.parse(l.import_token_em) : NaN
    if (l.status === 'enviado' && agora - enviadoEm < ESPERA_MS) saida.aguardando.push(l.veiculo_id)
    else if ((tentativas.get(l.veiculo_id) ?? 0) >= MAX_TENTATIVAS_24H)
      saida.esgotados.push(l.veiculo_id)
    else saida.retirar.push(l.veiculo_id)
  }
  return saida
}
