# Plano: geração reversa do atendimento do Skalo no CRM do site

Criado em 07/12/2026 a pedido da Adriana. Escopo escolhido: o **núcleo do atendimento**
(Conversador, Gestor de Leads, ficha do lead, Avisos e painel da IA, configurações de
atendimento e agendamento), construído **no CRM do site** (`/admin`), com a Clara recebendo
os leads como a IA do Skalo recebe hoje.

Fontes:

- Estudo de 02/12 (`CRM Carro e Cia - Nina/docs/escalo-vendas/re-escalo-vendas`).
- Leitura de 07/12 no Skalo, só leitura (`skalo-achados-07-12.md`).
- Leitura do código do site em 07/12, feita por um agente e conferida por amostragem.

Legenda: ✅ já existe · 🟡 existe em parte · ❌ falta. **[A]** = precisa de autorização separada
(migration, dados, push, prompt da Clara, Meta).

---

## 1. Comparação: Skalo × site, item a item

| #   | Skalo (verificado em 07/12)                                                     | Site hoje (código em 07/12)                                              |
| --- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Conversador com abas Atendendo / VENDA.IA                                       | ✅ abas "Atendendo" e "Clara (IA)"                                       |
| 2   | Filtros: vendedor, etapa, ocultar perdidas, "Minhas"                            | ❌                                                                       |
| 3   | Busca por nome, telefone, veículo **e texto da conversa**                       | 🟡 sem o texto da conversa                                               |
| 4   | Contador de não lidas                                                           | 🟡 só um ponto azul                                                      |
| 5   | Cartão do anúncio da Meta (título, texto, "Ver anúncio")                        | 🟡 só a miniatura                                                        |
| 6   | "IA pausada por <vendedor> em <data>"                                           | 🟡 sem o "por quem" e sem a hora na tela                                 |
| 7   | Janela de 24 h: some a caixa de texto, ficam "Enviar Template" e "Nota interna" | ❌ só mostra o erro depois de falhar                                     |
| 8   | Resumo com IA                                                                   | ❌ (a coluna `ai_summary` existe, mas ninguém escreve nela)              |
| 9   | Menu: abrir no pipeline, detalhes, template, ligar pelo WhatsApp, excluir       | 🟡 falta o link para o Kanban e "nova conversa"                          |
| 10  | Falha de envio na bolha                                                         | ✅                                                                       |
| 11  | Notas internas                                                                  | ✅ (mas as marcas internas da Clara aparecem como nota amarela)          |
| 12  | Kanban com 6 etapas, arrastar, valor por coluna                                 | ✅                                                                       |
| 13  | Card com score e conversas em aberto                                            | 🟡 falta score e contador de conversas                                   |
| 14  | Ficha: CPF, 2º telefone, Instagram, canal (33 opções), etapa                    | 🟡 CPF existe no banco e não aparece; canal é texto livre                |
| 15  | Lead Score 0-100 com "o que formou a nota" e temperatura pela nota              | 🟡 `ai_score` existe, mas não define a temperatura e não mostra o motivo |
| 16  | Datas de agendamento e de visita na ficha                                       | 🟡 estão em outra tabela; não aparecem na ficha                          |
| 17  | Observações, Tags, Tarefas                                                      | 🟡 tarefas (`followups`) sem tela; sem tags                              |
| 18  | Histórico do atendimento (quem, quando, etapa anterior)                         | ❌ não há tabela de eventos                                              |
| 19  | "Iniciar conversa com IA" na ficha                                              | 🟡 existe para lead de site/formulário (`init_conversation`)             |
| 20  | Botão global Parar/Liberar IA                                                   | ❌                                                                       |
| 21  | Painel Venda.IA (leads, visitas, simulações, financiamento)                     | ❌                                                                       |
| 22  | Avisos da IA à equipe                                                           | ✅ sino + WhatsApp + e-mail                                              |
| 23  | Cria o lead na 1ª mensagem                                                      | ✅ (origem `facebook_ads`/`instagram_ads`)                               |
| 24  | Anúncio novo de lead que já existe: registra a nova origem                      | ❌ o anúncio é ignorado se o lead já existe                              |
| 25  | Pausa a IA quando o vendedor responde                                           | 🟡 só quando responde pelo CRM; sem nota e sem histórico                 |
| 26  | Retomada da IA (Skalo: **desligada**; só retoma por anúncio novo)               | 🟡 a Clara retoma depois de 2 h sem vendedor; **regra diferente**        |
| 27  | Resgate: lead sem responsável há 12 h vai para um vendedor                      | ❌                                                                       |
| 28  | Round-robin (Skalo: **desligado**, modo manual)                                 | ❌ (fica igual ao Skalo hoje)                                            |
| 29  | Devolver perdido para LEADS quando o cliente volta (Skalo: **desligado**)       | ❌ (fica igual)                                                          |
| 30  | Lembrete de agendamento (Skalo: **ligado**)                                     | ✅ lembrete de 1 a 3 h antes                                             |
| 31  | Confirmar visitas do dia (Skalo: **desligado**)                                 | ❌ (fica igual)                                                          |
| 32  | Visita realizada move para VISITAS e nunca recua                                | 🟡 só pelo botão "Cliente chegou"                                        |
| 33  | Boas-vindas por template para lead de portal                                    | ❌                                                                       |
| 34  | Treinador Comercial                                                             | ❓ estava desabilitado; não deu para ver o que faz                       |

