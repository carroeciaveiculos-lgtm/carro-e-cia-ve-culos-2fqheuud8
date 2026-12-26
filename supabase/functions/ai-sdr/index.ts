import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { GeminiClient, CRM_FUNCTIONS } from '../_shared/gemini-client.ts'
import { nomeDigitadoValido, nomeAtualPareceReal } from './nome-lead.ts'
import { aplicarAvisoLgpd } from './aviso-lgpd.ts'
import {
  ajustarFerramentasHandoff,
  INSTRUCAO_APOS_PASSAR_EQUIPE,
  INSTRUCAO_JA_PASSADO,
  MARCADOR_ATENDIMENTO_HUMANO,
  MARCADOR_ENCAMINHADO_PREFIXO,
} from './handoff.ts'

// 12/12/2026: declarada aqui (e não em _shared/gemini-client.ts) para o deploy afetar só o ai-sdr.
const SALVAR_NOME_LEAD = {
  name: 'salvar_nome_lead',
  description:
    'Gravar no cadastro o nome que o cliente disse como dele (ex: "meu nome é Paulo Prado"), quando o nome atual do cadastro parecer apelido, emoji, nome de perfil ou de empresa',
  parameters: {
    type: 'OBJECT',
    properties: {
      nome: { type: 'STRING', description: 'Nome do cliente exatamente como ele disse' },
    },
    required: ['nome'],
  },
}
// 15/12/2026: descrições de solicitar_atendimento_humano e tipo_interesse_especial ajustadas
// para a Clara continuar no atendimento depois de passar à equipe (ver handoff.ts).
// 18/12/2026: definir_preferencia_resposta (cliente pede áudio ou texto), ver voz-clara.ts.
// 23/12/2026: cancelar_agendamento, confirmar_presenca e videochamada, ver agenda.ts.
// 25/12/2026: registrar_procura (carro que a loja não tem vai para Compra e Venda), ver procura.ts.
// 26/12/2026: preço e quilometragem só quando o cliente pede, ver preco-km.ts.
const FERRAMENTAS_DA_CLARA = ajustarFerramentasPrecoKm(
  ajustarFerramentasAgenda(
    ajustarFerramentasHandoff([
      ...CRM_FUNCTIONS,
      SALVAR_NOME_LEAD,
      DEFINIR_PREFERENCIA_RESPOSTA,
      CANCELAR_AGENDAMENTO,
      CONFIRMAR_PRESENCA,
      REGISTRAR_PROCURA,
    ]),
  ),
)
import {
  ajustarFerramentasPrecoKm,
  lerPedidoPrecoKm,
  ocultarNaoPedido,
  type PedidoPrecoKm,
  REGRA_PRECO_KM,
  tirarPrecoKmDoTexto,
} from './preco-km.ts'
import { COLUNAS_VEICULO_SEGURAS } from '../_shared/veiculo-safe-fields.ts'
import { enviarContatoBrevo } from '../_shared/brevo.ts'
import { recalcularAiScore } from '../_shared/lead-score.ts'
import {
  DEFINIR_PREFERENCIA_RESPOSTA,
  enviarVozWhatsApp,
  gerarVozClara,
  preferenciaValida,
  responderEmAudio,
} from './voz-clara.ts'
import { normalizarNapista as normalizarTextoBusca } from '../_shared/napista-client.ts'
import { camposDeIntencao, montarNotaFicha } from './ficha.ts'
import {
  type AgendamentoAberto,
  CANCELAR_AGENDAMENTO,
  CONFIRMAR_PRESENCA,
  INSTRUCAO_APOS_CANCELAR,
  REGRA_AGENDA,
  ajustarFerramentasAgenda,
  escolherAgendamento,
  formatarQuando,
  montarNotaAgenda,
  nomeDoTipo,
} from './agenda.ts'
import { montarNotaDiasEspeciais, recusaForaDoHorario } from './horario.ts'
import {
  TEMPLATE_ABERTURA_PORTAL,
  TEMPLATE_ABERTURA_PORTAL_SERVICO,
  ERROS_LIMITE_DIVULGACAO,
  ESPERA_NOVA_TENTATIVA_MS,
  EVENTO_ABERTURA_REAGENDADA,
  EVENTO_ABERTURA_ESGOTADA,
  decidirAbertura,
  ordemModelos,
  proximoPassoFalha,
  renderizarCorpo,
} from '../_shared/abertura-portal.ts'
import { causaDaFalha, limparErro } from '../_shared/ia-reserva.ts'
import { REGISTRAR_PROCURA, REGRA_PROCURA, registrarProcura } from './procura.ts'
import { isEquipePhone } from '../_shared/whatsapp-commands.ts'
import {
  MARCADOR_NEGOCIACAO,
  REGRA_NEGOCIACAO,
  clienteFalaEmNegociacao,
  clienteFalaEmTroca,
  formaDePagamentoDita,
  motivoParaEquipe,
  removerNegociacao,
  textoAguardeConsultor,
  textoTemNegociacao,
} from './negociacao.ts'

// Nome com que a IA se apresenta ao CLIENTE (decisão da Adriana em 09/12/2026: o mesmo do Skalo).
// Avisos internos para a equipe continuam dizendo "Clara" (nome do sistema). O texto do prompt
// (ai_prompts_config, slug sdr_whatsapp) e os templates aprovados precisam dizer o mesmo nome.
const PERSONA = 'Adriana'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

const gemini = new GeminiClient()
// Em 25/12/2026 o Gemini levou quase 2 min para recusar: passa para a reserva antes disso.
const TEMPO_MAXIMO_IA_MS = 40_000
const waToken = Deno.env.get('WHATSAPP_TOKEN') || Deno.env.get('META_WHATSAPP_ACCESS_TOKEN')!
const waPhoneId =
  Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') || Deno.env.get('META_PHONE_NUMBER_ID') || 'default_id'

// Celular pessoal da Adriana — alertas administrativos internos (pedido de
// 15/08/2026: avisar quando a Clara agenda visita/avaliação e quando passa
// atendimento pra humano).
const ADRIANA_PHONE = '5534984080220'

// Catálogo "Carro e Cia - WhatsApp" (vertical commerce, exigida pelo
// WhatsApp — o catálogo de anúncios é vertical vehicles e não pode ser
// vinculado à WABA). Vinculado em 22/09/2026, retailer_id de cada produto =
// veiculos.id (feed gerado por public-inventory-feed?formato=commerce).
const CATALOGO_WHATSAPP_ID = '1640044274302776'

// Achado 24/08/2026, pedido da Adriana: o prompt já pedia "convide pra
// visita só uma vez, não insista" desde sempre, mas numa conversa real a
// Clara convidou 4 vezes na mesma conversa — pedir educadamente em texto
// corrido não é suficiente (mesma lição do achado de temperatura). Conta
// quantas vezes um convite já apareceu nas mensagens dela pra esse lead e
// injeta isso como um fato explícito no prompt, difícil de ignorar.
const PADRAO_CONVITE_VISITA =
  /passar aqui|vir aqui na loja|dar um pulo aqui|test-?drive|conhecer (?:ele|ela) de perto|ver (?:ele|ela) de perto|agendar (?:uma )?visita/i

async function contarConvitesVisita(leadId: string): Promise<number> {
  // Achado 23/09/2026 (Adriana): sem order(), a ordem dos 50 registros não é
  // garantida pelo banco — numa conversa longa (ex: 100+ mensagens), podia
  // contar convites de qualquer subconjunto, não necessariamente os mais
  // recentes. ascending: false pega os 50 últimos de fato.
  const { data } = await supabase
    .from('conversation_history')
    .select('message_text')
    .eq('lead_id', leadId)
    .eq('sender', 'bot')
    .order('created_at', { ascending: false })
    .limit(50)
  return (data || []).filter((m: any) => PADRAO_CONVITE_VISITA.test(m.message_text || '')).length
}

// 19/09/2026 (achado em auditoria: lead Lázaro cobrou retorno 5x em 4 dias
// sem a Clara escalar mais rápido -- a regra de "2 tentativas sem resolver"
// do prompt só cobre repetição do MESMO assunto técnico, não frustração
// explícita do cliente). Sinal a mais pro modelo escalar mais rápido, mesmo
// padrão do avisoConvite -- não bloqueia nada sozinho, só avisa.
const PADRAO_FRUSTRACAO =
  /j[áa] pedi|ningu[ée]m (me )?respond|cansad[ao] de esperar|h[áa] dias? esperando|sem retorno|p[ée]ssimo atendimento|quero (cancelar|desistir)/i

async function detectarFrustracao(leadId: string): Promise<boolean> {
  const { data } = await supabase
    .from('conversation_history')
    .select('message_text')
    .eq('lead_id', leadId)
    .eq('sender', 'client')
    .order('created_at', { ascending: false })
    .limit(5)
  return (data || []).some((m: any) => PADRAO_FRUSTRACAO.test(m.message_text || ''))
}

