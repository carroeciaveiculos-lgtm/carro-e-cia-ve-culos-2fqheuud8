import { jsPDF } from 'npm:jspdf@2.5.2'

// PDF dos termos de entrada e de entrega (18/12/2026). Fica nesta pasta, e não
// em _shared/pdf-generator.ts, de propósito: aquele cabeçalho ainda é da
// TRANSLUGA e é usado por outras functions; mexer em _shared redeploya TODAS
// as functions pelo workflow. Aqui o cabeçalho e o rodapé são da LGA, que é a
// empresa dos contratos desde a decisão da Dryka de 18/12/2026.
export const EMPRESA_LGA = {
  razao: 'LGA COMERCIO DE VEICULOS LTDA',
  fantasia: 'CARRO E CIA MOTORS',
  cnpj: '17.125.199/0001-87',
  endereco: 'Av. Guilherme Ferreira, 1131, São Benedito, Uberaba/MG, CEP 38.022-200',
}

export function gerarPdfTermo(
  titulo: string,
  corpo: string,
  assinaturaEsquerda: string,
  assinaturaDireita: string,
): Uint8Array {
  const doc = new jsPDF()
  const margemEsquerda = 20
  const larguraUtil = 170
  let y = 20

  const rodape = () => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(140)
    doc.text(
      `Documento gerado em ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · ${EMPRESA_LGA.razao} · CNPJ ${EMPRESA_LGA.cnpj}`,
      105,
      290,
      { align: 'center' },
    )
    doc.setTextColor(0)
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(EMPRESA_LGA.fantasia, 105, y, { align: 'center' })
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100)
  doc.text(`${EMPRESA_LGA.razao} · CNPJ ${EMPRESA_LGA.cnpj}`, 105, y, { align: 'center' })
  y += 4
  doc.text(EMPRESA_LGA.endereco, 105, y, { align: 'center' })
  y += 3
  doc.setDrawColor(180)
  doc.line(margemEsquerda, y, margemEsquerda + larguraUtil, y)
  y += 10

  doc.setTextColor(0)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(titulo, margemEsquerda, y)
  y += 10

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  const linhas = doc.splitTextToSize(corpo, larguraUtil)
  for (const linha of linhas) {
    if (y > 270) {
      rodape()
      doc.addPage()
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      y = 20
    }
    doc.text(linha, margemEsquerda, y)
    y += 5.5
  }

  if (y > 240) {
    rodape()
    doc.addPage()
    y = 30
  } else {
    y += 20
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text('_______________________________', margemEsquerda, y)
  doc.text('_______________________________', margemEsquerda + 90, y)
  y += 5
  doc.text(assinaturaEsquerda, margemEsquerda, y)
  doc.text(assinaturaDireita, margemEsquerda + 90, y)
  rodape()

  return new Uint8Array(doc.output('arraybuffer'))
}