## 2. Roteiro de atendimento que a Clara precisa seguir (visto no Skalo)

Comportamento observado em 5 conversas. É amostra pequena, **não é o prompt do Skalo**: o prompt
deles não aparece na nossa conta.

1. **Lead de portal:** template de boas-vindas com o nome do cliente, o nome da atendente, a loja e o
   veículo. O Skalo erra o nome da atendente ("aqui é o -"); o nosso precisa sair certo.
2. **Anúncio da Meta:** o cliente chega com "Acabei de ver o anúncio do <MODELO>…". A atendente:
   - se apresenta;
   - confirma que o carro está disponível;
   - dá ano/versão, km, câmbio e preço;
   - cita 2 ou 3 opcionais em seguida;
   - manda as fotos;
   - fecha com uma escolha: "detalhes de valor/pagamento ou agendar uma visita?".
3. **Troca:** aceita avaliar. Pergunta km, depois conservação e pneus. Propõe uma avaliação
   física rápida e sem compromisso.
4. **Horário:** sabe o dia e o horário da loja. Fora do horário, oferece o próximo dia útil ou uma
   videochamada, sempre sugerindo 2 horários concretos.
5. **Endereço:** cidade e endereço completo quando perguntam.
6. **Forma de pagamento:** à vista, financiamento ou troca (há um template só para isso).
7. **Passagem ao vendedor:** quando o vendedor responde, a IA para. O vendedor pode se apresentar
   com o template "A Adriana me passou seu atendimento…".

A Clara já faz boa parte disso (estoque, fotos, agendar, troca em texto livre, horário no prompt).
A diferença está nos detalhes, conferidos no Bloco D.

---

## 3. Etapas, uma por vez

Cada etapa termina com: `bun run lint` + `bun run build`, teste no `localhost:8080`, artigo da
Central de Ajuda (quando mexe no painel) e `MEMORY_WORK.MD` em dia.

### Bloco 0 — Antes de começar (Adriana)

- 0.1 Enviar as **regras do prompt** da Clara para leads (já combinado).
- 0.2 Decidir o **nome que a Clara usa** com o cliente. No Skalo, a IA se apresenta como "Adriana".
- 0.3 Os **anúncios da Meta** (rascunho [CLARA] PICAPE pronto): autorizar os 4 restantes, publicar e
  pausar os antigos. Até isso acontecer, os leads de anúncio continuam no Skalo.
- 0.4 **Não cancelar o Skalo** antes do Bloco F.

### Bloco A — Banco de dados (cada migration **[A]**)

