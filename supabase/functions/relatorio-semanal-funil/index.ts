import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { isInternalRequestAuthorized, unauthorizedResponse } from '../_shared/internal-auth.ts'
import {
  avisos,
  dataBR,
  hojeEmBrasilia,
  moeda,
  NOME_PLATAFORMA,
  nomeCanal,
  porPlataforma,
  segundaDaSemana,
  somarDias,
  totais,
  type Funil,
} from '../_shared/funil.ts'

// Etapa 5 do funil (21/12/2026): e-mail com os totais da semana anterior (segunda a domingo).
// Só totais, nenhum dado de cliente. Destino nos secrets RELATORIO_EMAILS ou, na falta dele,
// ALERTA_EMAILS. `{ "ensaio": true }` devolve o e-mail pronto e não envia.

const REMETENTE = 'Carro e Cia Veículos <vendas@carroeciamotors.com.br>'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const escapar = (v: unknown) =>
  String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function tabela(cabecalho: string[], linhas: (string | number)[][]) {
  const celula = (tag: string, v: unknown, i: number) =>
    `<${tag} style="padding:6px 10px;border-bottom:1px solid #ddd;text-align:${i ? 'right' : 'left'}">${escapar(v)}</${tag}>`
  const linha = (tag: string, l: unknown[]) =>
    `<tr>${l.map((v, i) => celula(tag, v, i)).join('')}</tr>`
  return `<table style="border-collapse:collapse;font-size:14px;margin:8px 0 20px">${linha('th', cabecalho)}${linhas.map((l) => linha('td', l)).join('')}</table>`
}

function montarEmail(atual: Funil, anterior: Funil, hoje: string) {
  const t = totais(atual)
  const a = totais(anterior)
  const periodo = `${dataBR(atual.inicio)} a ${dataBR(atual.fim)}`
  const html = `<div style="font-family:Arial,sans-serif;color:#111;max-width:680px">
<h2>Funil da semana: ${periodo}</h2>
${tabela(
  ['', 'Esta semana', 'Semana anterior'],
  [
    ['Leads novos', t.leads, a.leads],
    ['Leads qualificados', t.qualificados, a.qualificados],
    ['Visitas realizadas', t.visitas, a.visitas],
    ['Vendas', t.vendas, a.vendas],
    ['Valor vendido', moeda(t.valor), moeda(a.valor)],
  ],
)}
<h3>Investimento em anúncios</h3>
${tabela(
  ['', 'Gasto', 'Conversas', 'Por conversa', 'Por qualificado', 'Por venda'],
  porPlataforma(atual, hoje).map((p) => [
    NOME_PLATAFORMA[p.plataforma],
    p.gasto === null ? 'sem coleta' : moeda(p.gasto),
    p.conversas === null ? '—' : Math.round(p.conversas),
    moeda(p.porConversa),
    moeda(p.porQualificado),
    moeda(p.porVenda),
  ]),
)}
<h3>De onde vieram</h3>
${tabela(
  ['Canal', 'Leads', 'Qualificados', 'Visitas', 'Vendas'],
  atual.canais
    .toSorted((x, y) => y.leads - x.leads)
    .map((c) => [nomeCanal(c.canal), c.leads, c.qualificados, c.visitas, c.vendas]),
)}
<h3>Antes de ler os números</h3>
<ul>${avisos(atual, hoje)
    .map((x) => `<li>${escapar(x)}</li>`)
    .join('')}<li>Meta e Google contam conversa de formas diferentes; não some os dois.</li></ul>
<p>Detalhes no painel: Relatórios, aba Funil.</p></div>`
  return { assunto: `Funil da semana: ${periodo}`, html }
}

Deno.serve(async (req) => {
  if (!isInternalRequestAuthorized(req)) return unauthorizedResponse({})
  try {
    const { ensaio } = await req.json().catch(() => ({}))
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const hoje = hojeEmBrasilia()
    const inicio = somarDias(segundaDaSemana(hoje), -7)
    const buscar = async (de: string) => {
      const { data, error } = await supabase.rpc('relatorio_funil', {
        p_inicio: de,
        p_fim: somarDias(de, 6),
      })
      if (error) throw new Error(error.message)
      return data as Funil
    }
    const [atual, anterior] = await Promise.all([buscar(inicio), buscar(somarDias(inicio, -7))])
    const { assunto, html } = montarEmail(atual, anterior, hoje)

    const destinos = (Deno.env.get('RELATORIO_EMAILS') || Deno.env.get('ALERTA_EMAILS') || '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean)
    if (ensaio === true) {
      return json({ ok: true, ensaio: true, assunto, html, destinos: destinos.length })
    }
    const chave = Deno.env.get('RESEND_API_KEY')
    if (!chave || destinos.length === 0)
      throw new Error('E-mail de destino ou Resend sem configurar')
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${chave}`,
        // Chamada repetida no mesmo dia não manda dois e-mails.
        'Idempotency-Key': `funil-${inicio}`,
      },
      body: JSON.stringify({ from: REMETENTE, to: destinos, subject: assunto, html }),
    })
    if (!res.ok) throw new Error(`Resend recusou o e-mail (${res.status})`)
    return json({ ok: true, destinos: destinos.length })
  } catch (e) {
    console.error('relatorio-semanal-funil:', (e as Error).message)
    return json({ ok: false, erro: (e as Error).message }, 500)
  }
})
