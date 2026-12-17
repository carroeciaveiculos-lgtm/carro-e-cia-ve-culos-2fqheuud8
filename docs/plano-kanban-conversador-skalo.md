# Plano: Kanban, Conversador e ficha do lead no estilo do Skalo

Criado em 09/12/2026, autorizado pela Adriana ("autorizo o Bloco 1"). Complementa
`plano-geracao-reversa-skalo.md` (blocos A–G, 07/12) e usa os achados de `skalo-achados-07-12.md`.

**Decisões da Adriana (09/12):**

- Tema: o operador escolhe entre claro e escuro pelo botão **sol/lua** (como no Skalo). Começa no claro.
- Escopo: Kanban, Conversador **e a ficha do lead**.
- Método: primeiro **popular** (todos os elementos do Skalo na tela, ligados aos dados reais; o que ainda
  não tem função aparece desligado, com a dica "Em breve"); depois **dar função** a cada item.

**Limite do estudo reverso:** o Skalo foi estudado em texto (estrutura, rótulos, regras). Não há capturas
de tela nem cores/tipografia exatas (`re-escalo-vendas/design/tokens.md`: "não capturado"). O layout copia a
**organização**; o visual segue as cores do site.

Legenda: ✅ feito na Fase 1 · 🟡 feito em parte · ⏳ desligado ("Em breve") · ❌ não feito.
**Nada abaixo foi testado logado no painel** (só `lint` e `build`); ela testa no `localhost:8080`.

## Fase 1 — layout populado (só front) — feita em 09/12/2026

### Tema

| Item | Estado |
|---|---|
| Botão sol/lua no canto superior direito (Kanban e Conversador), escolha guardada por navegador | ✅ `use-crm-theme.ts`, `TemaToggle.tsx` |
| Cores das telas do CRM respondendo ao tema (trocadas de fixas para semânticas + variantes `dark:`) | ✅ |
| A classe `dark` sai ao deixar a tela (não vaza para o resto do painel nem para o site público) | ✅ |

### Kanban ("Super Gestor de Leads")