- **A1** Tabela `lead_eventos`:
  - campos: lead, tipo, descrição, valor anterior, valor novo, quem fez (usuário ou "Sistema"), quando;
  - RLS;
  - gatilhos que registram mudança de etapa, de responsável e da chave da IA.
- **A2** Colunas novas em `leads`:
  - `telefone_secundario`, `instagram`, `ai_desligada_por` (usuário);
  - `anuncio_titulo`, `anuncio_texto`, `anuncio_url`, `anuncio_id`;
  - `score_detalhe` (o "o que formou a nota").
- **A3** Tags: tabelas `tags` e `lead_tags`, com RLS.
- **A4** Configurações do atendimento: tabela de uma linha `atendimento_config`, com os valores
  iniciais **iguais aos do Skalo hoje**:

  | Chave                    | Valor inicial |
  | ------------------------ | ------------- |
  | IA global                | ligada        |
  | Retomada automática      | desligada     |
  | Retomar por anúncio novo | ligada        |
  | Round-robin              | manual        |
  | Resgate em 12 h          | ligado        |
  | Devolver perdido         | desligado     |
  | Lembrete de agendamento  | ligado        |
  | Confirmação diária       | desligada     |

- **A5** Função do Lead Score: nota de 0 a 100 com detalhe, temperatura pela nota (até 30 frio,
  de 31 a 50 morno, acima de 50 quente) e queda diária.

### Bloco B — Recepção dos leads (Edge Functions; o deploy vem com o merge)

- **B1** `receive-leads`:
  - guardar o anúncio completo (título, texto, link, id);
  - **também quando o lead já existe**;
  - registrar o evento "Atendimento iniciado / Lead recebido via WhatsApp".
- **B2** Anúncio novo de lead que já existe: registrar a origem e **retomar a Clara**, como a chave
  "retomar por anúncio novo" do Skalo.
- **B3** Pausa da IA:
  - gravar quem pausou;
  - nota interna "IA desativada para consultor assumir";
  - evento no histórico.
  - Pausar quando o vendedor responde **pelo celular**: depende de o número estar no modo que
    devolve essas mensagens (inferido; verificar antes de prometer).
- **B4** Retomada:
  - passar a valer o que está em `atendimento_config`;
  - hoje a Clara retoma depois de 2 h e o Skalo não retoma;
  - **decisão da Adriana** sobre qual regra fica.
- **B5** Resgate em 12 h:
  - rotina que dá um vendedor ao lead sem responsável;
  - em rodízio entre os vendedores ativos;
  - registra o evento "Sistema (auto-atribuição 12 h)" e avisa o vendedor.
- **B6** Chave global Parar/Liberar IA, respeitada pela `ai-sdr`, pelas rotinas de retomada e
  follow-up e pela saudação.
- **B7** Lead Score:
  - recalcular a cada mensagem (já recalcula), agora gravando a temperatura e o detalhe;
  - rotina diária que baixa a nota de quem esfriou.
- **B8** Resumo com IA: function que lê a conversa e grava `ai_summary`, chamada pelo botão.
- **B9** Visita realizada move o lead para "visita" e nunca recua.
- **B10** Boas-vindas de portal por template (depende do E1). Ligada à entrada única
  `lead-portal.ts`, com trava para não repetir.

### Bloco C — Telas do painel

- **C1** Conversas: lista
  - filtros vendedor, etapa, "ocultar perdidas" e "Minhas";
  - busca no texto da conversa;
  - contador de não lidas.
- **C2** Conversas: conversa
  - cartão completo do anúncio;
  - "IA pausada por X em data/hora";
  - **janela de 24 h**: trocar a caixa de texto por "Enviar Template" e "Nota interna";
  - botão "Resumo com IA";
  - menu com abrir no pipeline, detalhes, ligar pelo WhatsApp e nova conversa;
  - esconder as marcas internas da Clara (`midia_enviada:...`).
