# Achados no Skalo em 07/12/2026 (sessão s03, só leitura, L4)

Fonte: crm.vendaia.app.br, conta "Carro & Cia" (Administrador), aba própria do Chrome.
Nenhum dado de cliente registrado. Só conversas SEM mensagem não lida foram abertas
(a opção "Administrador marca a conversa como visualizada ao abrir" está LIGADA).

## Configurações da IA (/configuracoes-ia) [obs]

- Formulário em 5 blocos: Dados da empresa; Contatos e responsáveis (tomador de decisão,
  responsável comercial, e-mail de notificação); Ferramentas e integrações (estoque, CRM,
  WhatsApp); Comportamento da IA (nome do agente, tom "Profissional amigável", emojis
  "Moderado", saudação, restrições); Nível de atuação (1 Recepcionista, 2 Qualificador,
  3 Pré-vendedor, que qualifica e agenda; o follow-up depende de liberação do master).
- **Todos os campos de texto estão vazios.** O comportamento real vem do fluxo da Skalo, fora do CRM.

## Venda.IA (/venda-ia) [obs]

- Cartões: leads hoje, leads totais, visitas, simulações, leads com financiamento.
- **Botão global Parar IA / Liberar IA.** Status hoje: "IA Liberada". Parada, a IA não responde,
  não manda a saudação e não faz follow-up.
- API v1: `POST /api/v1/messages` (cria o lead pelo telefone + round-robin) e
  `POST /api/v1/appointments` (visita ou simulação, com cpf, birthday, entry e summary).

## Configurações (/configuracoes): estado das chaves hoje [obs]

| Chave                                               | Estado     |
| --------------------------------------------------- | ---------- |
| Retomada automática da IA (24 h)                    | DESLIGADA  |
| Retomar quando o cliente volta por anúncio novo     | ligada     |
| Round-robin automático                              | desligado  |
| Atribuir só no Agendamento / Em Contato / Simulação | desligados |
| Resgatar lead sem responsável após 12 h             | **LIGADO** |
| Repasse por falta de resposta                       | desligado  |
| Conector de saída para leads manuais / planilha     | desligados |
| Devolver perdido para LEADS quando o cliente volta  | desligado  |
| Admin marca a conversa como lida ao abrir           | ligado     |
| Lembretes de agendamento (a cada 5 min)             | **LIGADO** |
| Confirmar as visitas do dia automaticamente         | desligado  |

## Conversador (/conversador) [obs]

- Lista com abas **Atendendo** (humano) e **VENDA.IA** (IA). Filtros: Vendedor, Etapa,
  Ocultar perdidas, "Minhas", busca por nome/telefone/veículo/conversa. Contador de não lidas.
  Botões: atualizar, templates, nova conversa. A linha mostra o vendedor e o ícone do canal.
- Cabeçalho da conversa: nome, telefone, chave **IA ativa / IA pausada em <data>**,
  **Resumo com IA**, menu (Abrir no pipeline, Abrir detalhes do lead, Enviar template WA,
  IA ativa, Ligar pelo WhatsApp, Excluir conversa).
- **Cartão do anúncio da Meta** no topo: "Esta conversa foi iniciada em um anúncio da Meta",
  com o título, o texto do anúncio e o link "Ver anúncio".
- Falha de envio aparece na bolha: "Não entregue: o WhatsApp recusou a mídia. Reenviar manualmente".
- **Janela de 24 h encerrada**: a caixa de texto some. Ficam só "Enviar Template" e "Nota interna".
- Botão **Treinador Comercial** (com ✨) no rodapé. Estava desabilitado nas conversas vistas.
- Mensagem automática em nota interna: "IA desativada para consultor assumir (o consultor
  respondeu ao cliente)" e "IA desativada por <vendedor> em <data> às <hora>".

## Roteiro da IA observado (3 conversas de anúncio + 2 de portal) [obs]

1. **Lead de portal / e-mail:** a IA manda o template `templateac_105959`:
   "Olá {{1}}, aqui é o {{2}} da {{3}}, tudo bem? Vi que se interessou pelo {{4}}, como posso
   te ajudar?". **Falha vista:** o {{2}} sai vazio ("aqui é o -").
