// Entrada única dos leads de portal (07/12/2026, Fase 1 do plano de paridade com a Skalo,
// docs/plano-paridade-skalo.md). Usada por portais-email-leads (e-mail), napista-leads-sync (API)
// e ml-webhook (Mercado Livre).
//
// Duas travas contra duplicado, nesta ordem:
// 1. `portal_leads_recebidos.chave` é única: o mesmo aviso (e-mail, lead do NaPista, aviso do
//    Mercado Livre) nunca é processado duas vezes, mesmo que chegue de novo.
// 2. A trava por telefone/e-mail de `lead-dedup.ts`: se o cliente já tem lead ativo (de qualquer
//    origem, inclusive o mesmo cliente vindo pelo e-mail E pela API), reaproveita e anota.
// 3. O lead "gêmeo" do mesmo portal (13/12/2026): um aviso com telefone e outro sem, do mesmo
//    cliente, viram UM lead, e o telefone/e-mail/nome que faltavam são completados.
//
// A primeira mensagem ao cliente é pedida à Clara (ai-sdr `abertura_portal`, template aprovado),
// em ensaio até o segredo CLARA_ABERTURA_PORTAL ser "ativa". O lead novo dispara o aviso à equipe pela regra do banco
// (aviso-lead-novo), como qualquer outro lead.

import {
  anexarNotaContato,
  camposParaCompletar,
  encontrarGemeoRecente,
  encontrarLeadAtivo,
  encontrarLeadPorNomeVeiculo,
  normalizarTelefone,
} from './lead-dedup.ts'
import { sugerirRespostaSemTelefone } from './lead-sem-telefone.ts'

export type OrigemPortal = 'napista' | 'webmotors' | 'olx' | 'mercadolivre'

export interface LeadPortalEntrada {
  /** Identificador único do aviso, ex.: `email:<message-id>`, `napista:<id>`, `ml:/vis/leads/<id>`. */
  chave: string
  origem: OrigemPortal
  nome?: string | null
  telefone?: string | null
  email?: string | null
  veiculoInteresse?: string | null
  veiculoId?: string | null
  /** Id do lead no portal, gravado em leads.external_lead_id. */
  externalId?: string | null
  /** Texto curto que vai para as observações (ex.: a pergunta feita no anúncio). */
  observacao?: string | null
  temperatura?: 'frio' | 'morno' | 'quente'
  /** Pergunta pública do Mercado Livre: vira lead mesmo sem telefone e sem e-mail. */
  permitirSemContato?: boolean
}

// Janela para achar o lead "gêmeo" do mesmo cliente no mesmo portal (ver lead-dedup.ts). No ML os
// dois avisos chegam no mesmo minuto; na OLX o e-mail pode vir horas depois do chat. NaPista e
// Webmotors sempre trazem telefone: a trava por telefone já basta.
const JANELA_GEMEO_HORAS: Record<OrigemPortal, number> = {
  mercadolivre: 2,
  olx: 48,
  napista: 0,
  webmotors: 0,
}

export type ResultadoLeadPortal =
  | { status: 'novo' | 'reaproveitado'; leadId: string }
  | { status: 'ja_processado' }
  | { status: 'erro'; erro: string }

/** Celular/fixo do Brasil com DDD e sem o 55 ganha o 55, no mesmo formato do WhatsApp. */
export function telefoneComPais(telefone: string | null | undefined): string {
  const d = normalizarTelefone(telefone)
  if (d.length === 10 || d.length === 11) return `55${d}`
  return d
}

async function acharLeadAtivo(supabase: any, telefone: string, email: string | null) {
  const porTelefone = telefone ? await encontrarLeadAtivo(supabase, { telefone }) : null
  if (porTelefone) return porTelefone
  // O mesmo número pode estar gravado sem o 55 (formulário do site).
  if (telefone.startsWith('55')) {
    const semPais = await encontrarLeadAtivo(supabase, { telefone: telefone.slice(2) })
    if (semPais) return semPais
  }
  return email ? await encontrarLeadAtivo(supabase, { email }) : null
}