- **C3** Kanban: score numérico e contador de conversas em aberto no card.
- **C4** Ficha do lead:
  - CPF, 2º telefone, Instagram;
  - canal com lista de opções;
  - etapa em lista;
  - score com o detalhe;
  - datas de agendamento e de visita;
  - observações, tags, tarefas (`followups`);
  - **histórico do atendimento**;
  - botão "Iniciar conversa com IA".
- **C5** Painel Venda.IA:
  - cartões de leads hoje, leads no período, visitas, simulações, com financiamento;
  - gráfico diário;
  - chave global Parar/Liberar IA.
- **C6** Tela "Configurações do atendimento" com as chaves do A4.
- **C7** Avisos da IA: página com a lista das notificações (o sino já existe).

### Bloco D — A Clara recepcionando como o Skalo (prompt **[A]**, com o "autorizo" de cada mudança)

- **D1** Ler o prompt vivo (`ai_prompts_config`, slug `sdr_whatsapp`). Só leitura.
- **D2** Comparar com o roteiro da seção 2 e com as regras da Adriana (0.1). Propor o texto,
  mostrando antes → depois.
- **D3** Código: passar à Clara o **texto do anúncio** (não só o modelo). Assim ela responde
  sobre o carro certo.
- **D4** Fotos: quando a Meta recusar a foto, mandar o link do veículo no site no lugar.
- **D5** Troca: gravar km e estado em campos separados, além do texto livre.
- **D6** Simulação: a Clara registrar a simulação (tabela `simulacoes`).
- **D7** Teste em modo de ensaio: roteiro de 10 conversas simuladas (anúncio, portal, troca,
  domingo, endereço, passagem ao vendedor) **sem mandar nada a cliente real**.

### Bloco E — Templates no número da Clara (conta CRM_IA, aprovação da Meta) **[A]**

- **E1** Boas-vindas de portal: "Olá {{1}}, aqui é a {{2}} da Carro & Cia… {{3}}…", com o nome
  da atendente preenchido.
- **E2** Retomada: "Olá {{1}}! Está podendo falar?"
- **E3** Apresentação e passagem ao vendedor (consultor nomeado).
- **E4** "À vista, financiamento ou troca?"
- Os templates do Skalo estão na conta do 9948-4285. Não valem para a Clara.

### Bloco F — Corte

- **F1** Publicar os anúncios [CLARA] e pausar os antigos **[A]**.
- **F2** Durante 2 a 3 dias, contar os leads por origem, Skalo contra site.
- **F3** Treinar a equipe nas telas novas. Artigos da Central de Ajuda conferidos.
- **F4** A Adriana cancela o Skalo.

---

## 4. Ordem sugerida e por quê

1. **A1 e A2**: sem o histórico e sem os campos do anúncio, nada do resto fica rastreável.
2. **B1 a B3, depois C2**: a recepção e a tela onde a equipe trabalha.
3. **A4, B6 e C6**: a chave global e as configurações dão controle antes de mudar regras.
4. **A5, B7 e C3/C4**: score e ficha.
5. **B5**: resgate em 12 h.
6. **D e E**, em paralelo com a aprovação dos templates, que leva dias na Meta.
7. **C1, C5, C7, B8 a B10**.
8. **F**.

## 5. O que não deu para ver (fica como pergunta)

- **Treinador Comercial:** estava desabilitado nas conversas abertas. Não sei o que faz.
- **Avisos da IA:** não abri a tela, porque abrir marca os avisos como lidos para a equipe.
- **Prompt da IA do Skalo:** não aparece na conta. O roteiro da seção 2 é observação de 5
  conversas, não o texto deles.
- **Pausa pelo celular:** depende de a Meta devolver as mensagens enviadas pelo aparelho
  (inferido, a verificar).

---

## 6. Bloco G — Importar os dados do Skalo (pedido da Adriana em 07/12/2026) **[A]**

Mexe em dados de clientes: **cada passo que grava no banco pede autorização separada**, com
backup antes. Os arquivos exportados **nunca entram no repositório** (ele é público). Ficam numa
pasta temporária fora do projeto e são apagados depois da importação.