2. **Anúncio da Meta:** o cliente manda o texto pronto "Acabei de ver o anúncio do <MODELO>
   e quero mais informações". A IA:
   - se apresenta (persona "**Adriana**, da Carro & Cia" numa das conversas);
   - confirma que o carro está no estoque e dá ano, versão, km, câmbio e preço;
   - destaca 2 ou 3 opcionais em seguida, com 1 emoji;
   - tenta mandar fotos (falhou: "WhatsApp recusou a mídia");
   - fecha com uma pergunta de escolha: "Quer os detalhes de valor/condição de pagamento ou
     prefere agendar uma visita para ver de perto?".
3. **Troca:** "pega meu carro na troca?" → "Com certeza, avaliamos sim". Depois pergunta o km,
   depois o estado (conservação e pneus), elogia e propõe avaliação física sem compromisso.
4. **Horário da loja:** sabe o dia da semana ("hoje é domingo e a loja está fechada";
   "sábado atendemos das 8h às 12h"). Oferece visita no próximo dia útil **ou videochamada**,
   e sugere horários concretos ("9h ou 10h").
5. **Endereço:** responde a cidade e o endereço completo da loja.
6. **Passagem ao vendedor:** quando o vendedor responde pelo CRM, a IA pausa sozinha e grava
   nota interna e histórico. O lead vai para o vendedor.

## Ficha do lead (Editar Lead) [obs]

- Botões: Abrir Conversa, **Iniciar conversa com IA**. "Origem: anúncio: <título do anúncio>".
- Campos: Nome\*, CPF, Telefone, Telefone secundário, Instagram; Canal de origem (33 opções:
  Meta Ads, WhatsApp Ads, Google Ads, OLX, Webmotors, iCarros, Mercado Livre, NaPista, Cliente
  de porta, Indicação, Site da loja, Ligação, Feirão etc.); Responsável; Temperatura.
- **Lead Score 0-100** com classe (A/B/C: "B: Potencial médio") e dica de ação ("Interesse
  demonstrado, falta avançar. Proponha visita ou simulação"). "O que formou essa nota", ex.:
  "Cliente mandou 7 mensagens +33", "Última mensagem do cliente há 3 dias +10".
  **Temperatura pela nota: até 30 frio, 31 a 50 morno, acima de 50 quente.** A nota sobe com
  mensagens, interesse e visita marcada, e cai sozinha com o tempo.
- Etapas: LEADS, EM CONTATO, AGENDAMENTOS, VISITAS, VENDAS, PERDIDOS.
- Veículo de interesse (marca, modelo, ano, valor); Criar simulação; data/hora do agendamento;
  data/hora da visita; **Status da IA** (Pausada, com quem e quando; IA inativa); Observações;
  Tags; Tarefas.
- **Histórico do atendimento**, com registros e quem fez: "Atendimento iniciado: lead recebido via
  WhatsApp (Conversador)"; "Lead transferido para X: distribuição automática, sem responsável
  há mais de 12 h (Sistema)"; "IA pausada porque X respondeu pelo CRM"; "Movido para <etapa>
  (etapa anterior)". Também tem "Registrar observação".

## Templates do WhatsApp aprovados na caixa do Skalo [obs]

Nomes e textos da loja, não de clientes:

- `templateac_105959`: boas-vindas de portal (nome, atendente, loja, veículo).
- `templateac_101432`: "Olá {{1}}! Está podendo falar?" (retomada).
- `templateac_083126`: "à vista, financiamento ou troca?"
- `templateac_083031`: "Excelente escolha! ... garantia e procedência."
- `templateac_105945`: apresentação do consultor ({{1}} cliente, {{2}} consultor).
- `templateac_095917`: aniversário.
- `pedro`, `kathy`, `cliente_`: passagem "A Adriana me passou seu atendimento".
  Todos MARKETING, pt_BR, aprovados **na conta do 9948-4285 (Skalo)**. Não valem para o
  número da Clara: precisam ser recriados e aprovados na conta CRM_IA.