// Pede à Clara a primeira mensagem (template) ao lead novo. Nunca derruba o registro do lead: se
// falhar, o lead já está salvo e a equipe já foi avisada. Em ensaio (padrão) a Clara não envia nada.
async function abrirConversaClara(leadId: string): Promise<void> {
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !chave) return
    const res = await fetch(`${url}/functions/v1/ai-sdr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
      body: JSON.stringify({ action: 'abertura_portal', lead_id: leadId }),
      signal: AbortSignal.timeout(25_000),
    })
    if (!res.ok) console.error('abertura_portal falhou:', res.status)
  } catch (e) {
    console.error('abertura_portal erro:', e instanceof Error ? e.message : e)
  }
}

export async function registrarLeadPortal(
  supabase: any,
  entrada: LeadPortalEntrada,
): Promise<ResultadoLeadPortal> {
  // Trava 1: reserva a chave. Se já existe, o aviso já foi tratado antes.
  const { data: reserva, error: erroReserva } = await supabase
    .from('portal_leads_recebidos')
    .upsert(
      { chave: entrada.chave, origem: entrada.origem, status: 'processando' },
      { onConflict: 'chave', ignoreDuplicates: true },
    )
    .select('id')
    .maybeSingle()
  if (erroReserva) return { status: 'erro', erro: `registro: ${erroReserva.message}` }
  if (!reserva) return { status: 'ja_processado' }

  const finalizar = (campos: Record<string, unknown>) =>
    supabase.from('portal_leads_recebidos').update(campos).eq('id', reserva.id)

  try {
    const telefone = telefoneComPais(entrada.telefone)
    const email = entrada.email?.trim().toLowerCase() || null
    if (!telefone && !email && !entrada.permitirSemContato) {
      throw new Error('sem telefone nem e-mail')
    }

    // Trava 2: cliente que já tem lead ativo (só dá para saber com telefone ou e-mail).
    // Trava 3 (13/12/2026): o lead "gêmeo" do mesmo cliente no mesmo portal, em que um dos avisos
    // trouxe o telefone e o outro não (pergunta x pessoa interessada no ML; chat x e-mail na OLX).
    const criterioGemeo = {
      nome: entrada.nome,
      veiculoId: entrada.veiculoId,
      veiculo: entrada.veiculoInteresse,
    }
    const janela = JANELA_GEMEO_HORAS[entrada.origem] ?? 0
    const existente =
      telefone || email
        ? ((await acharLeadAtivo(supabase, telefone, email)) ??
          (await encontrarGemeoRecente(supabase, entrada.origem, janela, {
            ...criterioGemeo,
            gemeoComContato: false,
          })))
        : ((await encontrarLeadPorNomeVeiculo(supabase, {
            nome: entrada.nome,
            veiculo: entrada.veiculoInteresse,
          })) ??
          (await encontrarGemeoRecente(supabase, entrada.origem, janela, {
            ...criterioGemeo,
            gemeoComContato: true,
          })))
    if (existente) {
      const nota = anexarNotaContato(
        existente.observacoes,
        `${entrada.origem}${telefone || email ? '' : ' chat (mensagem nova, responder no app da OLX)'}${entrada.veiculoInteresse ? ` (${entrada.veiculoInteresse})` : ''}`,
      )
      // O texto do aviso (ex.: a pergunta feita no anúncio do ML) não se perde ao juntar.
      const notaComTexto = entrada.observacao ? `${nota}\n${entrada.observacao}` : nota
      // Completa o que falta no lead (telefone, e-mail, nome real) sem trocar o que já existe.
      // Antes só anotava, e o lead ficava sem telefone mesmo com o número chegando depois.
      const completar = camposParaCompletar(existente, {
        nome: entrada.nome,
        telefone: telefone || null,
        email,
      })
      const { error } = await supabase
        .from('leads')
        .update({ ...completar, observacoes: notaComTexto, updated_at: new Date().toISOString() })
        .eq('id', existente.id)
      if (error) throw new Error(`atualizar lead: ${error.message}`)
      await finalizar({ status: 'reaproveitado', lead_id: existente.id })
      // O lead não tinha telefone e agora tem: a Clara pode abrir a conversa. Ela mesma pula quem já
      // tem conversa, IA desligada ou número da equipe, então chamar aqui não manda nada em dobro.
      if (completar.telefone) await abrirConversaClara(existente.id)
      return { status: 'reaproveitado', leadId: existente.id }
    }

    const { data: lead, error } = await supabase
      .from('leads')
      .insert({
        nome: entrada.nome?.trim() || `Lead ${entrada.origem}`,
        telefone: telefone || null,
        email,
        origem: entrada.origem,
        source: entrada.origem,
        external_lead_id: entrada.externalId ?? null,
        tipo: 'compra',
        status: 'novo',
        temperatura: entrada.temperatura ?? 'quente',
        veiculo_id: entrada.veiculoId ?? null,
        veiculo_interesse: entrada.veiculoInteresse ?? null,
        observacoes: entrada.observacao ?? null,
      })
      .select('id')
      .single()
    if (error) throw new Error(`criar lead: ${error.message}`)

    await finalizar({ status: 'novo', lead_id: lead.id })
    // Sem telefone não há por onde a Clara abrir conversa (ex.: aviso de chat da OLX): ela deixa uma
    // nota interna com a resposta sugerida para a equipe responder pelo app/site do portal.
    if (telefone) await abrirConversaClara(lead.id)
    else await sugerirRespostaSemTelefone(supabase, lead.id)
    return { status: 'novo', leadId: lead.id }
  } catch (e) {
    const erro = String(e instanceof Error ? e.message : e).slice(0, 300)
    if (erro === 'sem telefone nem e-mail') {
      // Erro permanente: fica registrado para conferência e não é tentado de novo.
      await finalizar({ status: 'erro', erro })
    } else {
      // Erro passageiro (banco, rede): solta a chave para a próxima rodada tentar de novo.
      await supabase.from('portal_leads_recebidos').delete().eq('id', reserva.id)
    }
    return { status: 'erro', erro }
  }
}
