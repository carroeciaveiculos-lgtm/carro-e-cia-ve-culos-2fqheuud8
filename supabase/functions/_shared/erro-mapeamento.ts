/**
 * Erro de mapeamento com tipo (01/12/2026), para a nina-estoque escolher o HTTP
 * (404 ou 422). A mensagem é a mesma que as portas do painel sempre devolveram.
 */
export class ErroMapeamento extends Error {
  tipo: 'regra' | 'nao_encontrado'
  constructor(tipo: 'regra' | 'nao_encontrado', mensagem: string) {
    super(mensagem)
    this.tipo = tipo
  }
}
