// Mapa de rota do painel -> setor(es) que podem acessar. Uma rota com mais
// de um setor listado é liberada pra quem tiver PELO MENOS UM deles.
// Rotas fora deste mapa (ex: /admin, /admin/ajuda) ficam liberadas pra
// qualquer pessoa logada — são páginas de uso geral, não exclusivas de setor.
// admin_master sempre vê tudo, independente deste mapa.
//
// Mapeamento é decisão de negócio, não técnica — revisar com a Adriana se
// alguém reclamar de acesso faltando ou sobrando (17/08/2026).
export const ROTA_SETORES: Record<string, string[]> = {
  '/admin/estoque': ['Estoque/Portais'],
  '/admin/crm': ['Vendas'],
  '/admin/conversas': ['Vendas'],
  '/admin/agendamentos': ['Vendas'],
  '/admin/compra-venda': ['Vendas'],
  '/admin/avaliacao': ['Vendas'],
  '/admin/relatorios': ['Institucional'],
  // Atalho do relatório de estoque no menu Estoque/Portais (nome sem "s" de propósito: o match é
  // por prefixo e '/admin/relatorios' pegaria esta rota e a liberaria só para Institucional)
  '/admin/relatorio-estoque': ['Estoque/Portais'],
  '/admin/financiamento': ['Financiamentos'],
  '/admin/administrativo': ['Financeiro/Administrativo'],
  '/admin/modelos-documentos': ['Financeiro/Administrativo'],
  '/admin/portais': ['Estoque/Portais'],
  // Achado 23/08/2026: existe como rota irmã, não sub-rota de /admin/portais
  // (é acessada por um link de dentro da aba Mercado Livre do Portais, não
  // pelo menu) — por isso não caía no match por prefixo como
  // /admin/portais/revisao cai. Sem essa linha, ficava fora do mapa e o
  // guard liberava geral (rota sem entrada = liberada pra qualquer login).
  '/admin/ml-diagnosis': ['Estoque/Portais'],
  '/admin/vagas': ['Institucional'],
  '/admin/anuncios': ['Marketing'],
  '/admin/central-social': ['Marketing'],
  '/admin/conteudo': ['Marketing'],
  '/admin/design': ['Marketing'],
  '/admin/configuracoes': ['Desenvolvedor e TI'],
  '/admin/autonomia': ['Desenvolvedor e TI'],
  '/admin/prompts-ia': ['Desenvolvedor e TI'],
  '/admin/usuarios': ['Desenvolvedor e TI'],
  '/admin/auditoria': ['Desenvolvedor e TI'],
  '/admin/logs': ['Desenvolvedor e TI'],
}

export function rotaLiberada(
  pathname: string,
  nivel: string | null,
  setorNomes: string[],
): boolean {
  if (nivel === 'admin_master') return true
  const entry = Object.entries(ROTA_SETORES).find(([path]) => pathname.startsWith(path))
  if (!entry) return true
  const setoresNecessarios = entry[1]
  return setoresNecessarios.some((s) => setorNomes.includes(s))
}
