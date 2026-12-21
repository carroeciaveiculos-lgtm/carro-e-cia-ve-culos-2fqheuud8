import { createPortal } from 'react-dom'
import { BRAND } from '@/lib/brand'
import {
  ROTULO_ETIQUETA,
  ROTULO_OBJETIVO,
  inteiro,
  moeda,
  pct,
  rotuloFormato,
  textoVariacao,
  type Comparacao,
  type LinhaAnuncio,
  type Plataforma,
  type LinhaGrupo,
  type ResumoCopy,
  type Totais,
} from '@/lib/ads-monitoramento'

// Folha de impressão do Monitoramento de Campanhas (18/12/2026): A4 vertical, para a copywriter
// (Adriana) levar o resumo e o ranking. Mesmo esquema do Relatório de Estoque: a folha vive num
// portal no <body>, escondida na tela; na prévia aparece por cima do painel e, ao imprimir, o CSS
// esconde todo o resto. Só números de anúncio: nenhum dado de cliente.

interface Props {
  previa: boolean
  onFechar: () => void
  onImprimir: () => void
  impressoEm: Date
  filtros: string
  plataforma: Plataforma
  comparacao: Comparacao
  objetivos: LinhaGrupo[]
  linhas: LinhaAnuncio[]
  totais: Totais
  formatos: LinhaGrupo[]
  idadeSexo: LinhaGrupo[]
  posicoes: LinhaGrupo[]
  resumo: ResumoCopy
}

const CSS = `
@page { size: A4 portrait; margin: 12mm; }
#monitoramento-impressao-root { display: none; }
#monitoramento-impressao-root.previa { display: block; position: fixed; inset: 0; z-index: 9999;
  background: #525659; overflow: auto; }
#monitoramento-impressao-root .barra { position: sticky; top: 0; z-index: 1; display: flex;
  align-items: center; justify-content: space-between; gap: 12px; padding: 10px 20px;
  background: #2f3235; color: #fff; font: 13px Arial, Helvetica, sans-serif; }
#monitoramento-impressao-root .barra .acoes { display: flex; gap: 8px; }
#monitoramento-impressao-root .barra button { cursor: pointer; border: 0; border-radius: 6px;
  padding: 8px 14px; font: bold 13px Arial, Helvetica, sans-serif; }
#monitoramento-impressao-root .barra .imp { background: #2563eb; color: #fff; }
#monitoramento-impressao-root .barra .fec { background: #e5e7eb; color: #111; }
#monitoramento-impressao-root .papel { width: 210mm; min-height: 297mm; margin: 16px auto;
  background: #fff; padding: 12mm; box-sizing: border-box; box-shadow: 0 2px 12px rgba(0,0,0,.5); }
@media print {
  body > *:not(#monitoramento-impressao-root) { display: none !important; }
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
  #monitoramento-impressao-root, #monitoramento-impressao-root.previa { display: block !important;
    position: static !important; overflow: visible !important; background: none !important; }
  #monitoramento-impressao-root .barra { display: none !important; }
  #monitoramento-impressao-root .papel { width: auto; min-height: 0; margin: 0; padding: 0;
    box-shadow: none; }
}
#mon-imp { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 8.5pt; }
#mon-imp .cab { display: flex; align-items: center; justify-content: space-between;
  border-bottom: 0.6mm solid #b91c1c; padding-bottom: 3mm; margin-bottom: 3mm; }
#mon-imp .cab img { height: 14mm; width: auto; }
#mon-imp .cab .tit { text-align: right; }
#mon-imp .cab h1 { margin: 0; font-size: 14pt; text-transform: uppercase; }
#mon-imp .cab p { margin: 0.8mm 0 0; font-size: 8pt; color: #444; }
#mon-imp .info { display: flex; justify-content: space-between; gap: 6mm; font-size: 8pt;
  color: #333; margin-bottom: 3mm; }
#mon-imp .kpis { display: flex; gap: 3mm; margin-bottom: 4mm; }
#mon-imp .kpis div { flex: 1; border: 0.2mm solid #d1d5db; border-radius: 1.5mm; padding: 2mm; }
#mon-imp .kpis span { display: block; font-size: 7pt; color: #555; }
#mon-imp .kpis b { font-size: 11pt; }
#mon-imp .kpis small { display: block; font-size: 6.5pt; color: #666; }
#mon-imp h2 { font-size: 10pt; margin: 4mm 0 1.5mm; text-transform: uppercase; color: #1f2937; }
#mon-imp ul { margin: 0 0 2mm; padding-left: 5mm; }
#mon-imp li { margin-bottom: 0.8mm; }
#mon-imp .aviso { background: #fef3c7; padding: 1.5mm 2mm; border-radius: 1mm; margin-bottom: 2mm; }
#mon-imp table { width: 100%; border-collapse: collapse; table-layout: auto; }
#mon-imp thead { display: table-header-group; }
#mon-imp tr { page-break-inside: avoid; break-inside: avoid; }
#mon-imp th { background: #1f2937; color: #fff; text-align: left; font-size: 7pt;
  padding: 1.4mm 1.2mm; text-transform: uppercase; }
#mon-imp td { padding: 1.1mm 1.2mm; border-bottom: 0.2mm solid #d1d5db; vertical-align: middle; }
#mon-imp tbody tr:nth-child(even) td { background: #f3f4f6; }
#mon-imp .dir { text-align: right; white-space: nowrap; }
#mon-imp td img { width: 11mm; height: 11mm; object-fit: cover; border-radius: 1mm; display: block; }
#mon-imp .sub { color: #555; font-size: 7pt; }
#mon-imp .rodape { margin-top: 4mm; font-size: 7pt; color: #555; }
`

