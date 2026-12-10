# Atribuição de leads por cargo — plano (10/12/2026)

**Estado: só plano, nada construído.** Levantamento feito no banco e no código em 10/12/2026
(verificado). Cada fase abaixo pede um "autorizo" próprio da Adriana antes de ser executada.

## Decisões da Adriana (10/12/2026)

1. **Quem vê todos os leads e atribui:** `admin_master` e `gerente`.
2. **Operador:** vê **somente os leads atribuídos a ele**. Lead **sem dono não aparece** para o operador.
3. **Lead novo de portal:** nasce **sem dono**; o gerente (ou o admin) atribui. **Sem rodízio automático.**
4. **Quem pode receber lead:** o gerente e o admin podem atribuir a **qualquer outro colaborador**
   (operador, gerente ou admin).

## Cargos hoje (campo `usuarios.nivel`, verificado em 10/12/2026)

| Nível | Cadastrados | Ativos |
|---|---|---|
| `admin_master` | 2 | 2 |
| `gerente` | 2 | 2 |
| `operador` | 4 | 2 |
| `bloqueado` | 1 | 0 |

O campo `usuarios.role` é separado (vendedor 6, admin 1, admin_master 1, operador 1) e **não** decide
permissão. Quem decide é o `nivel`, pela função do banco `usuario_tem_nivel(text[])`, que já existe e já é
usada nas políticas da tabela `usuarios`.

## O que já existe

- `leads.responsavel_id` (uuid). Em 10/12/2026: 863 dos 1.123 leads têm dono, 260 não.
- Seletor de responsável na ficha do lead (`FichaLeadSecoes.tsx`), atribuição em lote
  (`BarraSelecao.tsx`) e filtro por vendedor (`Leads.tsx`).
- Artigo da Central de Ajuda "Definir o vendedor responsável de um lead".
- Outras tabelas com dono: `followups.responsavel_id`, `veiculos.responsavel_id`, `crm_conversas.vendedor_id`.

## O que falta

1. **Regra no banco.** Política atual de `leads`: `allow_auth_all_leads` = `true` (qualquer usuário logado vê
   e altera tudo). Esconder botão na tela não protege nada; a regra precisa estar no banco.
2. **Histórico.** Não há registro de quem atribuiu o quê, nem aviso ao colaborador que recebe.
3. **Visão do operador** restrita aos leads dele.
4. **Lead novo de portal sem dono** precisa de um lugar visível para o gerente atribuir (fila "Sem dono").

## Fases

**Fase 1 — Banco (migration; "autorizo" separado, com backup e plano de volta).**
- `SELECT` em `leads`: `admin_master` e `gerente` veem tudo; `operador` vê só `responsavel_id = auth.uid()`.
- Mudança de `responsavel_id`: só `admin_master` e `gerente`. Garantir com gatilho (`BEFORE UPDATE`), não só política.
- Nova tabela `lead_atribuicoes` (lead, de, para, por, quando) com RLS na mesma migration.
- Aviso ao colaborador que recebe o lead (reaproveitar o mecanismo de notificação existente).
- **Antes de apertar as políticas anônimas, auditar o que do site depende delas** (ver "Segurança").
- As Edge Functions usam a chave de serviço e **não** são afetadas pelas políticas de linha. Leitor de
  portais, Clara e webhooks continuam gravando leads.

**Fase 2 — Tela.**
- Botão "Atribuir" só para `admin_master`/`gerente`; seletor some para operador.
- Fila "Sem dono" para gerente/admin. Visão "Minha fila" para operador.
- Conversador (`/admin/conversas`) segue a mesma regra: operador só abre conversa de lead dele.
- Revisar relatórios (`RelatorioLeads`) e o Kanban para respeitar a visão por nível.

**Fase 3 — Teste e manual.**
- Um usuário de teste por nível (criado pela API de administração do Auth, **nunca** com senha em migration).
- Conferir: operador não vê lead sem dono nem de outro; gerente atribui a gerente/admin/operador;
  operador não consegue trocar `responsavel_id` nem chamando o banco direto.
- Artigo novo na Central de Ajuda ("Atribuir leads a um colaborador") e ajuste do artigo existente.

## Riscos e cuidados

- Operador hoje usa a tela de Leads normalmente. Ao restringir, os leads sem dono (260) ficam invisíveis
  para ele até serem atribuídos: **atribuir esses 260 antes de ligar a regra**, ou o operador vê tela vazia.
- Lead que a Clara está atendendo e que não tem dono: a conversa continua (função de serviço), mas nenhum
  operador a enxerga até atribuir.
- Conferir `ConversationPanel.tsx` linha do `responsavel_id: user?.id` (marca o usuário que age como dono):
  com a nova regra isso pode virar atribuição indevida; decidir se continua.

## Segurança — achados a auditar (verificado nas políticas em 10/12/2026; exploração não testada)

- `allow_anon_update_leads`: `USING true / WITH CHECK true` — quem tem a chave pública do site poderia
  editar qualquer lead.
- `allow_anon_insert_leads` (`true`) é esperado (formulários do site), mas conferir se aceita campos como
  `responsavel_id` e `status`.
- `allow_anon_select_usuarios` (`ativo = true`) — leitura anônima de usuários ativos (inclui e-mail).
- Antes de tirar qualquer uma, listar quais telas/funções do site fazem `UPDATE`/`SELECT` anônimo, para não
  quebrar formulário.

## Pendente de confirmação da Adriana

- Quando ligar a regra, atribuir primeiro os 260 leads sem dono? A quem?
- Atribuição em lote (já existe) vale também só para gerente/admin? (Proposta: sim.)