| Item do Skalo | Estado |
|---|---|
| Título e "N leads no funil" | ✅ |
| Busca por nome, telefone ou e-mail | ✅ (e-mail acrescentado à busca do servidor) |
| Alternador Kanban / Lista | ✅ a Lista agora é **tabela** (`LeadsTabela.tsx`) |
| Filtros (tipo, vendedor, canal, temperatura, ocultar perdidos) | ✅ com contador e "Limpar filtros" |
| Focar pipeline (tela cheia, Esc sai) | ✅ |
| Atualizar | ✅ recarrega sem trocar a tela por "Carregando" |
| Novo Lead e "+" por coluna | ✅ abre o formulário já na etapa da coluna (`statusInicial`) |
| Coluna "Sem etapa" | ✅ só aparece se houver lead sem etapa válida |
| "Carregar mais" por coluna (30 por vez) | ✅ |
| Gerenciar Tags | ✅ no ar em 09/12 (PR #93; tabelas `tags`/`lead_tags`, migration `20261209140038`) |
| Selecionar (lote) | 🟡 código pronto em 09/12 (etapa, responsável, tag; **sem** Fechado/Perdido); **sem teste logado** |
| Importar | ✅ 17/12 (CSV, modelo = exportação de Relatórios → Leads; source importacao_planilha, Clara desligada) |
| Tags no card | ✅ no ar (PR #93) |
| "Nova mensagem" no card e na Lista | 🟡 código pronto em 09/12 (`lead-nao-lida.ts`); sem teste logado |
| Tags na Lista | 🟡 código pronto em 09/12; sem teste logado |

### Conversador

| Item do Skalo | Estado |
|---|---|
| Título "Conversas" e contador de não lidas | ✅ |
| Abas Atendendo / VENDA.IA (com contagem pós-filtros) | ✅ |
| Filtros: vendedor, etapa, ocultar perdidas, "Minhas" | ✅ valem nas duas abas |
| Busca (nome, telefone, veículo e **última mensagem**) | 🟡 busca no texto de **toda** a conversa fica para a Fase 3 |
| Atualizar | ✅ |
| Ver templates | 🟡 código pronto em 09/12 (só leitura); sem teste logado |
| Tags nas conversas | 🟡 código pronto em 09/12; sem teste logado |
| Iniciar nova conversa | ✅ 16/12/2026: procura o número (com e sem o 9, função `lead_ativo_por_telefone`) e cria o lead; não manda mensagem (1ª sai por template) |
| Vendedor, etapa e canal em cada linha | ✅ |
| "Carregar mais" (50 por vez) | ✅ |
| Cabeçalho: nome, canal, etapa, telefone | ✅ |
| "IA ativa" / "IA pausada **por quem** em data e hora" | ✅ lê o último evento de IA em `lead_eventos` |
| Cartão do anúncio da Meta (título, texto, "Ver anúncio") | ✅ usa `anuncio_titulo/texto` (08/12) |
| Resumo com IA | ✅ já existia |
| Menu: abrir no pipeline, detalhes, template, pausar/ativar IA, abrir no WhatsApp | ✅ ("Ligar pelo WhatsApp" do Skalo não existe via link; chamei de "Abrir no WhatsApp") |
| Excluir conversa | 🟡 decisão da Adriana (09/12): **arquivar**, não apagar. Código pronto (coluna `conversa_arquivada_em`, migration `20261209161857`; "Arquivar/Restaurar" no menu ⋮ e filtro "Ver arquivadas"); sem teste na tela |
| Janela de 24 h (a caixa de texto some; ficam "Enviar Template" e "Nota interna") | ✅ conta a partir da última mensagem do **cliente** |
| Marcas internas da Clara (`midia_enviada:`) escondidas da conversa | ✅ |
| Treinador Comercial | ❌ no Skalo estava desabilitado; não se sabe o que faz |

### Ficha do lead

| Item do Skalo | Estado |
|---|---|
| Abrir Conversa | ✅ |
| Iniciar conversa com IA | ⏳ |
| Origem: anúncio | ✅ |
| Nome, CPF (com máscara), telefone, e-mail | ✅ salvam ao sair do campo |
| Telefone secundário, Instagram | 🟡 colunas criadas e campos ligados em 09/12 (migration `20261209150918`); gravar/ler testado no banco com o lead de teste; sem teste na tela |
| Canal de origem (lista) | 🟡 16 opções da loja; o Skalo tem 33 |
| Etapa (lista; "Perdido" pede o motivo) | ✅ |
| Responsável | ✅ |
| Temperatura pela nota | ✅ só leitura (a nota define) |
| Status da IA com "por quem e quando" | ✅ |
| "O que formou essa nota" | ✅ |
| Agendamento e visita | ✅ lê `agendamentos_visita` |
| Observações | ✅ |
| Tags | ⏳ |
| Tarefas | 🟡 lista os retornos já agendados (`followups`); criar fica na conversa |
| Histórico do atendimento | ✅ já existia |

## Fase 2 — banco (cada migration pede "autorizo" separado)

1. `tags` e `lead_tags` (com RLS na mesma migration).
2. `atendimento_config` (uma linha, valores iniciais iguais aos do Skalo — ver tabela do A4 no plano de 07/12).
3. Colunas em `leads`: `telefone_secundario`, `instagram`, `ai_desligada_por`.

## Fase 3 — dar função ao que ficou desligado

**16/12/2026 feitos:** chave global Parar/Liberar IA (`clara_controle`), Iniciar nova conversa, retorno (follow-up) com aviso real. **17/12:** Importar (planilha CSV, src/lib/planilha-leads.ts).

Tags (criar/aplicar/filtrar), Selecionar em lote, Importar, Telefone secundário e Instagram, contador de
conversas e não lidas por lead, busca no texto de toda a conversa (no servidor), "Iniciar com IA",
"Ver templates", "Iniciar nova conversa", Excluir conversa (com confirmação), chave global Parar/Liberar IA.
Cada item testado em **modo de ensaio**, sem mensagem a cliente real.

## Fase 4 — fechamento

Teste logado no painel, artigos da Central de Ajuda, `MEMORY_WORK.MD`, `PROXIMA_SESSAO.md`, PR.

## Regras mantidas

Sem push nem merge sem pedido; sem mexer em `ai_prompts_config`, `clara-retomada-cron`, credenciais ou
dados de produção; sem mensagem a cliente real nos testes; nada de dado de cliente em documento.

## Becos sem saída / cuidados

- Formatar só os arquivos tocados (`bun run format` reescreve o repositório inteiro).
- Os arquivos do projeto usam CRLF; ao editar por script, preservar o fim de linha.
- A temperatura é recalculada pela nota a cada mensagem: editar à mão não dura (por isso é só leitura).