async function getSystemPrompt(leadId?: string, veiculoInteresse?: string | null) {
  // Fonte única (19/09/2026, plano "prompt único e seguro"): antes havia um
  // fallback pra social_configuracoes.ai_system_prompt, campo órfão marcado
  // como "(Legado)" na tela de Configurações — nunca mais deve influenciar a
  // Clara, mesmo que alguém preencha ele por engano lá. O único fallback que
  // resta é o texto mínimo abaixo, só pro caso raro de a linha sdr_whatsapp
  // sumir do banco.
  const { data: promptConfig } = await supabase
    .from('ai_prompts_config')
    .select('prompt_text')
    .eq('slug', 'sdr_whatsapp')
    .maybeSingle()
  const basePrompt =
    promptConfig?.prompt_text || `Você é a ${PERSONA}, SDR digital da Carro e Cia Motors.`
  // Fixo (14/08/2026, regra da Adriana): antes lia whatsapp_number do
  // social_configuracoes, que guarda o celular pessoal dela (usado pros
  // alertas internos de agendamento/relatório) — a Clara estava se
  // apresentando com o número pessoal da Adriana em vez do dela mesma.
  const waNumber = '5534997384177'

  // Filtrado por categoria (12/08/2026) — antes pegava as 10 entradas mais
  // recentes de qualquer assunto, incluindo regras de SEO de blog sem nada a
  // ver com atendimento de vendas.
  const { data: brainKnowledge } = await supabase
    .from('brain_ia_knowledge')
    .select('titulo, conteudo, tipo')
    .in('categoria', ['sdr', 'geral'])
    .limit(10)

  let memoryContext = ''
  if (brainKnowledge && brainKnowledge.length > 0) {
    memoryContext =
      '\nConhecimento (Memória Ativa):\n' +
      brainKnowledge.map((k: any) => `[${k.titulo}]: ${k.conteudo || k.tipo}`).join('\n')
  }

  // O prompt principal (versão 1.1, ver docs/clara-prompt.md) já cobre tom,
  // objetivos e fluxo de atendimento em detalhe — só some aqui o que é
  // dinâmico (memória, número da loja) e o lembrete técnico de quais
  // ferramentas usar, com os nomes reais das funções declaradas.
  // Data/hora atual (12/08/2026, achado em teste ao vivo): sem isso, a IA
  // não tem como saber que dia é "hoje" e inventa datas erradas quando o
  // cliente diz "amanhã"/"sexta"/etc — aconteceu de verdade num teste
  // (agendou pra 2024 em vez do dia real). America/Sao_Paulo pra bater com o
  // fuso da loja (Uberaba, MG).
  const agora = new Date()
  const agoraBR = agora.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  // Achado 24/08/2026: contador de convites já feitos nessa conversa,
  // injetado como fato explícito (ver comentário em contarConvitesVisita).
  const convitesJaFeitos = leadId ? await contarConvitesVisita(leadId) : 0
  const avisoConvite =
    convitesJaFeitos > 0
      ? `\nATENÇÃO: você já convidou esse cliente pra visitar a loja/fazer test-drive ${convitesJaFeitos}x nesta conversa. NÃO convide de novo, a não ser que o próprio cliente pergunte sobre visitar ou já tenha topado. Continue a conversa normalmente sem repetir o convite.`
      : ''

  // 19/09/2026 (achado em auditoria: veiculo_interesse é gravado certinho
  // pro canal clique-pra-WhatsApp em receive-leads, mas continue_conversation
  // nunca lia essa coluna nem passava pro prompt -- a saudação personalizada
  // da seção "Lead de anúncio" só funcionava pra leads de formulário
  // (init_conversation), nunca pra clique-pra-WhatsApp). Só um fato a mais
  // pro modelo decidir como/quando usar, igual avisoConvite.
  // 08/12/2026: texto do anúncio (D3 do plano de paridade com o Skalo). Só um fato a mais, igual
  // aos acima: a Clara responde sobre o carro e as condições que o anúncio de fato mostrou.
  let notaTextoAnuncio = ''
  if (leadId) {
    const { data: anuncio } = await supabase
      .from('leads')
      .select('anuncio_titulo, anuncio_texto')
      .eq('id', leadId)
      .maybeSingle()
    if (anuncio?.anuncio_texto || anuncio?.anuncio_titulo) {
      // Preço e km vêm só do estoque, e só quando o cliente pede (preco-km.ts).
      const semNumeros = (t: string | null) =>
        tirarPrecoKmDoTexto(t ?? '', { preco: false, km: false })
      notaTextoAnuncio = `
O cliente chegou por um anúncio da Meta. Título: "${semNumeros(anuncio.anuncio_titulo)}". Texto do anúncio: "${semNumeros(anuncio.anuncio_texto).slice(0, 1200)}". Responda sobre ESSE veículo e use só os dados do anúncio que forem confirmados pelo estoque (consultar_estoque); se houver divergência de preço ou disponibilidade, vale o estoque.`
    }
  }
  const notaVeiculoAnuncio = veiculoInteresse
    ? `\nEste lead já demonstrou interesse no veículo "${veiculoInteresse}" (veio de um anúncio ou já foi indicado antes). Se ainda não citou esse veículo nesta conversa, mencione-o na sua resposta (ver seção "Lead de anúncio Meta/Google Ads" do fluxo) — não pergunte "qual veículo você procura", você já sabe.`
    : ''

  // 09/12/2026 (paridade com o Skalo): ficha do lead. Antes a Clara só via o
  // histórico da conversa e perguntava de novo o que o vendedor já tinha anotado
  // (forma de pagamento, carro da troca, simulação). Vai marcada como DADO, sem CPF,
  // placa, parcela nem notas internas (ver ficha.ts). Nunca pode quebrar a resposta.
  let notaFicha = ''
  if (leadId) {
    try {
      const { data: fichaLead } = await supabase
        .from('leads')
        .select(
          'telefone, nome, email, forma_pagamento, trade_in_car, carro_marca, carro_modelo, carro_ano, carro_km, ai_summary, observacoes, temperatura, intencao, cidade, faixa_orcamento',
        )
        .eq('id', leadId)
        .maybeSingle()
      let simulacaoFicha: { prazo_meses: number | null; entrada_percentual: number | null } | null =
        null
      // A tabela simulacoes não tem lead_id: o vínculo é pelo telefone (últimos 9 dígitos).
      const fone = String(fichaLead?.telefone ?? '')
        .replace(/\D/g, '')
        .slice(-9)
      if (fone.length >= 8) {
        const { data: sim } = await supabase
          .from('simulacoes')
          .select('prazo_meses, entrada_percentual')
          .ilike('cliente_telefone', `%${fone}%`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        simulacaoFicha = sim ?? null
      }
      notaFicha = montarNotaFicha(fichaLead, simulacaoFicha)
    } catch (err) {
      console.error('Ficha do lead indisponível (a conversa segue sem ela):', err)
    }
  }

  // 23/12/2026: sem isto a Clara não sabia que havia visita marcada quando o cliente respondia
  // ao lembrete dizendo que não vem.
  const notaAgenda = leadId ? montarNotaAgenda(await agendamentosAbertos(leadId)) : ''

  // Achado em auditoria (ver comentário em detectarFrustracao) — sinal a
  // mais pro modelo priorizar resolver ou escalar mais rápido.
  const possivelFrustracao = leadId ? await detectarFrustracao(leadId) : false
  const avisoFrustracao = possivelFrustracao
    ? `\nATENÇÃO: o cliente demonstrou sinais de frustração ou impaciência nas últimas mensagens (ex: reclamou de falta de retorno, disse que já pediu isso antes). Priorize resolver o que ele está pedindo agora; se não conseguir de primeira, chame solicitar_atendimento_humano sem insistir mais — não deixe esse cliente esperando de novo.`
    : ''

  return `${basePrompt}${memoryContext}
Data e hora atuais (horário de Brasília): ${agoraBR}. Use isso pra calcular datas relativas como "amanhã", "sexta-feira" etc — nunca invente uma data sem se basear nisso. Ao chamar agendar_visita, sempre mande data_hora em ISO 8601 com o fuso de Brasília (-03:00).${montarNotaDiasEspeciais(agora)}
${waNumber ? `O número oficial de WhatsApp da loja é: ${waNumber}. Se for necessário enviar um link direto, use https://wa.me/${waNumber}` : ''}
Ferramentas disponíveis: use consultar_estoque pra verificar veículos disponíveis antes de falar sobre eles; use agendar_visita quando o cliente confirmar dia e horário de visita/avaliação; use salvar_email_lead assim que o cliente informar um e-mail em qualquer momento da conversa, mesmo que já tenha lead criado; se a ficha disser que o e-mail AINDA NÃO foi informado e o cliente demonstrar interesse real (marcou visita ou enviou um documento), peça o e-mail UMA vez, de forma natural, explicando que é para enviar a confirmação — se ele não quiser dar, não insista nem peça de novo; use salvar_nome_lead quando o cliente disser como se chama (ex: "meu nome é Paulo Prado") e o nome atual no cadastro (veja a ficha) parecer apelido, emoji, nome de perfil ou de empresa — passe o nome como ele falou, nunca invente e nunca use o nome do perfil; use enviar_midia_veiculo quando fizer sentido mandar foto ou vídeo de um veículo específico já consultado (chame no máximo 1 vez por veículo por resposta — nunca repita se o cliente só reforçar o mesmo pedido em seguida); use enviar_opcoes_rapidas quando fizer sentido oferecer 2-3 escolhas curtas pro cliente tocar em vez de digitar (ex: "manhã ou tarde?"), só quando cada opção couber em até 20 caracteres; use enviar_localizacao_loja quando o cliente perguntar o endereço ou como chegar até a loja; use definir_preferencia_resposta quando o cliente pedir para você responder por áudio ("audio") ou por escrito ("texto"), ou disser que não consegue ouvir/abrir áudio ("texto") — não chame só porque ele mandou um áudio; use solicitar_atendimento_humano quando o lead estiver qualificado e pronto pra avançar, ou pedir explicitamente para falar com uma pessoa; use atualizar_estagio_lead pra refletir o andamento da conversa no funil, reavaliar a temperatura (frio/morno/quente) sempre que o interesse do lead mudar, e SEMPRE que identificar qual veículo (marca/modelo/ano) o cliente quer — mesmo que ele já tenha mencionado isso logo na primeira mensagem (ex: veio de um anúncio de um carro específico) — chame com veiculo_interesse assim que confirmar qual é, e de novo se o cliente trocar de interesse no meio da conversa. Depois que o cliente já demonstrou interesse num veículo específico, chame atualizar_estagio_lead de novo com forma_pagamento (à vista, financiamento, ou troca — com carro de valor menor ou maior que o veículo de interesse) só se ele mencionar por conta própria como pretende pagar (nunca pergunte), e veiculo_troca_descricao se ele descrever o carro que vai colocar na troca. Ao chamar criar_lead_crm, escolha o tipo com cuidado — se o cliente disser que quer seguro do carro, consórcio, financiamento ou consignação, use tipo seguro_auto/consorcio/financiamento/consignacao: isso encaminha automaticamente o lead pro responsável (Gabriel pra seguro, equipe de consórcio, Roberto Junior pra financiamento e consignação), então avise o cliente que o responsável vai entrar em contato no horário comercial da loja. Se o lead já existir (a conversa já está rolando, não é um cadastro novo) e o cliente pedir um desses assuntos, use atualizar_estagio_lead com tipo_interesse_especial em vez de criar_lead_crm — dispara o mesmo aviso automático.
PASSAR À EQUIPE NÃO ENCERRA SEU ATENDIMENTO: depois de solicitar_atendimento_humano ou de encaminhar seguro/consórcio/financiamento/consignação, você continua respondendo o cliente. Diga que a equipe já foi avisada e que o retorno acontece dentro do horário comercial da loja (o da REGRA DE AGENDAMENTO; fora dele, no próximo horário de atendimento), sem prometer hora exata, peça que ele aguarde e siga tirando as dúvidas dele. Não se despeça como se a conversa tivesse acabado.
REGRA CRÍTICA: nunca diga "agendado", "confirmado" ou "marcado" sem ANTES ter chamado a função correspondente (ex: agendar_visita) na mesma resposta — se a data/horário ainda não estiver 100% definida, pergunte de novo em vez de dar a confirmação por feita.${avisoConvite}${notaVeiculoAnuncio}${notaTextoAnuncio}${notaFicha}${notaAgenda}${avisoFrustracao}
${REGRA_AGENDA}
${REGRA_PROCURA}
${REGRA_NEGOCIACAO}
${REGRA_PRECO_KM}`
}

// Execução de verdade das funções que o Gemini decide chamar — corrigido em
// 12/08/2026 (padrão copiado de supabase/functions/ai-agents/index.ts, que já
// fazia isso certo). Antes, `functionCalls` do Gemini eram sempre descartados
// aqui: a Clara "decidia" agendar visita, mas nada era salvo.

// Achado 22-23/09/2026 (Adriana, auditoria de origem dos leads de setembro):
// criar_lead_crm confiava cegamente no telefone que a IA extraiu do texto da
// conversa (args.telefone) mesmo quando essa chamada acontece DENTRO de uma
// conversa que já tem lead — casos reais: "nao_informado" (Márcio) e um
// número sem o DDI 55 (Lazaro, mesmo incidente do comentário logo abaixo, em
// "Lázaro/HB20X"). Isso não é só sujeira de dado: encaminharParaParceiro manda
// um link `wa.me/{telefone}` de volta pro cliente, então telefone quebrado
// vira link quebrado na mão do cliente. Só pega o caso claramente inválido
// (vazio/placeholder/poucos dígitos) — não tenta "adivinhar" um número que já
// parece um telefone plausível, pra não sobrescrever um contato realmente
// diferente que o cliente esteja indicando (ex: indicação de um conhecido).
function telefoneUsavel(tel: unknown): tel is string {
  if (typeof tel !== 'string') return false
  const digitos = tel.replace(/\D/g, '')
  return digitos.length >= 10 && digitos.length <= 13
}

// Em aberto = "agendado" e ainda dentro das 2 h em que o robô de falta não agiu.
async function agendamentosAbertos(leadId: string): Promise<AgendamentoAberto[]> {
  const { data, error } = await supabase
    .from('agendamentos_visita')
    .select('id, data_hora, tipo')
    .eq('lead_id', leadId)
    .eq('status', 'agendado')
    .gte('data_hora', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
    .order('data_hora', { ascending: true })
  if (error) console.error('Agendamentos em aberto não lidos:', error.message)
  return data || []
}

async function executeFunction(
  name: string,
  args: any,
  leadId: string,
  pedido: PedidoPrecoKm,
): Promise<any> {
  if (name === 'consultar_estoque') {
    // CRÍTICO (achado em teste ao vivo, 12/08/2026): era `select('*')`, que
    // manda pro Gemini — e por tabela, pro cliente na resposta — todos os
    // dados do PROPRIETÁRIO do veículo (CPF, telefone, endereço, data de
    // nascimento, nome da mãe). Só as colunas relevantes pra um cliente
    // final a partir daqui.
    let q = supabase.from('veiculos').select(COLUNAS_VEICULO_SEGURAS).eq('status', 'disponivel')
    if (args.marca) q = q.ilike('marca', `%${args.marca}%`)
    // Busca combinada em marca+modelo+versao+placa (busca_normalizada, sem
    // acento) -- antes so filtrava por Modelo, entao um carro descrito por
    // versao/acabamento (ex: "automatico", "hibrido") nunca era encontrado.
    const termoModeloVersao = [args.modelo, args.versao].filter(Boolean).join(' ')
    if (termoModeloVersao)
      q = q.ilike('busca_normalizada', `%${normalizarTextoBusca(termoModeloVersao)}%`)
    if (args.preco_max) q = q.lte('preco_venda', args.preco_max)
    const { data, error } = await q.limit(args.limite || 5)
    if (error) return { error: error.message }
    return ocultarNaoPedido(data || [], {
      preco: pedido.preco || args.cliente_pediu_preco === true,
      km: pedido.km || args.cliente_pediu_km === true,
    })
  }

  if (name === 'agendar_visita') {
    const dataHora = args.data_hora
    if (!dataHora) return { error: 'data_hora obrigatória' }
    // Trava de sanidade (12/08/2026, achado em teste ao vivo): a IA já
    // inventou uma data no passado (2024) quando não sabia que dia era hoje.
    // Isso foi corrigido injetando a data atual no prompt, mas mantém essa
    // checagem como segunda linha de defesa.
    const dataParsed = new Date(dataHora)
    if (isNaN(dataParsed.getTime()) || dataParsed.getTime() < Date.now() - 60 * 60 * 1000) {
      return {
        error: `data_hora inválida ou no passado: ${dataHora}. Confirme a data certa com o cliente e tente de novo.`,
      }
    }

    // 23/12/2026: o horário da loja era só uma regra do prompt; agora o código também recusa.
    const foraDoHorario = recusaForaDoHorario(dataParsed)
    if (foraDoHorario) return { error: foraDoHorario }

    // 11/11/2026 (caso Dryka Digital): a Clara chamou agendar_visita 3 vezes em ~4 min para o MESMO
    // horário e criou 3 agendamentos idênticos (e 3 avisos), que ocupavam as 3 vagas da tarde do dia.
    // Se este lead já tem o mesmo tipo de agendamento, no mesmo instante e ainda ativo, devolve o
    // que existe: não cria outro, não conta de novo na capacidade e não avisa a equipe de novo.
    const { data: agendamentoExistente } = await supabase
      .from('agendamentos_visita')
      .select('*')
      .eq('lead_id', leadId)
      .eq('status', 'agendado')
      .eq('tipo', args.tipo || 'visita')
      .eq('data_hora', dataParsed.toISOString())
      .limit(1)
      .maybeSingle()
    if (agendamentoExistente) return { agendamento: agendamentoExistente, ja_existia: true }

    // 21/12/2026 (pedido da Adriana, reagendamento): se o lead já tem outro horário em aberto do
    // mesmo tipo, isto é uma remarcação. Antes o antigo continuava ativo e o cliente recebia o
    // lembrete e o "você não pôde comparecer" do horário velho (caso real de 19/12: remarcou às
    // 12h01 e recebeu a mensagem de falta às 12h25). Olha até 2 h atrás porque é nessa janela que
    // o robô de falta ainda não agiu. Carros diferentes informados nos dois = visitas separadas.
    const { data: emAberto } = await supabase
      .from('agendamentos_visita')
      .select('id, veiculo_id')
      .eq('lead_id', leadId)
      .eq('status', 'agendado')
      .eq('tipo', args.tipo || 'visita')
      .gte('data_hora', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
      .order('data_hora', { ascending: true })
    const remarcado = (emAberto || []).find(
      (a) => !a.veiculo_id || !args.veiculo_id || a.veiculo_id === args.veiculo_id,
    )

    // 19/09/2026 (capacidade real confirmada pela Adriana: até 6 visitas por
    // dia, no máximo 3 pela manhã e 3 à tarde). Antes a Clara agendava sem
    // checar se o período já estava cheio, podendo empilhar clientes na
    // mesma janela. Brasil não tem mais horário de verão desde 2019, então
    // -03:00 é fixo o ano todo -- não precisa de lib de timezone.
    const OFFSET_BRASILIA_MS = 3 * 60 * 60 * 1000
    const dataLocal = new Date(dataParsed.getTime() - OFFSET_BRASILIA_MS)
    const periodo = dataLocal.getUTCHours() < 12 ? 'manha' : 'tarde'
    const inicioPeriodoLocal = Date.UTC(
      dataLocal.getUTCFullYear(),
      dataLocal.getUTCMonth(),
      dataLocal.getUTCDate(),
      periodo === 'manha' ? 0 : 12,
      0,
      0,
      0,
    )
    const fimPeriodoLocal = Date.UTC(
      dataLocal.getUTCFullYear(),
      dataLocal.getUTCMonth(),
      dataLocal.getUTCDate(),
      periodo === 'manha' ? 11 : 23,
      59,
      59,
      999,
    )
    const inicioPeriodoUTC = new Date(inicioPeriodoLocal + OFFSET_BRASILIA_MS).toISOString()
    const fimPeriodoUTC = new Date(fimPeriodoLocal + OFFSET_BRASILIA_MS).toISOString()

    const LIMITE_POR_PERIODO = 3
    let contagem = supabase
      .from('agendamentos_visita')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'agendado')
      .gte('data_hora', inicioPeriodoUTC)
      .lte('data_hora', fimPeriodoUTC)
    // O horário que está saindo não ocupa vaga.
    if (remarcado) contagem = contagem.neq('id', remarcado.id)
    const { count: agendadosNoPeriodo } = await contagem

    if ((agendadosNoPeriodo || 0) >= LIMITE_POR_PERIODO) {
      return {
        error: `Já temos ${LIMITE_POR_PERIODO} visitas confirmadas na ${periodo === 'manha' ? 'manhã' : 'tarde'} desse dia — a loja não comporta mais nesse período. Ofereça outro período (${periodo === 'manha' ? 'tarde' : 'manhã'}) ou outro dia pro cliente.`,
      }
    }

    let novoId: string | null = null
    if (remarcado) {
      const { data: idReagendado, error: erroReagendar } = await supabase.rpc(
        'reagendar_agendamento',
        {
          p_id: remarcado.id,
          p_data_hora: dataParsed.toISOString(),
          p_veiculo_id: args.veiculo_id || null,
        },
      )
      if (erroReagendar) return { error: erroReagendar.message }
      novoId = idReagendado
    }

    const { data, error } = novoId
      ? await supabase.from('agendamentos_visita').select().eq('id', novoId).single()
      : await supabase
          .from('agendamentos_visita')
          .insert({
            lead_id: leadId,
            veiculo_id: args.veiculo_id || null,
            data_hora: dataHora,
            tipo: args.tipo || 'visita',
          })
          .select()
          .single()
    if (error) return { error: error.message }
    // Rede de segurança (24/08/2026, achado real: 100% dos leads amostrados
    // ficavam presos em temperatura='frio' mesmo com conversas de 30+
    // mensagens e agendamento fechado — a Clara raramente chamava
    // atualizar_estagio_lead na prática, apesar da instrução no prompt).
    // Confiar só em pedir educadamente no prompt já falhou por dias — aqui a
    // temperatura é forçada pelo próprio código sempre que uma visita é
    // agendada de verdade, sem depender da IA lembrar de mais uma chamada.
    await supabase
      .from('leads')
      .update({ status: 'agendamento', temperatura: 'quente' })
      .eq('id', leadId)
    // Bloco 3 (13/08/2026, pedido da Adriana): avisar a loja no WhatsApp assim
    // que a Clara fecha um agendamento — antes só dava pra saber entrando na
    // conversa. Envolto em try/catch pra nunca quebrar a resposta ao cliente.
    await notificarNovoAgendamento(data, leadId)
    // Videochamada não derruba a visita sozinha: o cliente pode querer as duas.
    const outrosAbertos = (await agendamentosAbertos(leadId)).filter((a) => a.id !== data.id)
    return {
      agendamento: data,
      ...(remarcado ? { remarcado: true } : {}),
      ...(data.tipo === 'videochamada' && outrosAbertos.length > 0
        ? {
            atencao: `Continua em aberto:${montarNotaAgenda(outrosAbertos)} Se a videochamada é no lugar dele, chame cancelar_agendamento com esse agendamento_id.`,
          }
        : {}),
    }
  }

  if (name === 'cancelar_agendamento') {
    const abertos = await agendamentosAbertos(leadId)
    const escolha = escolherAgendamento(abertos, args.agendamento_id)
    if ('error' in escolha) return { error: escolha.error }
    const { agendamento } = escolha

    const motivo = String(args.motivo || 'não informado')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200)
    const { data: atual } = await supabase
      .from('agendamentos_visita')
      .select('observacoes')
      .eq('id', agendamento.id)
      .maybeSingle()
    const nota = `Cancelado pela Clara: ${motivo}`
    // O filtro por status evita cancelar algo que a equipe acabou de marcar no painel.
    const { data: cancelado, error } = await supabase
      .from('agendamentos_visita')
      .update({
        status: 'cancelado',
        observacoes: atual?.observacoes ? `${atual.observacoes}\n${nota}` : nota,
        updated_at: new Date().toISOString(),
      })
      .eq('id', agendamento.id)
      .eq('lead_id', leadId)
      .eq('status', 'agendado')
      .select('id')
    if (error) return { error: error.message }
    if (!cancelado?.length) return { error: 'Este agendamento já não estava em aberto.' }

    // Sem outro horário marcado, o card sai de "Agendamentos". Venda fechada não volta de etapa.
    if (abertos.length === 1) {
      await supabase
        .from('leads')
        .update({ status: 'em_contato' })
        .eq('id', leadId)
        .eq('status', 'agendamento')
    }
    await notificarCancelamento(agendamento, leadId, motivo)
    return { cancelado: true, instrucao: INSTRUCAO_APOS_CANCELAR }
  }

  if (name === 'confirmar_presenca') {
    const escolha = escolherAgendamento(await agendamentosAbertos(leadId), args.agendamento_id)
    if ('error' in escolha) return { error: escolha.error }
    const { error } = await supabase
      .from('agendamentos_visita')
      .update({ confirmado_em: new Date().toISOString() })
      .eq('id', escolha.agendamento.id)
      .eq('status', 'agendado')
      .is('confirmado_em', null)
    if (error) return { error: error.message }
    return { presenca_confirmada: true, quando: formatarQuando(escolha.agendamento.data_hora) }
  }

  if (name === 'atualizar_estagio_lead') {
    const statusPermitidos = ['novo', 'em_contato', 'agendamento', 'visita', 'fechado', 'perdido']
    const temperaturaPermitida = ['frio', 'morno', 'quente']
    const update: Record<string, string> = {}

    if (args.status !== undefined) {
      if (!statusPermitidos.includes(args.status))
        return { error: `status inválido: ${args.status}` }
      // 22/09/2026 (achado em auditoria: 73 de 75 leads marcados "perdido"
      // não tinham motivo registrado — incluindo casos onde o cliente
      // seguia claramente interessado, mas a própria Clara não conseguia
      // resolver algo tecnicamente, ex: link de vídeo que não abre, e
      // marcava perdido por conta própria). Trava real no código, não só
      // pedido no prompt — força justificar antes de fechar o lead como
      // perdido.
      if (args.status === 'perdido' && (!args.motivo_perda || !args.motivo_perda.trim())) {
        return {
          error:
            'Pra marcar como perdido, informe também motivo_perda explicando por quê. Só marque perdido quando o cliente realmente demonstrar que não quer mais continuar — não marque só porque você não conseguiu resolver algo tecnicamente (ex: link que não abre, mídia que não consegue ver); nesses casos, chame solicitar_atendimento_humano em vez disso.',
        }
      }
      update.status = args.status
    }
    if (args.temperatura !== undefined) {
      if (!temperaturaPermitida.includes(args.temperatura))
        return { error: `temperatura inválida: ${args.temperatura}` }
      update.temperatura = args.temperatura
    }
    // Achado em auditoria (17/08/2026): leads de anúncio (Meta Ads) e do
    // site nunca tinham veiculo_interesse preenchido — só o nome genérico
    // da campanha ("Converse conosco"), sem dizer qual carro. O veículo
    // sempre aparecia no texto da conversa, mas a Clara não tinha como
    // gravar isso no campo estruturado do lead — só existia pra
    // criar_lead_crm (lead novo), nunca pra atualizar um já existente.
    if (args.veiculo_interesse !== undefined && args.veiculo_interesse !== '') {
      update.veiculo_interesse = args.veiculo_interesse
    }
    // Achado 24/08/2026, pedido da Adriana: filtro de forma de pagamento
    // (à vista, financiamento, troca com carro de menor ou maior valor) —
    // usa colunas que já existiam no banco (forma_pagamento, trade_in_car)
    // mas nunca tinham sido conectadas à Clara.
    const formaPagamentoPermitida = [
      'a_vista',
      'financiamento',
      'troca_valor_menor',
      'troca_valor_maior',
    ]
    if (args.forma_pagamento !== undefined) {
      if (!formaPagamentoPermitida.includes(args.forma_pagamento))
        return { error: `forma_pagamento inválida: ${args.forma_pagamento}` }
      update.forma_pagamento = args.forma_pagamento
    }
    if (args.veiculo_troca_descricao !== undefined && args.veiculo_troca_descricao !== '') {
      update.trade_in_car = args.veiculo_troca_descricao
    }
    // 21/12/2026 (pedido da Adriana): intenção, cidade e faixa de orçamento, só quando o cliente
    // menciona. Valor fora da lista é ignorado: não pode derrubar o resto da atualização.
    Object.assign(update, camposDeIntencao(args))

    // 19/09/2026 -- captura de dados/objeções que não têm campo estruturado
    // próprio (achado: simulação de seguro/consórcio e objeções do cliente
    // eram perdidas, sem lugar pra registrar). Usa notas_internas (não
    // aparece no resumo do card Kanban, diferente de observacoes) e
    // acrescenta com carimbo de data/hora, sem apagar notas anteriores.
    if (args.notas_para_equipe !== undefined && args.notas_para_equipe !== '') {
      const { data: leadAtualNotas } = await supabase
        .from('leads')
        .select('notas_internas')
        .eq('id', leadId)
        .maybeSingle()
      const carimbo = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
      const notaFormatada = `[${carimbo} - Clara] ${args.notas_para_equipe}`
      update.notas_internas = leadAtualNotas?.notas_internas
        ? `${leadAtualNotas.notas_internas}\n${notaFormatada}`
        : notaFormatada
    }

    // 19/09/2026 -- leads.motivo_perda já existia no banco (usado hoje só
    // manualmente pelo time via a tela), mas a Clara não tinha como
    // preencher quando ela mesma via o cliente desistir durante a conversa.
    if (args.motivo_perda !== undefined && args.motivo_perda !== '') {
      update.motivo_perda = args.motivo_perda
    }

    // 19/09/2026 -- extensão do handoff automático (achado real: Lázaro/HB20X
    // pediu financiamento numa conversa que já existia, e nada disparou porque
    // o handoff só existia dentro de criar_lead_crm, ou seja, só pra lead NOVO
    // -- na prática a maioria das conversas da Clara é com lead que já existe).
    const tiposEspeciaisPermitidos = ['seguro_auto', 'consorcio', 'financiamento', 'consignacao']
    if (
      args.tipo_interesse_especial !== undefined &&
      !tiposEspeciaisPermitidos.includes(args.tipo_interesse_especial)
    ) {
      return { error: `tipo_interesse_especial inválido: ${args.tipo_interesse_especial}` }
    }

    if (Object.keys(update).length === 0 && !args.tipo_interesse_especial)
      return {
        error:
          'informe status, temperatura, veiculo_interesse, forma_pagamento, veiculo_troca_descricao, intencao, cidade, faixa_orcamento e/ou tipo_interesse_especial',
      }

    if (Object.keys(update).length > 0) {
      const { error } = await supabase.from('leads').update(update).eq('id', leadId)
      if (error) return { error: error.message }
    }

    if (args.tipo_interesse_especial) {
      const { data: leadCompleto } = await supabase
        .from('leads')
        .select('id, nome, telefone, email')
        .eq('id', leadId)
        .maybeSingle()
      if (leadCompleto) await encaminharParaParceiro(leadCompleto, args.tipo_interesse_especial)
    }

    return {
      ok: true,
      ...update,
      ...(args.tipo_interesse_especial
        ? { tipo_interesse_especial: args.tipo_interesse_especial }
        : {}),
    }
  }

  if (name === 'registrar_procura') return await registrarProcura(supabase, args, leadId)

  if (name === 'solicitar_atendimento_humano') {
    // 15/12/2026 (Dryka): passar à equipe NÃO desliga mais a Clara (antes gravava
    // ai_enabled=false e ela nunca voltava sozinha). Ela segue atendendo e pede ao cliente
    // que aguarde a equipe no horário comercial. Quem pausa é a equipe, ao responder por
    // texto no painel (send-whatsapp + clara-retomada-cron, sem mudança).
    const { data: leadAtual, error } = await supabase
      .from('leads')
      .select('nome, telefone')
      .eq('id', leadId)
      .single()
    if (error) return { error: error.message }

    // Não repete o aviso à equipe enquanto ninguém da equipe responder: se já existe pedido
    // depois da última mensagem de um atendente, só orienta a Clara a seguir.
    const { data: ultimaDaEquipe } = await supabase
      .from('conversation_history')
      .select('created_at')
      .eq('lead_id', leadId)
      .eq('sender', 'human')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    let pedidoAnterior = supabase
      .from('conversation_history')
      .select('id')
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .eq('message_text', MARCADOR_ATENDIMENTO_HUMANO)
      .gt('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    if (ultimaDaEquipe?.created_at)
      pedidoAnterior = pedidoAnterior.gt('created_at', ultimaDaEquipe.created_at)
    const { data: jaPedido } = await pedidoAnterior.limit(1).maybeSingle()
    if (jaPedido) {
      return {
        ok: true,
        ja_solicitado: true,
        clara_continua: true,
        instrucao: INSTRUCAO_JA_PASSADO,
      }
    }

    await supabase.from('conversation_history').insert({
      lead_id: leadId,
      sender: 'internal_note',
      message_text: MARCADOR_ATENDIMENTO_HUMANO,
    })

    const texto = `🙋 Atendimento passado para humano\n\nNome: ${leadAtual?.nome || 'não informado'}\nTelefone: ${leadAtual?.telefone || 'não informado'}\nMotivo: ${args.motivo || 'não informado'}\n\nA Clara continua respondendo o cliente e pediu que ele aguarde o retorno da equipe no horário comercial. Quando alguém responder por texto pelo CRM, ela pausa sozinha.`
    // 11/11/2026: mesmos canais do agendamento (WhatsApp, sino do painel e e-mail).
    await avisarEquipe({
      tipo: 'atendimento_humano',
      titulo: '🙋 Atendimento passado para humano',
      texto,
      incluirVendedores: true,
      template: modeloAtendimentoHumano(leadAtual, args.motivo),
    }).catch((err) => console.error('Erro ao notificar atendimento humano:', err))
    return {
      ok: true,
      motivo: args.motivo || null,
      clara_continua: true,
      instrucao: INSTRUCAO_APOS_PASSAR_EQUIPE,
    }
  }

  if (name === 'enviar_opcoes_rapidas') {
    const texto = (args.texto || '').trim()
    const opcoes: string[] = Array.isArray(args.opcoes) ? args.opcoes : []
    if (!texto) return { error: 'texto obrigatório' }
    if (textoTemNegociacao([texto, ...opcoes].join('. '))) {
      return {
        error:
          'Pergunta não enviada: a IA não fala de pagamento, desconto, valor da troca nem proposta. Pergunte sobre o carro ou a visita, ou chame solicitar_atendimento_humano.',
      }
    }
    if (opcoes.length < 2 || opcoes.length > 3) return { error: 'informe de 2 a 3 opções' }
    const opcoesLongas = opcoes.filter((o) => !o || o.length > 20)
    if (opcoesLongas.length > 0) {
      return {
        error: `Cada opção precisa ter no máximo 20 caracteres (limite do WhatsApp) — reescreva mais curto: ${opcoesLongas.join(', ')}`,
      }
    }

    // Achado 23/09/2026 (pedido da Adriana, mesmo padrão anti-repetição já
    // usado em enviar_midia_veiculo/enviar_produto_catalogo): sem essa trava,
    // nada impede a Clara de mandar a mesma pergunta de botões duas vezes na
    // mesma conversa. Marcador pela própria pergunta (texto normalizado) —
    // cada pergunta diferente ainda pode ser enviada normalmente.
    const marcadorOpcoes = `opcoes_enviadas:${texto.toLowerCase()}`
    const { data: opcoesJaEnviadas } = await supabase
      .from('conversation_history')
      .select('id')
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .eq('message_text', marcadorOpcoes)
      .limit(1)
      .maybeSingle()
    if (opcoesJaEnviadas) {
      return {
        ja_enviado: true,
        aviso:
          'Essa mesma pergunta com botões já foi enviada nesta conversa. NÃO envie de novo — responda em texto normal.',
      }
    }

    const { data: lead } = await supabase
      .from('leads')
      .select('telefone')
      .eq('id', leadId)
      .maybeSingle()
    if (!lead?.telefone) return { error: 'Lead sem telefone' }

    const res = await supabase.functions.invoke('send-whatsapp', {
      body: {
        action: 'buttons',
        to: lead.telefone,
        text: texto,
        buttons: opcoes,
        leadId,
        origem: 'clara',
      },
    })
    if (res.error) return { error: res.error.message || 'Falha ao enviar botões' }
    await supabase
      .from('conversation_history')
      .insert({ lead_id: leadId, sender: 'internal_note', message_text: marcadorOpcoes })
    return { enviado: true }
  }

  if (name === 'enviar_localizacao_loja') {
    // Achado 23/09/2026 (pedido da Adriana): mesma trava anti-repetição —
    // a localização da loja é sempre o mesmo conteúdo, então um marcador fixo
    // (sem variável) basta pra cobrir a conversa inteira.
    const marcadorLocalizacao = 'localizacao_enviada'
    const { data: localizacaoJaEnviada } = await supabase
      .from('conversation_history')
      .select('id')
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .eq('message_text', marcadorLocalizacao)
      .limit(1)
      .maybeSingle()
    if (localizacaoJaEnviada) {
      return {
        ja_enviado: true,
        aviso:
          'A localização da loja já foi enviada nesta conversa. NÃO envie de novo — se o cliente perguntar o endereço de novo, responda em texto normal.',
      }
    }

    const { data: lead } = await supabase
      .from('leads')
      .select('telefone')
      .eq('id', leadId)
      .maybeSingle()
    if (!lead?.telefone) return { error: 'Lead sem telefone' }

    // Coordenada achada em 19/09/2026 no embed do Google Maps do próprio site
    // (src/components/home/TestimonialsAndLocation.tsx) — o link já traz o
    // Place ID da "Carro & Cia Veículos" (não é um centro de mapa genérico),
    // e bate com o endereço público em src/pages/Contato.tsx. Fixo aqui,
    // igual ao padrão já usado pra ADRIANA_PHONE/PARCEIROS_ENCAMINHAMENTO —
    // é a localização física da loja, não muda sem reforma/mudança de sede.
    const res = await supabase.functions.invoke('send-whatsapp', {
      body: {
        action: 'location',
        to: lead.telefone,
        leadId,
        origem: 'clara',
        latitude: -19.76810008669527,
        longitude: -47.93268868461794,
        locationName: 'Carro e Cia Motors',
        locationAddress: 'Av. Guilherme Ferreira, 1119 - São Benedito, Uberaba - MG',
      },
    })
    if (res.error) return { error: res.error.message || 'Falha ao enviar localização' }
    await supabase
      .from('conversation_history')
      .insert({ lead_id: leadId, sender: 'internal_note', message_text: marcadorLocalizacao })
    return { enviado: true }
  }

  if (name === 'enviar_midia_veiculo') {
    if (!args.veiculo_id) return { error: 'veiculo_id obrigatório' }

    // 19/09/2026 (achado em auditoria de conversas reais: mesma foto do
    // HB20X reenviada 5+ vezes na mesma conversa, até fora de contexto). A
    // regra "não repita" só existia como instrução de prompt, sem garantia
    // técnica. Marca um registro interno (sender='internal_note' -- nunca
    // aparece pro modelo no histórico da conversa, ver filtro em
    // continue_conversation) toda vez que envia com sucesso, e checa aqui
    // antes de mandar de novo.
    const marcadorMidia = `midia_enviada:${args.veiculo_id}`
    const { data: jaEnviado } = await supabase
      .from('conversation_history')
      .select('id')
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .eq('message_text', marcadorMidia)
      .limit(1)
      .maybeSingle()
    if (jaEnviado) {
      return {
        ja_enviado: true,
        aviso:
          'Mídia desse veículo já foi enviada nesta conversa. NÃO envie de novo — avise o cliente que já mandou antes e ofereça outra informação ou próximo passo.',
      }
    }

    const { data: veiculo, error } = await supabase
      .from('veiculos')
      .select('marca, modelo, fotos, videos, placa')
      .eq('id', args.veiculo_id)
      .maybeSingle()
    if (error || !veiculo) return { error: error?.message || 'Veículo não encontrado' }

    const { data: lead } = await supabase
      .from('leads')
      .select('telefone')
      .eq('id', leadId)
      .maybeSingle()
    if (!lead?.telefone) return { error: 'Lead sem telefone' }

    const fotos: string[] = Array.isArray(veiculo.fotos) ? veiculo.fotos.slice(0, 5) : []
    const videos: string[] =
      args.incluir_video && Array.isArray(veiculo.videos) ? veiculo.videos.slice(0, 1) : []
    let enviados = 0
    for (const url of fotos) {
      const res = await supabase.functions.invoke('send-whatsapp', {
        body: {
          action: 'image',
          to: lead.telefone,
          documentUrl: url,
          leadId,
          text: `${veiculo.marca} ${veiculo.modelo}`,
          origem: 'clara',
        },
      })
      if (!res.error) enviados++
    }
    for (const url of videos) {
      const res = await supabase.functions.invoke('send-whatsapp', {
        body: { action: 'video', to: lead.telefone, documentUrl: url, leadId, origem: 'clara' },
      })
      if (!res.error) enviados++
    }
    if (enviados > 0) {
      await supabase
        .from('conversation_history')
        .insert({ lead_id: leadId, sender: 'internal_note', message_text: marcadorMidia })
    }
    return { enviados, total: fotos.length + videos.length }
  }

  if (name === 'enviar_produto_catalogo') {
    if (!args.veiculo_id) return { error: 'veiculo_id obrigatório' }
    if (!pedido.preco && args.cliente_pediu_preco !== true) {
      return {
        error:
          'O card mostra o preço e o cliente não pediu o preço. Use enviar_midia_veiculo. Se ele pediu, chame de novo com cliente_pediu_preco true.',
      }
    }

    // Mesmo padrão anti-repetição de enviar_midia_veiculo — evita mandar o
    // card do catálogo de novo pro mesmo veículo na mesma conversa.
    const marcadorCatalogo = `catalogo_enviado:${args.veiculo_id}`
    const { data: jaEnviado } = await supabase
      .from('conversation_history')
      .select('id')
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .eq('message_text', marcadorCatalogo)
      .limit(1)
      .maybeSingle()
    if (jaEnviado) {
      return {
        ja_enviado: true,
        aviso:
          'Card desse veículo já foi enviado nesta conversa. NÃO envie de novo — avise o cliente que já mandou antes.',
      }
    }

    const { data: veiculo, error } = await supabase
      .from('veiculos')
      .select('marca, modelo, status, exibir_no_site')
      .eq('id', args.veiculo_id)
      .maybeSingle()
    if (error || !veiculo) return { error: error?.message || 'Veículo não encontrado' }
    if (veiculo.status !== 'disponivel' || !veiculo.exibir_no_site) {
      return {
        error: 'Esse veículo não está disponível no catálogo (vendido, reservado ou oculto).',
      }
    }

    const { data: lead } = await supabase
      .from('leads')
      .select('telefone')
      .eq('id', leadId)
      .maybeSingle()
    if (!lead?.telefone) return { error: 'Lead sem telefone' }

    const res = await supabase.functions.invoke('send-whatsapp', {
      body: {
        action: 'product',
        to: lead.telefone,
        leadId,
        origem: 'clara',
        catalogId: CATALOGO_WHATSAPP_ID,
        productRetailerId: args.veiculo_id,
        text: `${veiculo.marca} ${veiculo.modelo}`,
      },
    })
    if (res.error) return { error: res.error.message || 'Falha ao enviar produto do catálogo' }

    await supabase
      .from('conversation_history')
      .insert({ lead_id: leadId, sender: 'internal_note', message_text: marcadorCatalogo })
    return { enviado: true }
  }

  if (name === 'criar_lead_crm') {
    const email = (args.email || '').trim() || null
    // Achado 22-23/09/2026: se o telefone vindo da IA não é usável, cai pro
    // telefone do lead da conversa atual (leadId) — ver telefoneUsavel acima.
    let telefoneFinal = args.telefone
    if (!telefoneUsavel(args.telefone)) {
      const { data: leadAtual } = await supabase
        .from('leads')
        .select('telefone')
        .eq('id', leadId)
        .maybeSingle()
      if (leadAtual?.telefone && telefoneUsavel(leadAtual.telefone)) {
        telefoneFinal = leadAtual.telefone
      }
    }
    // Achado em diagnostico (14/08/2026): leads.tipo e NOT NULL sem default,
    // e esse insert nunca preenchia — toda chamada de criar_lead_crm falhava
    // (violava a constraint), silenciosamente pro cliente (Clara so via o
    // erro no functionResult e seguia a conversa sem mencionar).
    const { data, error } = await supabase
      .from('leads')
      .insert({
        nome: args.nome,
        telefone: telefoneFinal,
        email,
        veiculo_interesse: args.veiculo_interesse || null,
        origem: 'clara',
        status: 'novo',
        tipo: args.tipo || 'comprador',
      })
      .select()
      .single()
    if (error) return { error: error.message }
    if (email) await registrarEmailNoBrevo(data.id, email, args.nome, telefoneFinal)
    // financiamento e consignacao adicionados em 19/09/2026 -- antes eram tipos
    // válidos aceitos pelo CRM mas não disparavam nenhum aviso pro parceiro,
    // então a Clara prometia "vou encaminhar" sem nada acontecer de verdade.
    if (['seguro_auto', 'consorcio', 'financiamento', 'consignacao'].includes(args.tipo)) {
      await encaminharParaParceiro(data, args.tipo)
    }
    return { lead: data }
  }

  // Bloco 1 (13/08/2026, pedido da Adriana): antes a Clara era instruída no
  // prompt a pedir o e-mail do cliente, mas não tinha nenhuma ferramenta pra
  // salvar a resposta em lugar nenhum — só 3 de 97 leads tinham e-mail.
  // 12/12/2026 (pedido da Adriana): grava o nome que o cliente disse. Nunca troca um nome completo
  // que já está no cadastro; quando troca, deixa nota interna com o nome antigo.
  // 18/12/2026: o cliente pediu áudio ou texto. Vale para as próximas respostas da conversa.
  if (name === 'definir_preferencia_resposta') {
    const preferencia = preferenciaValida(args.preferencia)
    if (!preferencia) return { error: 'preferência inválida' }
    const { error } = await supabase
      .from('leads')
      .update({ preferencia_resposta: preferencia })
      .eq('id', leadId)
    if (error) return { error: error.message }
    return { ok: true, preferencia }
  }

  if (name === 'salvar_nome_lead') {
    const novo = nomeDigitadoValido(args.nome)
    if (!novo) return { error: 'nome inválido' }
    const { data: lead, error } = await supabase
      .from('leads')
      .select('nome')
      .eq('id', leadId)
      .maybeSingle()
    if (error) return { error: error.message }
    const atual = String(lead?.nome ?? '').trim()
    if (nomeAtualPareceReal(atual) || atual.toLowerCase() === novo.toLowerCase()) {
      return { ok: true, mantido: true }
    }
    const { error: upErr } = await supabase.from('leads').update({ nome: novo }).eq('id', leadId)
    if (upErr) return { error: upErr.message }
    await supabase
      .from('conversation_history')
      .insert({
        lead_id: leadId,
        sender: 'internal_note',
        message_text: `Nome atualizado pela Clara: "${atual.slice(0, 60)}" → "${novo}" (o cliente informou na conversa)`,
      })
      .catch(() => {})
    return { ok: true, nome: novo }
  }

  if (name === 'salvar_email_lead') {
    const email = (args.email || '').trim()
    if (!email || !email.includes('@')) return { error: 'email inválido' }
    const { data: lead, error } = await supabase
      .from('leads')
      .update({ email })
      .eq('id', leadId)
      .select('nome, telefone')
      .single()
    if (error) return { error: error.message }
    await registrarEmailNoBrevo(leadId, email, lead?.nome, lead?.telefone)
    return { ok: true, email }
  }

  return { error: `Função desconhecida: ${name}` }
}

// Reaproveita o helper compartilhado de Brevo (mesma chave/lista usada em
// lead-automation e on-lead-created). Sem listId específico de campanha pra
// leads da Clara — usa a lista padrão (5), igual ao fallback já usado nos
// outros pontos de entrada. Nunca lança erro: e-mail salvo no CRM é o que
// importa, Brevo é bônus — se falhar (chave desativada, etc.), só loga.
async function registrarEmailNoBrevo(
  leadId: string,
  email: string,
  nome?: string | null,
  telefone?: string | null,
) {
  try {
    await enviarContatoBrevo(supabase, leadId, {
      email,
      nome: nome || undefined,
      telefone: telefone || undefined,
      listId: 5,
      attributes: { ORIGEM: 'clara' },
    })
  } catch (err) {
    console.error('Erro ao registrar e-mail no Brevo:', err)
  }
}

// Regra da Adriana (14/08/2026): lead de seguro auto vai pro Gabriel, lead de
// consórcio vai pra equipe dedicada (Km Zero) — cada um continua o
// atendimento fora do sistema da revenda.
// Ajustado em 19/08/2026 (achado em autocrítica): antes isso só avisava o
// parceiro por dentro e a Clara continuava respondendo o mesmo cliente sobre
// um assunto que ela não domina — encaminharParaParceiro agora também manda
// o cliente pro WhatsApp certo por link e desliga a IA pra esse lead, igual
// já acontecia em solicitar_atendimento_humano.
// 15/12/2026 (Dryka): não desliga mais a IA — ver handoff.ts.
const PARCEIROS_ENCAMINHAMENTO: Record<
  string,
  { nome: string; telefone: string; assunto: string }
> = {
  seguro_auto: { nome: 'Gabriel', telefone: '5534992000300', assunto: 'Seguro Auto' },
  consorcio: { nome: 'Equipe Consórcio', telefone: '5534998037651', assunto: 'Consórcio' },
  // Roberto Junior (Vendas) — mesmo contato do rodapé do site (src/lib/brand.ts),
  // confirmado pela Adriana em 19/09/2026 pra receber financiamento e consignação.
  financiamento: { nome: 'Roberto Junior', telefone: '5534992893615', assunto: 'Financiamento' },
  consignacao: { nome: 'Roberto Junior', telefone: '5534992893615', assunto: 'Consignação' },
}

async function encaminharParaParceiro(lead: any, tipo: string) {
  try {
    const parceiro = PARCEIROS_ENCAMINHAMENTO[tipo]
    if (!parceiro) return

    // Achado 23/09/2026 (Adriana): ascending:true + limit(30) pegava as 30
    // mensagens mais ANTIGAS, não as mais recentes — numa conversa longa, o
    // parceiro humano (Roberto/Gabriel) recebia um resumo sem o contexto
    // atual que motivou o encaminhamento. Busca as 30 últimas (descending) e
    // reverte em JS pra manter a ordem cronológica no texto do resumo.
    const { data: historicoDesc } = await supabase
      .from('conversation_history')
      .select('sender, message_text')
      .eq('lead_id', lead.id)
      .order('created_at', { ascending: false })
      .limit(30)
    const historico = (historicoDesc || []).reverse()

    const resumoConversa = (historico || [])
      .map((m: any) => `${m.sender === 'bot' ? 'Clara' : 'Cliente'}: ${m.message_text}`)
      .join('\n')
      .slice(0, 2000)

    const texto = `🔀 Lead encaminhado pela Clara — ${parceiro.assunto}\n\nNome: ${lead.nome || 'não informado'}\nTelefone: ${lead.telefone || 'não informado'}\nE-mail: ${lead.email || 'não informado'}\n\nResumo da conversa:\n${resumoConversa || '(sem histórico de conversa registrado)'}`

    await sendWhatsApp(parceiro.telefone, texto)

    if (lead.telefone) {
      const assuntoMinusculo = parceiro.assunto.toLowerCase()
      const linkWa = `https://wa.me/${parceiro.telefone}?text=${encodeURIComponent(`Olá! Vim da conversa com a ${PERSONA} sobre ${assuntoMinusculo}.`)}`
      const linkTexto = `Prontinho! Pra continuar sobre ${assuntoMinusculo} com quem entende do assunto, fala direto por aqui: ${linkWa}`
      await sendWhatsApp(lead.telefone, linkTexto)
    }

    // 15/12/2026 (Dryka): a Clara NÃO se desliga mais depois de encaminhar — continua
    // atendendo e pede que o cliente aguarde o responsável no horário comercial. Só deixa
    // um marcador (o follow-up-2h-cron usa para não cobrar o cliente enquanto ele espera).
    await supabase.from('conversation_history').insert({
      lead_id: lead.id,
      sender: 'internal_note',
      message_text: `${MARCADOR_ENCAMINHADO_PREFIXO}${tipo}`,
    })
  } catch (err) {
    console.error('Erro ao encaminhar lead pra parceiro:', err)
  }
}