### G0. De onde vêm os dados

| Fonte                                                                                     | Traz                              | Conversas? | Observação                                                                                                               |
| ----------------------------------------------------------------------------------------- | --------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Suporte da Skalo:** exportação completa (já pedida na Fase 0)                           | Leads e, se eles derem, conversas | Talvez     | Caminho limpo. O dado é da loja; pedir por escrito, com todos os campos                                                  |
| Exportações das telas (Segmentação CSV, Funil Excel, Agendamentos, Simulações)            | Leads, agendamentos, simulações   | **Não**    | Cada download pede o seu OK (nome, origem e tamanho do arquivo)                                                          |
| Leitura automática pelo navegador (a tela do Conversador busca as mensagens de cada lead) | Conversas                         | Sim        | Depende dos termos de uso da Skalo (Q-001, em aberto). Risco de marcar conversa como lida. **Só com decisão da Adriana** |

### G1. Conferir antes de importar (só leitura)

- Contar os leads do Skalo por etapa e por origem e anotar. **Conferir a contradição no
  `plano-paridade-skalo.md`:** diz "943" como total da tela, mas a tabela de 30 dias soma 235.
- Contar quantos já existem no site, pelo telefone com e sem o 55.

### G2. Mapa de/para (sem gravar nada)

- **Etapas:** LEADS→novo, EM CONTATO→em_contato, AGENDAMENTOS→agendamento, VISITAS→visita,
  VENDAS→fechado, PERDIDOS→perdido (com o motivo de perda).
- **Canal:** as 33 opções do Skalo para a `origem` do site (Meta Ads→facebook_ads etc.).
- **Responsável:** nome do vendedor no Skalo para `usuarios.id`. Quem não existir fica sem
  responsável.
- **Mensagens:** cliente→`client`, IA→`bot`, vendedor→`human`, nota→`internal_note`, com a data
  original.
- **CPF:** importar só se a Adriana decidir. A regra atual é não guardar CPF que não seja preciso.

### G3. Ensaio

- Tabela de passagem (`importacao_skalo`, migration **[A]**), sem tocar em `leads`.
- Relatório: quantos são novos, quantos já existem (e o que mudaria em cada um), quantos têm erro.

### G4. Importação de verdade **[A]**

- Backup de `leads` e `conversation_history` antes.
- Lead que já existe no site: **não sobrescrever**; só completar campos vazios e anotar
  "importado do Skalo" no histórico.
- Lead novo: criar com a etapa e o responsável do Skalo. **A Clara fica DESLIGADA** nos
  importados, para nenhum cliente receber mensagem por causa da importação.
- Nenhum aviso de "lead novo" dispara para a equipe: desligar ou filtrar o gatilho
  `aviso-lead-novo` durante a carga.

### G5. Conferência

- Contagem por etapa e por origem, Skalo contra site.
- 5 leads conferidos à mão na tela.
- Plano de volta: os importados ficam marcados (`source = 'skalo_import'`) e podem ser removidos
  juntos.

## 7. Decisões da Adriana (07/12/2026)

- **G0:** opção (c). Começar pelos CSVs das telas (downloads autorizados). As conversas vêm depois.
- **CPF:** importar o CPF e **todos** os campos do lead (nome, telefone, origem etc.).
- **Nome da atendente:** a Clara se apresenta ao cliente como **"Adriana"**, como no Skalo. Muda o
  prompt (`ai_prompts_config`): a mudança do texto ainda pede o "autorizo" específico.
- **Regras de atendimento seguem o padrão do Skalo.** Valores do A4 confirmados:
  - retomada automática da IA desligada;
  - retomar só quando o cliente volta por um anúncio novo;
  - round-robin manual;
  - resgate do lead sem responsável em 12 h ligado;
  - devolver perdido desligado;
  - lembrete de agendamento ligado;
  - confirmação diária desligada.

  Com isso, a retomada de 2 h da Clara (`clara-retomada-cron`) precisa ser desligada ou ajustada
  no B4.