const dataHora = (d: Date) =>
  `${d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} às ${d.toLocaleTimeString(
    'pt-BR',
    { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' },
  )}`

function TabelaGrupoImp({ titulo, linhas }: { titulo: string; linhas: LinhaGrupo[] }) {
  if (linhas.length === 0) return null
  return (
    <>
      <h2>{titulo}</h2>
      <table>
        <thead>
          <tr>
            <th>Grupo</th>
            <th className="dir">Gasto</th>
            <th className="dir">% gasto</th>
            <th className="dir">Conversas</th>
            <th className="dir">% conversas</th>
            <th className="dir">Custo/conv.</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave}>
              <td>{l.rotulo}</td>
              <td className="dir">{moeda(l.gasto)}</td>
              <td className="dir">{pct(l.pctGasto, 0)}</td>
              <td className="dir">{inteiro(l.conversas)}</td>
              <td className="dir">{pct(l.pctConversas, 0)}</td>
              <td className="dir">{moeda(l.custoConversa)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function MonitoramentoImpressao(p: Props) {
  const { resumo, totais, comparacao } = p
  const ehGoogle = p.plataforma === 'google'
  return createPortal(
    <div id="monitoramento-impressao-root" className={p.previa ? 'previa' : undefined}>
      <style>{CSS}</style>
      <div className="barra">
        <span>Prévia da impressão (A4 vertical).</span>
        <div className="acoes">
          <button type="button" className="imp" onClick={p.onImprimir}>
            Imprimir / Salvar PDF
          </button>
          <button type="button" className="fec" onClick={p.onFechar}>
            Fechar (Esc)
          </button>
        </div>
      </div>
      <div className="papel">
        <div id="mon-imp">
          <div className="cab">
            <img src={BRAND.logoUrl} alt={BRAND.name} />
            <div className="tit">
              <h1>Monitoramento de Campanhas</h1>
              <p>
                {BRAND.name} · {ehGoogle ? 'Google Ads' : 'Meta Ads'}
              </p>
            </div>
          </div>
          <div className="info">
            <span>{p.filtros}</span>
            <span>Impresso em {dataHora(p.impressoEm)}</span>
          </div>

          <div className="kpis">
            <div>
              <span>Gasto</span>
              <b>{moeda(totais.gasto)}</b>
              <small>{textoVariacao(comparacao.gasto)}</small>
            </div>
            <div>
              <span>Conversas iniciadas</span>
              <b>{inteiro(totais.conversas)}</b>
              <small>{textoVariacao(comparacao.conversas)}</small>
            </div>
            <div>
              <span>Custo por conversa</span>
              <b>{moeda(totais.custoConversa)}</b>
              <small>{textoVariacao(comparacao.custoConversa)}</small>
            </div>
            <div>
              <span>CTR (cliques no link)</span>
              <b>{pct(totais.ctr, 2)}</b>
            </div>
            <div>
              <span>Leads no CRM</span>
              <b>{ehGoogle ? '—' : inteiro(totais.leads)}</b>
            </div>
          </div>

          <h2>Resumo para a copywriter</h2>
          {resumo.amostraPequena && (
            <p className="aviso">
              Amostra pequena ({inteiro(totais.conversas)} conversas): trate como pista, não como
              regra.
            </p>
          )}
          <p>
            <b>Seguir como padrão</b> (menor custo por conversa, 3 conversas ou mais):
          </p>
          <ul>
            {resumo.melhores.length === 0 && <li>Nenhum anúncio com 3 conversas ou mais ainda.</li>}
            {resumo.melhores.map((l) => (
              <li key={l.anuncio_id}>
                {l.nome} ({rotuloFormato(l.plataforma, l.formato)}): {inteiro(l.conversas)}{' '}
                conversas a {moeda(l.custoConversa)} cada{l.titulo ? `. Título: "${l.titulo}"` : ''}
              </li>
            ))}
          </ul>
          <p>
            <b>Rever ou evitar:</b>
          </p>
          <ul>
            {resumo.piores.length === 0 && <li>Nada a apontar no período.</li>}
            {resumo.piores.map((l) => (
              <li key={l.anuncio_id}>
                {l.nome} ({rotuloFormato(l.plataforma, l.formato)}): {moeda(l.gasto)} gastos,{' '}
                {l.conversas === 0
                  ? 'nenhuma conversa'
                  : `${inteiro(l.conversas)} conversas a ${moeda(l.custoConversa)} cada`}
              </li>
            ))}
          </ul>
          <ul>
            <li>
              Objetivo com menor custo por conversa:{' '}
              {resumo.melhorObjetivo
                ? `${resumo.melhorObjetivo.rotulo} (${moeda(resumo.melhorObjetivo.custoConversa)})`
                : 'ainda sem conversas suficientes'}
            </li>
            <li>
              Formato com menor custo por conversa:{' '}
              {resumo.melhorFormato
                ? `${resumo.melhorFormato.rotulo} (${moeda(resumo.melhorFormato.custoConversa)})`
                : 'ainda sem conversas suficientes'}
            </li>
            {!ehGoogle && (
              <>
                <li>
                  Público que mais conversou:{' '}
                  {resumo.publicoTop
                    ? `${resumo.publicoTop.rotulo}, ${pct(resumo.publicoTop.pctConversas, 0)} das conversas com ${pct(resumo.publicoTop.pctGasto, 0)} do gasto`
                    : 'sem dados'}
                </li>
                <li>
                  Posicionamento com menor custo por conversa:{' '}
                  {resumo.posicaoTop
                    ? `${resumo.posicaoTop.rotulo} (${moeda(resumo.posicaoTop.custoConversa)})`
                    : 'ainda sem conversas suficientes'}
                </li>
              </>
            )}
            {resumo.foraDoPadrao > 0 && (
              <li>
                {inteiro(resumo.foraDoPadrao)} anúncio(s) fora do padrão de nomes (ver na tela).
              </li>
            )}
          </ul>

          <h2>Ranking dos anúncios</h2>
          <table>
            <thead>
              <tr>
                <th />
                <th>Anúncio</th>
                <th>Situação</th>
                <th className="dir">Gasto</th>
                <th className="dir">Impr.</th>
                <th className="dir">CTR</th>
                <th className="dir">Conv.</th>
                <th className="dir">Custo/conv.</th>
                <th className="dir">Leads</th>
              </tr>
            </thead>
            <tbody>
              {p.linhas.map((l) => (
                <tr key={l.anuncio_id}>
                  <td>{l.imagem_url ? <img src={l.imagem_url} alt="" /> : null}</td>
                  <td>
                    {l.nome}
                    <div className="sub">
                      {rotuloFormato(l.plataforma, l.formato)} · {ROTULO_OBJETIVO[l.objetivo]}
                      {l.campanha_nome ? ` · ${l.campanha_nome}` : ''}
                    </div>
                  </td>
                  <td>{ROTULO_ETIQUETA[l.etiqueta]}</td>
                  <td className="dir">{moeda(l.gasto)}</td>
                  <td className="dir">{inteiro(l.impressoes)}</td>
                  <td className="dir">{pct(l.ctr, 2)}</td>
                  <td className="dir">{inteiro(l.conversas)}</td>
                  <td className="dir">{moeda(l.custoConversa)}</td>
                  <td className="dir">{ehGoogle ? '—' : inteiro(l.leads)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <TabelaGrupoImp titulo="Por objetivo" linhas={p.objetivos} />
          <TabelaGrupoImp titulo="Por formato" linhas={p.formatos} />
          {!ehGoogle && (
            <>
              <TabelaGrupoImp titulo="Público: sexo e idade (conta inteira)" linhas={p.idadeSexo} />
              <TabelaGrupoImp
                titulo="Onde o anúncio apareceu (conta inteira)"
                linhas={p.posicoes}
              />
            </>
          )}

          <p className="rodape">
            {ehGoogle
              ? 'Conversa iniciada = conversão "Conversation started" contada pelo Google (atribuição do Google; não somar com a Meta). Variação = comparação com o período anterior de mesmo tamanho.'
              : 'Conversa iniciada = métrica da Meta "conversas por mensagem iniciadas" (janela de 7 dias). A Meta não informa renda nem classe social. Leads no CRM = leads com o id do anúncio gravado no clique para o WhatsApp. Variação = comparação com o período anterior de mesmo tamanho.'}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