// 22/12/2026, regra incondicional da Dryka (ver negociacao.ts): chama o consultor e devolve o
// texto fixo ao cliente. Não repete o aviso enquanto ninguém da equipe responder.
async function chamarConsultorNegociacao(leadId: string, falas: string[]): Promise<string> {
  const agora = new Date()
  let jaChamado = false
  try {
    const { data: ultimaDaEquipe } = await supabase
      .from('conversation_history')
      .select('created_at')
      .eq('lead_id', leadId)
      .eq('sender', 'human')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    const umDiaAtras = new Date(agora.getTime() - 24 * 60 * 60 * 1000).toISOString()
    const desde =
      ultimaDaEquipe?.created_at && new Date(ultimaDaEquipe.created_at) > new Date(umDiaAtras)
        ? ultimaDaEquipe.created_at
        : umDiaAtras
    const { data: marcador } = await supabase
      .from('conversation_history')
      .select('id')
      .eq('lead_id', leadId)
      .eq('sender', 'internal_note')
      .eq('message_text', MARCADOR_NEGOCIACAO)
      .gt('created_at', desde)
      .limit(1)
      .maybeSingle()
    jaChamado = !!marcador

    if (!jaChamado) {
      const { data: lead } = await supabase
        .from('leads')
        .select('nome, telefone, forma_pagamento')
        .eq('id', leadId)
        .maybeSingle()
      const motivo = motivoParaEquipe(falas)
      const forma = formaDePagamentoDita(falas)
      await avisarEquipe({
        tipo: 'atendimento_humano',
        titulo: '💬 Cliente esperando um consultor',
        texto: `💬 Cliente esperando um consultor\n\nNome: ${lead?.nome || 'não informado'}\nTelefone: ${lead?.telefone || 'não informado'}\nMotivo: ${motivo}\n\nA Clara não fala de negociação: ela pediu ao cliente que aguarde. Responda por texto pelo CRM para assumir.`,
        incluirVendedores: true,
        template: modeloAtendimentoHumano(lead, motivo),
        // Quem cuida de financiamento continua recebendo, como já acontecia.
        outrosDestinos:
          forma === 'financiamento' ? [PARCEIROS_ENCAMINHAMENTO.financiamento.telefone] : [],
      })
      // O marcador geral evita que o follow-up cobre o cliente que está esperando a equipe.
      const { error } = await supabase.from('conversation_history').insert([
        { lead_id: leadId, sender: 'internal_note', message_text: MARCADOR_NEGOCIACAO },
        { lead_id: leadId, sender: 'internal_note', message_text: MARCADOR_ATENDIMENTO_HUMANO },
      ])
      if (error) console.error('Negociação: marcador não gravado:', error.message)
      if (forma && !lead?.forma_pagamento) {
        await supabase.from('leads').update({ forma_pagamento: forma }).eq('id', leadId)
      }
    }
  } catch (err) {
    console.error('Negociação: falha ao chamar o consultor:', err)
  }
  return textoAguardeConsultor({ agora, jaChamado, falouEmTroca: clienteFalaEmTroca(falas) })
}

