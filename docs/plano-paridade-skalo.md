# Plano de paridade com a Skalo Vendas

Criado em 07/12/2026, autorizado pela Adriana ("autorizo a Fase 1 e salvar o plano").

**Objetivo:** a equipe continuar trabalhando os leads no CRM do site, sem perder nenhum, enquanto a
Skalo Vendas é cancelada e até a Nina (`C:\Projeto\CRM Carro e Cia - Nina`) ficar pronta.

**Continuação (07/12/2026):**

- O plano completo, com a geração reversa do atendimento do Skalo no CRM do site, está em
  `docs/plano-geracao-reversa-skalo.md`.
- O que foi visto no Skalo está em `docs/skalo-achados-07-12.md`.

## 1. Situação verificada (07/12/2026)

### Leads nos últimos 30 dias (desde 07/11)

Fonte: tela Histórico de Leads da Skalo, contagem por origem, só leitura. A soma bate com o total
da tela (943). No site, a fonte é a tabela `leads`.

| Origem                                              | Skalo           | Site   |
| --------------------------------------------------- | --------------- | ------ |
| Anúncios da Meta (`meta_ads`, conversa no WhatsApp) | 128             | 0      |
| NaPista                                             | 51              | 0      |
| Webmotors (último em 28/11)                         | 27              | 0      |
| WhatsApp direto                                     | 24              | 21     |
| Mercado Livre                                       | 5               | 0      |
| OLX                                                 | 0 (nunca houve) | 0      |
| Outros (Instagram, formulário do site)              | 0               | 2      |
| **Total**                                           | **235**         | **23** |

### Como a Skalo recebe os leads

Fontes: manual da Skalo, a documentação da API dela (`/api-docs`) e as telas de Integrações.

- **Portais (NaPista, Webmotors, OLX):** a Skalo lê por IMAP caixas de e-mail **da loja**. A Nina
  lê as mesmas caixas (tabela `portal_caixas` da Nina), só em modo leitura.
- **Conversas (anúncios da Meta e WhatsApp):**
  - chegam numa caixa do Chatwoot da Skalo (Account 226, caixa "Venda.IA #467");
  - as credenciais dessa caixa são gerenciadas pelo suporte da Skalo;
  - o número e o provedor não aparecem na nossa conta.
- **A IA da Skalo** é um fluxo do n8n fora do CRM. Ele consulta a API da Skalo:
  - `ai-status` antes de cada resposta;
  - `products` para o estoque;
  - `appointments` e `simulations` para visita e simulação.

  A tela "Configurações da IA" da nossa conta está vazia. **Inferido:** o prompt é mantido pela
  Skalo.

- **Formulários da Meta (Lead Ads):** não estão configurados na Skalo. Chegam ao site pelo repasse
  da Nina.

### Comparação do atendimento (código do site em 07/12)

- **A Clara já tem:**
  - estoque e fotos;
  - agendar visita;
  - temperatura e etapa do funil;
  - pausa e retomada;
  - follow-up com modelo da Meta;
  - áudio;
  - passagem para humano e para parceiros;
  - lembrete de visita e "faltou à visita".
- **Falta no site:**
  - entrada dos portais;
  - boas-vindas automáticas para lead de portal;
  - rodízio entre vendedores;
  - resumo da conversa com IA;
  - tags;
  - a Clara registrar a simulação.

## 2. Fases

### Fase 0 — Adriana (não depende de código)

- [ ] **Não cancelar a Skalo** antes da Fase 4.
- [ ] Pedir ao suporte da Skalo:
  - o e-mail das caixas IMAP;
  - o número e o provedor da caixa #467;
  - o prompt da IA;
  - a exportação dos 943 leads.
- [ ] **Anúncios da Meta:** trocar o WhatsApp de destino dos anúncios para o número da Clara
      (`5534997384177`). É na conta `515820120462587`, que o Claude não mexe sem pedido explícito.

### Fase 1 — nenhum lead perdido (autorizada em 07/12/2026)

Código na branch `feat/leads-portais-fase1`:

| Item                         | O que faz                                                                                                                                                             |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_shared/lead-portal.ts`     | Entrada única dos leads de portal. Trava por chave (`portal_leads_recebidos`) e por telefone/e-mail. Não manda mensagem ao cliente.                                   |
| `_shared/portais-email.ts`   | Reconhece o portal pelo remetente e extrai nome, telefone, e-mail e veículo. Adaptado da Nina.                                                                        |
| `portais-email-leads` (nova) | Lê as caixas por IMAP só em modo leitura, olha as últimas 6 h e cria os leads.                                                                                        |
| `napista-leads-sync` (nova)  | Lê a API do NaPista, só leads das últimas 6 h. O histórico não é importado.                                                                                           |
| `ml-webhook` (reescrita)     | Tira a exigência de `x-signature`, que recusava tudo. Valida o app e a conta. Trata `vis_leads` (lead de veículo) e `questions` (pergunta no anúncio). Não grava CPF. |
| `aviso-lead-novo` e Kanban   | Mostram os nomes dos portais (NaPista, Webmotors, OLX, Mercado Livre).                                                                                                |
| Migrations                   | `20261207150000_portal_leads_recebidos.sql` (tabela) e `20261207150100_cron_leads_portais.sql` (rotinas a cada 5 min). **Cada uma pede autorização separada.**        |

**Ordem de execução segura:**

1. Aplicar a tabela.
2. Fazer o merge e o deploy das functions.
3. A Adriana cadastra os segredos das caixas: `PORTAIS_IMAP_CAIXAS` e a senha.
4. Testar em ensaio (`{"dry_run":true}`).
5. Aplicar as rotinas automáticas.
6. Recuperar o lead do Mercado Livre de 29/11 (gravação de dado, pedido separado).

**Decidido em 07/12/2026 (Adriana):** o aviso de lead novo, o resumo diário e o aviso de agendamento
continuam indo para o número que o Pedro atendia (`5534997150409`), porque o aparelho é da loja. A pessoa
contratada para a vaga passa a atender nele. Nada muda no código.

### Fase 2 — a Clara atende os portais como a Skalo

- Modelo de boas-vindas aprovado na Meta, com o prompt de leads de portais que a Adriana vai
  enviar.
- Rodízio de leads entre vendedores, com aviso ao vendedor da vez.

### Fase 3 — conforto da equipe (avaliar se fica para a Nina)

Resumo da conversa com IA, tags, a Clara registrar a simulação e importar o histórico da Skalo.

### Fase 4 — conferir e cortar

Comparar por 2 a 3 dias a contagem por origem, Skalo contra site. Só cancelar a Skalo quando cada
origem tiver pelo menos 1 lead real chegando no site.

## 3. Becos sem saída e cuidados

- **Assinatura no webhook do Mercado Livre:** o ML não manda `x-signature` nas notificações
  (verificado em `missed_feeds`, 05/12/2026). Não voltar a exigir.
- **A lista de avisos perdidos do ML (`missed_feeds`) dura poucos dias.** O lead de veículo de 29/11
  saiu dela, mas ainda pode ser lido direto em `/vis/leads/<id>`.
- **API de leads da Webmotors:** exige um `client_id` próprio (401 nos dois endereços sem ele). A
  credencial precisa ser pedida à Webmotors. Até lá, a Webmotors entra só por e-mail.
- **Não marcar e-mail como lido** nas caixas dos portais: a Skalo e a Nina leem as mesmas caixas
  na transição.