// Falas do cliente que ainda não tiveram resposta. Pega também a mensagem que chegou enquanto a IA
// pensava: a trava de concorrência pula essa chamada, e no caso de 22/12 foi assim que o pedido de
// desconto passou.
async function falasSemResposta(leadId: string): Promise<string[]> {
  const { data } = await supabase
    .from('conversation_history')
    .select('sender, message_text')
    .eq('lead_id', leadId)
    .neq('sender', 'internal_note')
    .order('created_at', { ascending: false })
    .limit(10)
  const falas: string[] = []
  for (const m of data || []) {
    if (m.sender !== 'client') break
    if (m.message_text) falas.unshift(m.message_text)
  }
  return falas
}

async function falasDoClienteDesde(leadId: string, desde: Date): Promise<string[]> {
  const { data } = await supabase
    .from('conversation_history')
    .select('message_text')
    .eq('lead_id', leadId)
    .eq('sender', 'client')
    .gt('created_at', desde.toISOString())
    .order('created_at', { ascending: true })
    .limit(10)
  return (data || []).map((m: { message_text: string | null }) => m.message_text || '')
}

// Bloco 3 (13/08/2026): avisa o WhatsApp da loja assim que um agendamento é
// fechado pela Clara. Nunca lança erro — se a notificação falhar, o
// agendamento em si (já salvo antes de chamar isso) não pode ser afetado.
async function notificarNovoAgendamento(agendamento: any, leadId: string) {
  try {
    const { data: lead } = await supabase
      .from('leads')
      .select('nome, telefone')
      .eq('id', leadId)
      .maybeSingle()

    let veiculoTexto = ''
    if (agendamento.veiculo_id) {
      const { data: veiculo } = await supabase
        .from('veiculos')
        .select('marca, modelo')
        .eq('id', agendamento.veiculo_id)
        .maybeSingle()
      if (veiculo) veiculoTexto = ` pra ver o ${veiculo.marca} ${veiculo.modelo}`
    }

    const dataFormatada = new Date(agendamento.data_hora).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    const tipoTexto = nomeDoTipo(agendamento.tipo)
    const texto = `📅 Novo agendamento pela Clara!\n\n${lead?.nome || 'Cliente'}${lead?.telefone ? ` (${lead.telefone})` : ''} marcou ${tipoTexto}${veiculoTexto} para ${dataFormatada}.`

    await avisarEquipe({
      tipo: 'novo_agendamento',
      titulo: '📅 Novo agendamento pela Clara',
      texto,
      incluirVendedores: true,
      template: {
        nome: TEMPLATE_AVISO_AGENDAMENTO,
        parametros: [
          lead?.nome || 'Cliente',
          `${tipoTexto}${veiculoTexto}`,
          dataFormatada,
          lead?.telefone || 'não informado',
        ].map(limparParametroTemplate),
      },
    })
  } catch (err) {
    console.error('Erro ao notificar novo agendamento:', err)
  }
}

// 23/12/2026: ainda não há template da Meta para cancelamento, então o WhatsApp só chega a quem
// falou com a Clara nas últimas 24 h; o sino e o e-mail chegam sempre.
async function notificarCancelamento(
  agendamento: AgendamentoAberto,
  leadId: string,
  motivo: string,
) {
  try {
    const { data: lead } = await supabase
      .from('leads')
      .select('nome, telefone')
      .eq('id', leadId)
      .maybeSingle()
    await avisarEquipe({
      tipo: 'agendamento_cancelado',
      titulo: '❌ Agendamento cancelado pelo cliente',
      texto: `❌ ${lead?.nome || 'Cliente'}${lead?.telefone ? ` (${lead.telefone})` : ''} avisou que não vem: ${nomeDoTipo(agendamento.tipo)} de ${formatarQuando(agendamento.data_hora)} cancelada. Motivo: ${motivo}.`,
      incluirVendedores: true,
    })
  } catch (err) {
    console.error('Erro ao notificar cancelamento:', err)
  }
}

// 11/11/2026 — Aviso interno da equipe em VÁRIOS canais. Antes era só texto livre no WhatsApp da
// loja/Adriana, que a Meta só entrega se o destinatário falou com a Clara nas últimas 24 h (erro
// 131047): os 6 avisos do caso Dryka Digital falharam assim, e o painel não tinha aviso nenhum.
//  1) WhatsApp: tenta o template aprovado (chega a qualquer hora); se a Meta recusar (ex.: ainda
//     não aprovado), cai para o texto livre como antes. Números repetidos recebem uma vez só.
//  2) Sino do painel: grava em `notificacoes` (usuario_id nulo = toda a equipe logada vê).
//  3) E-mail via Resend para EMAILS_AVISO_EQUIPE.
// Cada canal é independente: um erro nunca impede os outros nem quebra a conversa com o cliente.
const TEMPLATE_AVISO_AGENDAMENTO = 'aviso_novo_agendamento'
// 22/12/2026: aprovado pela Meta. Antes este aviso ia só como texto livre e só para a Adriana.
const TEMPLATE_ATENDIMENTO_HUMANO = 'aviso_atendimento_humano'

function modeloAtendimentoHumano(
  lead: { nome?: string | null; telefone?: string | null } | null,
  motivo: unknown,
) {
  return {
    nome: TEMPLATE_ATENDIMENTO_HUMANO,
    parametros: [
      lead?.nome || 'Cliente',
      lead?.telefone || 'não informado',
      String(motivo || 'não informado'),
    ].map(limparParametroTemplate),
  }
}
const EMAILS_AVISO_EQUIPE = ['pedro.cardoso@carroeciamotors.com.br']
// Quem recebe no WhatsApp os avisos que pedem `incluirVendedores` (atendimento humano,
// agendamento novo e cancelado). Só os avisos com template aprovado chegam a qualquer hora; texto
// livre depende da janela de 24 h (erro 131047). Manter igual ao aviso-agendamento-manual.
const WHATSAPP_VENDEDORES_AVISO = [
  '5534997150409', // aparelho da equipe de vendas
  '5534992893615', // Roberto Junior, gerente (pedido da Dryka, 25/12/2026)
]

function normalizarTelefoneBR(valor: string): string {
  const digitos = (valor || '').replace(/\D/g, '')
  return digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos
}

// Parâmetros de template não aceitam quebra de linha, tab nem 4+ espaços seguidos.
function limparParametroTemplate(valor: string): string {
  return (
    (valor || '')
      .replace(/[\n\r\t]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim()
      .slice(0, 200) || '-'
  )
}

function escaparHtml(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function enviarTemplateWhatsApp(
  to: string,
  nome: string,
  parametros: string[],
): Promise<boolean> {
  if (!waToken) return false
  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: nome,
          language: { code: 'pt_BR' },
          components: [
            { type: 'body', parameters: parametros.map((text) => ({ type: 'text', text })) },
          ],
        },
      }),
    })
    if (!res.ok) {
      console.error(`Template ${nome} recusado pela Meta, usando texto livre:`, await res.text())
      return false
    }
    return true
  } catch (err) {
    console.error(`Falha ao enviar template ${nome}:`, err)
    return false
  }
}

async function enviarEmailEquipe(assunto: string, texto: string) {
  const chave = Deno.env.get('RESEND_API_KEY')
  if (!chave) {
    console.error('RESEND_API_KEY não configurada: e-mail de aviso à equipe não enviado')
    return
  }
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
    <div style="background:#C0392B;padding:16px;text-align:center"><h2 style="color:#fff;margin:0">Carro e Cia Veículos</h2></div>
    <div style="padding:24px;background:#f9f9f9;white-space:pre-line">${escaparHtml(texto)}</div>
    <div style="background:#1A1A1A;padding:12px;text-align:center"><p style="color:#888;font-size:12px;margin:0">Aviso automático da Clara — confira os detalhes no CRM</p></div>
  </div>`
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
    body: JSON.stringify({
      from: 'Carro e Cia Veículos <vendas@carroeciamotors.com.br>',
      to: EMAILS_AVISO_EQUIPE,
      subject: assunto,
      html,
    }),
  })
  if (!res.ok) console.error('Resend recusou o e-mail de aviso:', res.status, await res.text())
}

async function avisarEquipe(opts: {
  tipo: string
  titulo: string
  texto: string
  template?: { nome: string; parametros: string[] }
  incluirVendedores?: boolean
  outrosDestinos?: string[]
}) {
  const { data: config } = await supabase
    .from('social_configuracoes')
    .select('whatsapp_number')
    .maybeSingle()
  // 29/10/2026: o fallback era 5534999484285, número de OUTRA empresa do grupo. Sem destino
  // configurado, só a ADRIANA_PHONE recebe o aviso no WhatsApp.
  const destinos = Array.from(
    new Set(
      [
        config?.whatsapp_number,
        ADRIANA_PHONE,
        ...(opts.incluirVendedores ? WHATSAPP_VENDEDORES_AVISO : []),
        ...(opts.outrosDestinos || []),
      ]
        .map((n) => normalizarTelefoneBR(n || ''))
        .filter((n) => n.length >= 12),
    ),
  )

  const tarefas: Promise<unknown>[] = destinos.map((to) =>
    (async () => {
      if (
        opts.template &&
        (await enviarTemplateWhatsApp(to, opts.template.nome, opts.template.parametros))
      ) {
        return
      }
      await sendWhatsApp(to, opts.texto)
    })().catch((err) => console.error('Falha no aviso por WhatsApp:', err)),
  )

  tarefas.push(
    Promise.resolve(
      supabase
        .from('notificacoes')
        .insert({ usuario_id: null, tipo: opts.tipo, titulo: opts.titulo, mensagem: opts.texto }),
    )
      .then(({ error }) => {
        if (error) console.error('Falha ao gravar aviso no sino do painel:', error.message)
      })
      .catch((err) => console.error('Falha ao gravar aviso no sino do painel:', err)),
  )

  tarefas.push(
    enviarEmailEquipe(opts.titulo, opts.texto).catch((err) =>
      console.error('Falha ao enviar e-mail de aviso:', err),
    ),
  )

  await Promise.allSettled(tarefas)
}

// Roda o Gemini com histórico + funções; se ele decidir chamar alguma
// função, executa de verdade e continua chamando o Gemini (com as funções
// ainda disponíveis) enquanto ele quiser encadear mais chamadas — até um
// limite — antes de pedir a resposta final em linguagem natural. Sem isso,
// "tem a Hilux? manda foto" numa mensagem só nunca funcionava: ela buscava o
// estoque mas não tinha uma segunda rodada pra decidir mandar a mídia com o
// ID que acabou de descobrir (só via texto solto, sem ID, na resposta
// seguinte). Máximo de 3 rodadas — suficiente pra buscar+agir, evita loop
// infinito se o modelo insistir em chamar função à toa.
const MAX_RODADAS_FUNCOES = 3

// Achado em diagnóstico ao vivo (14/08/2026, ver conversa com a Adriana):
// agendamentos_visita ficou vazia por dias inteiros porque a Clara às vezes
// escreve uma confirmação de agendamento em texto ("Agendado então para
// amanhã...") sem de fato ter chamado agendar_visita naquela rodada — o
// modelo "decide" que já resolveu e só narra, em vez de executar. Não dá
// pra garantir 100% que isso nunca aconteça de novo (é comportamento do
// modelo, não um bug de código), então isso não tenta bloquear a mensagem
// (arriscado demais — falso positivo deixaria o cliente sem resposta),
// só registra um alerta pra parar de ser invisível como foi dessa vez.
const PADRAO_CONFIRMACAO_AGENDAMENTO =
  /agendad[ao]|confirmad[ao] (?:para|pra)|marcad[ao] (?:para|pra)|te esperamos/i

async function alertarSePossivelConfirmacaoSemAcao(
  texto: string,
  functionResults: Array<{ name: string; result: any }>,
  leadId: string,
) {
  if (!texto || !PADRAO_CONFIRMACAO_AGENDAMENTO.test(texto)) return
  const chamouAgendar = functionResults.some(
    (r) => r.name === 'agendar_visita' && r.result && !r.result.error,
  )
  if (chamouAgendar) return

  console.error(`Possível confirmação de agendamento sem chamada real (lead ${leadId}):`, texto)
  await supabase
    .from('logs_integracao')
    .insert({
      portal: 'clara_confirmacao_sem_acao',
      status: 'alerta',
      payload_erro: { lead_id: leadId, texto, function_results: functionResults },
    })
    .then(
      () => {},
      () => {},
    )
}

// 19/09/2026 (achado em auditoria de conversas reais, lead Luiz Octávio
// perguntando por uma marca que a loja não vende): quando o modelo esgota as
// rodadas de function-calling sem conseguir responder de verdade, a resposta
// final às vezes vem vazia — e isso ia direto pro cliente como mensagem em
// branco. Fallback usa a mesma frase que o próprio prompt já pede pra esse
// cenário (seção "Acesso ao estoque").
const MENSAGEM_FALLBACK_ESTOQUE =
  'Deixe-me verificar com nosso estoque em tempo real e já te retorno! 🚗'

function textoOuFallback(texto: string): string {
  if (texto && texto.trim()) return texto
  console.error('Resposta da Clara veio vazia, usando fallback de estoque.')
  return MENSAGEM_FALLBACK_ESTOQUE
}

// Marca, no histórico, o que foi escrito pela equipe e não pelo cliente.
const PREFIXO_ATENDENTE =
  '[Mensagem enviada ao cliente por um atendente humano da loja, não pelo cliente]'

async function runGemini(
  history: Array<{ role: 'user' | 'model'; text: string }>,
  novaMensagem: string,
  leadId: string,
  veiculoInteresse?: string | null,
) {
  const systemPrompt = await getSystemPrompt(leadId, veiculoInteresse)
  const todosResultados: Array<{ name: string; result: any }> = []
  const pedido = lerPedidoPrecoKm([
    ...history
      .filter((h) => h.role === 'user' && !h.text.startsWith(PREFIXO_ATENDENTE))
      .map((h) => h.text),
    novaMensagem,
  ])
  let contextoAtual = novaMensagem
  let historicoAtual = history

  for (let rodada = 0; rodada < MAX_RODADAS_FUNCOES; rodada++) {
    const result = await gemini.generate(contextoAtual, {
      systemPrompt,
      thinkingLevel: 'medium',
      functions: FERRAMENTAS_DA_CLARA,
      history: historicoAtual,
      timeoutMs: TEMPO_MAXIMO_IA_MS,
    })

    if (result.functionCalls.length === 0) {
      await alertarSePossivelConfirmacaoSemAcao(result.text, todosResultados, leadId)
      return { text: textoOuFallback(result.text), functionResults: todosResultados }
    }

    const rodadaResultados = await Promise.all(
      result.functionCalls.map(async (fc) => ({
        name: fc.name,
        result: await executeFunction(fc.name, fc.args, leadId, pedido),
      })),
    )
    todosResultados.push(...rodadaResultados)

    historicoAtual = [...historicoAtual, { role: 'user', text: contextoAtual }]
    contextoAtual = `Resultado das ferramentas chamadas:\n${JSON.stringify(rodadaResultados, null, 2)}\n\nSe precisar chamar outra função com base nesse resultado (ex: agora que tem o veiculo_id, mandar mídia dele), chame. Senão, responda ao cliente com base no que já tem, seguindo o mesmo tom e as mesmas regras de mensagem curta.`
  }

  // Esgotou as rodadas ainda chamando função — força uma resposta em texto.
  const followUp = await gemini.generate(contextoAtual, {
    systemPrompt,
    thinkingLevel: 'medium',
    history: historicoAtual,
    timeoutMs: TEMPO_MAXIMO_IA_MS,
  })
  await alertarSePossivelConfirmacaoSemAcao(followUp.text, todosResultados, leadId)
  return { text: textoOuFallback(followUp.text), functionResults: todosResultados }
}

// enviarComoAudio (26/08/2026, pedido da Adriana): a Clara só responde por
// áudio (voz clonada dela na ElevenLabs) quando o cliente mandou áudio
// primeiro nessa mensagem — nunca por padrão, nunca em texto longo com
// preço/número (mais fácil ler que ouvir, e essa decisão já é natural aqui
// porque só ativa quando o INBOUND foi áudio). Qualquer falha na geração
// cai pro texto normal — nunca trava a conversa por causa disso.
// 10/11/2026: devolve o wamid (id da mensagem no WhatsApp) quando a Meta aceita, ou null. Quem
// grava no histórico usa isso para o webhook marcar depois entregue/lido/falhou. Os demais
// chamadores ignoram o retorno, como antes.
async function sendWhatsApp(
  to: string,
  text: string,
  enviarComoAudio = false,
): Promise<string | null> {
  if (!waToken) {
    console.log('Mocked WA to:', to, 'Msg:', text)
    return null
  }

  // 18/12/2026: vai como MENSAGEM DE VOZ (OGG/OPUS), subida direto na Meta, sem cópia pública
  // no R2. Qualquer falha cai para o texto normal, como antes.
  if (enviarComoAudio) {
    const voz = await gerarVozClara(text)
    if (voz) {
      try {
        const wamid = await enviarVozWhatsApp(waToken, waPhoneId, to.replace(/\D/g, ''), voz)
        if (wamid) return wamid
      } catch (err) {
        console.error('Falha ao enviar áudio da Clara, caindo para texto:', err)
      }
    }
  }

  const resTexto = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: to.replace(/\D/g, ''),
      type: 'text',
      text: { body: text },
    }),
  })
  if (!resTexto.ok) return null
  return (await resTexto.json().catch(() => null))?.messages?.[0]?.id ?? null
}

// 16/12/2026: chave geral "Parar IA / Liberar IA" (tabela clara_controle, uma linha). Se a
// leitura falhar, a Clara segue ATIVA (regra da loja: nenhum lead sem atendimento da Clara).
// deno-lint-ignore no-explicit-any
async function claraPausadaGlobal(supabase: any): Promise<boolean> {
  const { data, error } = await supabase
    .from('clara_controle')
    .select('ativa')
    .eq('id', 1)
    .maybeSingle()
  if (error) {
    console.error('clara_controle: leitura falhou, seguindo com a Clara ativa:', error.message)
    return false
  }
  return data?.ativa === false
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const body = await req.json()

    // Chave geral parada: nem resposta, nem saudação, nem abertura de portal.
    if (
      ['init_conversation', 'abertura_portal', 'continue_conversation'].includes(body?.action) &&
      (await claraPausadaGlobal(supabase))
    ) {
      return new Response(JSON.stringify({ success: true, skipped: 'clara_pausada_global' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (body.action === 'init_conversation') {
      const { lead_id, source, veiculo } = body

      const { data: lead, error: leadError } = await supabase
        .from('leads')
        .select('*')
        .eq('id', lead_id)
        .maybeSingle()

      if (leadError) console.error('Erro ao carregar dados do lead:', leadError)

      if (!lead) {
        return new Response(JSON.stringify({ error: 'Lead não localizado.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const nome = lead.nome || 'Cliente'
      const v = veiculo || 'nosso estoque'
      const initText = `Novo lead recebido do portal ${source}. O cliente se chama ${nome} e tem interesse no veículo: ${v}. Inicie a conversa se apresentando como ${PERSONA} e puxe assunto para entender o que ele procura, seguindo o fluxo de atendimento.`

      const aiRes = await runGemini([], initText, lead.id)
      const responseText =
        removerNegociacao(aiRes.text).texto ||
        `Olá ${nome}! Sou a ${PERSONA}, consultora digital da Carro e Cia. Vi que você tem interesse no ${v}. Como posso te ajudar hoje?`

      const { data: linhaInicial } = await supabase
        .from('conversation_history')
        .insert({ lead_id: lead.id, sender: 'bot', message_text: responseText })
        .select('id')
        .single()

      if (lead.telefone) {
        const wamid = await sendWhatsApp(lead.telefone, responseText)
        // 10/11/2026: mesmo vínculo da resposta contínua (ver continue_conversation).
        if (wamid && linhaInicial?.id) {
          await supabase
            .from('conversation_history')
            .update({ wamid, status_envio: 'enviado', status_em: new Date().toISOString() })
            .eq('id', linhaInicial.id)
            .then(({ error }: { error: any }) => {
              if (error) console.error('Não gravou wamid da mensagem inicial:', error.message)
            })
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 09/12/2026 — Abertura da Clara a lead de portal (NaPista, Webmotors, OLX, Mercado Livre) por
    // template aprovado. Só o sistema chama: exige a chave de serviço no Authorization. Fica em
    // ENSAIO (não envia nada) enquanto o segredo CLARA_ABERTURA_PORTAL não for "ativa", ou quando a
    // chamada pede `ensaio: true`. Manda uma vez por lead: quem já tem conversa é pulado.
    // abertura_portal: primeira mensagem (modelo aprovado) a lead de portal.
    // abertura_portal_recusada (17/12/2026): chamada pelo receive-leads quando a Meta avisa, pelo
    // webhook de status, que a abertura FALHOU com 131049/130472 (limite de divulgação). O envio é
    // aceito na hora (vem wamid) e a recusa chega depois, por isso o plano B mora aqui.
    if (body.action === 'abertura_portal' || body.action === 'abertura_portal_recusada') {
      const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
      const autorizado =
        (!!chave && req.headers.get('Authorization') === `Bearer ${chave}`) ||
        isInternalRequestAuthorized(req)
      if (!autorizado) {
        return new Response(JSON.stringify({ error: 'Não autorizado' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      const ensaio = body.ensaio === true || Deno.env.get('CLARA_ABERTURA_PORTAL') !== 'ativa'
      const resp = (obj: Record<string, unknown>) =>
        new Response(JSON.stringify({ modo: ensaio ? 'ensaio' : 'real', ...obj }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

      // Lê os dois modelos; cada um só é usado se estiver APPROVED.
      const { data: tpls } = await supabase
        .from('whatsapp_templates')
        .select('nome, corpo, status')
        .in('nome', [TEMPLATE_ABERTURA_PORTAL, TEMPLATE_ABERTURA_PORTAL_SERVICO])
        .eq('idioma', 'pt_BR')
      const corpoDe: Record<string, string> = {}
      for (const t of tpls || []) if (t.status === 'APPROVED') corpoDe[t.nome] = t.corpo || ''
      const modelos = {
        divulgacaoAprovado: TEMPLATE_ABERTURA_PORTAL in corpoDe,
        servicoAprovado: TEMPLATE_ABERTURA_PORTAL_SERVICO in corpoDe,
      }
      const templateAprovado = modelos.divulgacaoAprovado || modelos.servicoAprovado
      // nova_tentativa: chamada do clara-retomada-cron 25 h depois de a Meta barrar a abertura.
      const novaTentativa = body.nova_tentativa === true
      const recusada = body.action === 'abertura_portal_recusada'

      const lerMensagens = async (leadId: string) => {
        const { data } = await supabase
          .from('conversation_history')
          .select('sender, status_envio, erro_codigo, message_text, wamid, created_at')
          .eq('lead_id', leadId)
          .neq('sender', 'internal_note')
          .order('created_at', { ascending: true })
        return data || []
      }
      // Na nova tentativa e no plano B, as aberturas que a Meta recusou não contam como conversa.
      const contarConversa = (msgs: any[]) =>
        msgs.filter(
          (m) =>
            !((novaTentativa || recusada) && m.sender === 'bot' && m.status_envio === 'falhou'),
        ).length
      const decidir = async (lead: any, msgs?: any[]) =>
        decidirAbertura(lead, {
          mensagens: contarConversa(msgs ?? (await lerMensagens(lead.id))),
          templateAprovado,
          equipe: isEquipePhone(normalizarTelefoneBR(lead.telefone || '')),
        })
      const colunas = 'id, nome, telefone, origem, ai_enabled, veiculo_interesse'

      // Ensaio em lote: o que seria feito com os leads de portal dos últimos dias (sem enviar).
      if (body.listar_dias && !recusada) {
        const dias = Math.min(Number(body.listar_dias) || 3, 30)
        const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
        const { data: leads } = await supabase
          .from('leads')
          .select(colunas)
          .in('origem', ['napista', 'webmotors', 'olx', 'mercadolivre', 'google_ads'])
          .gte('created_at', desde)
          .order('created_at', { ascending: false })
          .limit(100)
        const itens = []
        for (const l of leads || []) {
          const d = await decidir(l)
          itens.push({ lead_id: l.id, origem: l.origem, ...d })
        }
        return resp({ template_aprovado: templateAprovado, modelos, total: itens.length, itens })
      }

      const { data: lead } = await supabase
        .from('leads')
        .select(colunas)
        .eq('id', body.lead_id)
        .maybeSingle()
      if (!lead) return resp({ enviado: false, motivo: 'lead_nao_encontrado' })

      const msgs = await lerMensagens(lead.id)
      const d = await decidir(lead, msgs)
      if (!d.enviar) return resp({ enviado: false, motivo: d.motivo })
      const textoDe = (modelo: string) => renderizarCorpo(corpoDe[modelo] || '', d.parametros)

      // Quais modelos tentar agora.
      let ordem: string[]
      if (recusada) {
        // Só age se a recusa é de limite de divulgação e veio da ÚLTIMA abertura enviada.
        const codigo = String(body.codigo ?? '')
        const bots = msgs.filter((m: any) => m.sender === 'bot')
        const ultima = bots[bots.length - 1]
        if (!ERROS_LIMITE_DIVULGACAO.has(codigo) || !ultima || ultima.wamid !== body.wamid) {
          return resp({ enviado: false, motivo: 'recusa_nao_se_aplica' })
        }
        // O modelo de serviço ainda não foi tentado para este lead? Então é a vez dele.
        const servicoJaTentado =
          modelos.servicoAprovado &&
          bots.some((m: any) => m.message_text === textoDe(TEMPLATE_ABERTURA_PORTAL_SERVICO))
        ordem =
          modelos.servicoAprovado && !servicoJaTentado ? [TEMPLATE_ABERTURA_PORTAL_SERVICO] : []
      } else {
        ordem = ordemModelos(modelos, novaTentativa)
      }

      if (ensaio) {
        return resp({
          enviado: false,
          motivo: 'ensaio',
          ordem,
          texto: ordem[0] ? textoDe(ordem[0]) : null,
          parametros: d.parametros,
        })
      }

      // Trava contra envio duplicado por duas rodadas ao mesmo tempo: o lead só é aberto por quem
      // conseguir marcar o início do processamento.
      const agora = new Date()
      const corte = new Date(agora.getTime() - 40_000).toISOString()
      const { data: lock } = await supabase
        .from('leads')
        .update({ ai_processing_started_at: agora.toISOString() })
        .eq('id', lead.id)
        .or(`ai_processing_started_at.is.null,ai_processing_started_at.lt.${corte}`)
        .select('id')
      if (!lock || lock.length === 0) return resp({ enviado: false, motivo: 'ja_processando' })

      try {
        const para = normalizarTelefoneBR(lead.telefone)
        const tentativas: Array<{ modelo: string; ok: boolean; erro: string | null }> = []
        let ultimoErro: string | null = recusada ? String(body.codigo) : null
        for (const modelo of ordem) {
          const res = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: para,
              type: 'template',
              template: {
                name: modelo,
                language: { code: 'pt_BR' },
                components: [
                  {
                    type: 'body',
                    parameters: d.parametros.map((text) => ({ type: 'text', text })),
                  },
                ],
              },
            }),
          })
          const dados = await res.json().catch(() => ({}))
          const wamid = dados?.messages?.[0]?.id ?? null
          const erro = res.ok ? null : String(dados?.error?.code ?? res.status)
          // A conversa aparece no Conversador mesmo se a Meta recusar (com o motivo), para a equipe ver.
          await supabase.from('conversation_history').insert({
            lead_id: lead.id,
            sender: 'bot',
            message_text: textoDe(modelo),
            wamid,
            status_envio: res.ok ? 'enviado' : 'falhou',
            status_em: new Date().toISOString(),
            erro_codigo: erro,
            erro_texto: res.ok ? null : String(dados?.error?.message ?? '').slice(0, 300),
          })
          tentativas.push({ modelo, ok: res.ok, erro })
          // Aceita pela Meta: a recusa, se vier, chega depois pelo webhook e volta aqui como
          // abertura_portal_recusada.
          if (res.ok) return resp({ enviado: true, wamid, modelo, tentativas })
          ultimoErro = erro
          // Só vale tentar o outro modelo se a Meta barrou por ser divulgação. Número sem WhatsApp
          // (131026) ou outro erro: o outro modelo daria o mesmo resultado.
          if (!erro || !ERROS_LIMITE_DIVULGACAO.has(erro)) break
        }

        // Nenhum modelo chegou ao cliente. Se foi o limite de divulgação: na 1ª vez, uma nova
        // tentativa em 25 h (o clara-retomada-cron faz); se já houve nova tentativa, esgotou.
        const { count: jaReagendado } = await supabase
          .from('lead_eventos')
          .select('id', { count: 'exact', head: true })
          .eq('lead_id', lead.id)
          .eq('tipo', EVENTO_ABERTURA_REAGENDADA)
        const passo = proximoPassoFalha(ultimoErro, novaTentativa || (jaReagendado ?? 0) > 0)
        if (passo === 'reagendar') {
          const quando = new Date(Date.now() + ESPERA_NOVA_TENTATIVA_MS).toISOString()
          await supabase.from('lead_eventos').insert({
            lead_id: lead.id,
            tipo: EVENTO_ABERTURA_REAGENDADA,
            descricao: `A Meta não entregou a primeira mensagem pelo WhatsApp (erro ${ultimoErro}). Nova tentativa automática agendada.`,
            valor_novo: quando,
            feito_por: 'Clara',
          })
        } else if (passo === 'esgotada') {
          await supabase.from('lead_eventos').insert({
            lead_id: lead.id,
            tipo: EVENTO_ABERTURA_ESGOTADA,
            descricao: `A nova tentativa da primeira mensagem pelo WhatsApp também não foi entregue (erro ${ultimoErro}).`,
            feito_por: 'Clara',
          })
        }
        // Lead da OLX com WhatsApp recusado: a Clara responde pelo chat da OLX (PR do chat da OLX).
        // Só avisa quando o WhatsApp não tem mais tentativa imediata, para não mandar em dobro.
        if (passo !== 'nada' && String(lead.origem).toLowerCase() === 'olx') {
          try {
            await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/olx-chat-webhook`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
              body: JSON.stringify({ acao: 'whatsapp_recusado', lead_id: lead.id }),
              signal: AbortSignal.timeout(15_000),
            })
          } catch (e) {
            console.error('aviso ao chat da OLX falhou:', e instanceof Error ? e.message : e)
          }
        }
        return resp({ enviado: false, erro: ultimoErro, tentativas, proximo_passo: passo })
      } finally {
        await supabase.from('leads').update({ ai_processing_started_at: null }).eq('id', lead.id)
      }
    }

    // Reativado em 12/08/2026 — antes não existia NENHUMA action que
    // processasse a resposta de um cliente depois da primeira mensagem; a
    // Clara mandava a mensagem inicial e nunca mais respondia. Chamado por
    // receive-leads quando chega mensagem nova de WhatsApp e
    // leads.ai_enabled != false.
    if (body.action === 'continue_conversation') {
      // retomada_automatica (11/11/2026): vem de clara-retomada-cron depois de religar a Clara.
      // A mensagem do cliente já está no histórico; o texto abaixo só orienta a resposta.
      const { lead_id, foi_audio } = body
      const mensagem =
        body.retomada_automatica === true
          ? `[Nota do sistema, não é fala do cliente: um atendente humano estava cuidando desta conversa e o cliente ficou mais de 2 horas sem resposta. Você está retomando o atendimento agora. Responda à última mensagem do cliente com naturalidade, sem dizer que é uma retomada automática nem citar a demora de forma negativa. Última mensagem do cliente: "${body.mensagem}"]`
          : body.mensagem
      if (!lead_id || !mensagem) {
        return new Response(JSON.stringify({ error: 'lead_id e mensagem são obrigatórios' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { data: lead } = await supabase
        .from('leads')
        .select('id, nome, telefone, ai_enabled, veiculo_interesse')
        .eq('id', lead_id)
        .maybeSingle()
      if (!lead) {
        return new Response(JSON.stringify({ error: 'Lead não localizado.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (lead.ai_enabled === false) {
        // Humano já assumiu essa conversa — Clara não responde por cima.
        return new Response(JSON.stringify({ success: true, skipped: 'ai_disabled' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      // Trava contra respostas duplicadas (24/08/2026, achado real numa
      // conversa: cliente mandando várias mensagens/fotos em sequência
      // rápida disparava várias chamadas concorrentes de
      // continue_conversation pro mesmo lead — cada uma decidia mandar
      // mídia/responder por conta própria, e o cliente recebia uma
      // enxurrada de mensagens e fotos repetidas em poucos segundos.
      // Trava otimista via UPDATE condicional (só um processo consegue
      // "reservar" o lead por vez); se não conseguir, essa chamada específica
      // é pulada sem erro — a mensagem do cliente já foi salva no histórico
      // antes de chegar aqui (ver receive-leads), então não se perde, só não
      // gera uma resposta duplicada. Timeout de 40s (dá folga pra até
      // MAX_RODADAS_FUNCOES chamadas encadeadas ao Gemini numa única
      // resposta) evita lead travado pra sempre se algo quebrar no meio do
      // processamento.
      const agoraLock = new Date()
      const corteLock = new Date(agoraLock.getTime() - 40_000).toISOString()
      const { data: lockAdquirido } = await supabase
        .from('leads')
        .update({ ai_processing_started_at: agoraLock.toISOString() })
        .eq('id', lead_id)
        .or(`ai_processing_started_at.is.null,ai_processing_started_at.lt.${corteLock}`)
        .select('id')

      if (!lockAdquirido || lockAdquirido.length === 0) {
        return new Response(JSON.stringify({ success: true, skipped: 'already_processing' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      try {
        // Achado 23/09/2026 (Adriana, caso real: lead com 106 mensagens
        // trocadas): ascending:true + limit(30) buscava as 30 mensagens
        // mais ANTIGAS, não as mais recentes — em qualquer conversa com
        // mais de 30 trocas, a Clara respondia sempre com base só no
        // começo da conversa, sem nunca ver nada depois disso. Busca as 30
        // últimas (descending) e reverte em JS pra manter a ordem
        // cronológica que o Gemini espera no histórico.
        const { data: historicoDesc } = await supabase
          .from('conversation_history')
          .select('sender, message_text, created_at')
          .eq('lead_id', lead_id)
          .order('created_at', { ascending: false })
          .limit(30)
        const historico = (historicoDesc || []).reverse()

        // 11/11/2026 (autorizado pela Adriana): mensagem do atendente humano (sender 'human')
        // chegava ao modelo como se fosse fala do CLIENTE. Com a retomada automática, a Clara
        // volta a uma conversa em que o vendedor já falou — então marca essas mensagens como do
        // atendente da loja, para ela saber o que já foi dito e não confundir quem disse.
        // Não altera o prompt (ai_prompts_config), só a leitura do histórico.
        const history = (historico || [])
          .filter((h: any) => h.message_text && h.sender !== 'internal_note')
          .map((h: any) => ({
            role: h.sender === 'bot' ? ('model' as const) : ('user' as const),
            text: h.sender === 'human' ? `${PREFIXO_ATENDENTE}: ${h.message_text}` : h.message_text,
          }))

        // 22/12/2026, regra incondicional (ver negociacao.ts): negociação não vai para a IA. Confere
        // antes de gerar e de novo antes de enviar, porque o cliente pode escrever no meio.
        const pendentes = await falasSemResposta(lead.id)
        // nova_tentativa (clara-retomada-cron): alguém já respondeu desde a falha, não repete.
        if (body.nova_tentativa === true && pendentes.length === 0) {
          return new Response(JSON.stringify({ success: true, skipped: 'ja_respondido' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        let falas = [...pendentes, String(body.mensagem)]
        let passouAoConsultor = falas.some(clienteFalaEmNegociacao)
        const aiRes: Awaited<ReturnType<typeof runGemini>> = passouAoConsultor
          ? { text: '', functionResults: [] }
          : await runGemini(history, mensagem, lead.id, lead.veiculo_interesse)
        if (!passouAoConsultor) {
          falas = [...falas, ...(await falasDoClienteDesde(lead.id, agoraLock))]
          const limpa = removerNegociacao(aiRes.text)
          passouAoConsultor = falas.some(clienteFalaEmNegociacao) || limpa.vazio
          aiRes.text = limpa.texto
        }
        const conferidoEm = new Date()
        if (passouAoConsultor) {
          aiRes.text = await chamarConsultorNegociacao(lead.id, Array.from(new Set(falas)))
        }

        // 12/12/2026 (pedido da Adriana): aviso de LGPD fixo, uma vez por lead, na primeira
        // resposta que pede CPF/CNH/renda/documento ou agradece um arquivo. Não depende da IA
        // lembrar. Nunca pode quebrar a resposta ao cliente.
        try {
          const { count: jaAvisados } = await supabase
            .from('conversation_history')
            .select('id', { count: 'exact', head: true })
            .eq('lead_id', lead.id)
            .in('sender', ['bot', 'human'])
            .ilike('message_text', '%lgpd%')
          const aviso = aplicarAvisoLgpd({
            textoClara: aiRes.text,
            mensagemDoCliente: String(mensagem || ''),
            historico: historico || [],
            jaAvisadoNoBanco: (jaAvisados ?? 0) > 0,
          })
          if (aviso.acrescentou) aiRes.text = aviso.texto
        } catch (e) {
          console.error('Aviso LGPD: falhou, resposta segue sem ele:', e)
        }

        const { data: linhaBot } = await supabase
          .from('conversation_history')
          .insert({ lead_id: lead.id, sender: 'bot', message_text: aiRes.text })
          .select('id')
          .single()

        if (lead.telefone) {
          // 18/12/2026: preferência dita pelo cliente (áudio/texto) vence o formato da mensagem.
          // Leitura à parte: se a coluna ainda não existir, segue a regra antiga (mandou áudio,
          // recebe áudio).
          const { data: pref } = await supabase
            .from('leads')
            .select('preferencia_resposta')
            .eq('id', lead.id)
            .maybeSingle()
          const emAudio = responderEmAudio(
            preferenciaValida(pref?.preferencia_resposta),
            foi_audio === true,
          )
          const wamid = await sendWhatsApp(lead.telefone, aiRes.text, emAudio)
          // 10/11/2026: liga a resposta da Clara ao wamid para o painel mostrar entregue/lido/
          // falhou. Opcional: se falhar (ex.: colunas ainda não existem), a conversa segue igual.
          if (wamid && linhaBot?.id) {
            await supabase
              .from('conversation_history')
              .update({ wamid, status_envio: 'enviado', status_em: new Date().toISOString() })
              .eq('id', linhaBot.id)
              .then(({ error }: { error: any }) => {
                if (error) console.error('Não gravou wamid da resposta da Clara:', error.message)
              })
          }
        }

        // O cliente falou em negociação enquanto a resposta saía: essa mensagem foi pulada pela trava
        // de concorrência, então o consultor é chamado aqui.
        if (!passouAoConsultor) {
          const novas = await falasDoClienteDesde(lead.id, conferidoEm)
          if (novas.some(clienteFalaEmNegociacao)) {
            const aguarde = await chamarConsultorNegociacao(lead.id, novas)
            const wamid = lead.telefone ? await sendWhatsApp(lead.telefone, aguarde) : null
            await supabase.from('conversation_history').insert({
              lead_id: lead.id,
              sender: 'bot',
              message_text: aguarde,
              ...(wamid
                ? { wamid, status_envio: 'enviado', status_em: new Date().toISOString() }
                : {}),
            })
          }
        }

        // ai_score recalculado a cada mensagem — não depende da Clara ter
        // chamado nenhuma ferramenta nessa rodada (ver _shared/lead-score.ts).
        await recalcularAiScore(supabase, lead.id).catch((e) =>
          console.error('Erro ao recalcular ai_score:', e),
        )

        return new Response(
          JSON.stringify({ success: true, functionResults: aiRes.functionResults }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      } catch (err: any) {
        // O clara-retomada-cron lê este registro e tenta de novo. Sem nome, telefone nem conversa.
        const erro = limparErro(err)
        await supabase.from('logs_integracao').insert({
          portal: 'clara_resposta',
          status: 'falha',
          payload_erro: { lead_id, causa: causaDaFalha(erro), erro },
        })
        throw err
      } finally {
        await supabase.from('leads').update({ ai_processing_started_at: null }).eq('id', lead_id)
      }
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(JSON.stringify({ error: limparErro(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
