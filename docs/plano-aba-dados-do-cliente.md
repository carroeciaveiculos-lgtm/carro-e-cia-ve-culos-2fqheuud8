# Aba "Dados do cliente" dentro do lead — plano (12/12/2026)

**Estado: só plano, nada construído.** Levantamento feito no banco e no código em 12/12/2026
(verificado, salvo onde marcado "inferido"). Cada fase pede um "autorizo" próprio da Adriana.
Nenhum dado de cliente está neste documento: só contagens.

## 1. Achado que muda o desenho

A tabela `clientes` **não é um cadastro de clientes.** É o **cache das consultas de CPF** feitas
pela função `consultar-cpf` (API Brasil): ela guarda o resultado da consulta e reaproveita na próxima
(`select` por CPF; `upsert` ao final). Verificado em 12/12/2026:

| Fato | Valor |
|---|---|
| Linhas em `clientes` | 46, criadas entre 04/05 e 30/11/2026 |
| Com telefone / com e-mail | **0 / 0** |
| Ligadas a algum lead (por telefone ou e-mail) | **0** |
| Coluna `lead_id` na tabela | **não existe** |
| Quem consulta CPF | `cpf-input.tsx` (campo de CPF) e `VehicleFormModal.tsx` (dono do veículo) |
| Política de acesso | `allow_auth_all_clientes`: **qualquer usuário logado lê e altera tudo** |

Ou seja: os 46 registros são, em maior parte, donos de veículos consultados no cadastro de estoque
(inferido pela origem das chamadas; não abri os registros). **A aba não deve ler `clientes` como se
fosse a ficha do lead.**

O lead já tem um campo `cpf` (editável em `FichaLeadSecoes.tsx`). Em 12/12/2026: 49 de 1.142 leads têm
CPF preenchido (933 leads vieram da importação do Skalo). Fora a importação, o lead quase não tem CPF.

## 2. O que a aba mostraria

Uma aba **"Dados do cliente"** na ficha do lead, com três blocos:

1. **Dados pessoais:** nome, telefone, e-mail, CPF (mascarado: `***.123.456-**`, com botão "mostrar"),
   RG, nascimento, mãe, endereço. Hoje só nome, telefone, e-mail e CPF existem no lead; o resto só
   viria da consulta de CPF (botão "Consultar CPF", que usa `consultar-cpf` e o cache).
2. **Documentos enviados:** os arquivos do bucket `leads-documentos` (já feito, PR #138), em lista, com
   tipo, tamanho, data e botão Abrir (link de 5 min). Hoje só aparecem soltos no meio da conversa.
3. **Resumo da IA:** `leads.ai_summary`, com botão "Atualizar resumo" (função `resumir-lead`).

## 3. Decisões que dependem da Adriana

| # | Pergunta | Recomendação |
|---|---|---|
| D1 | Como ligar o lead aos dados da consulta de CPF? | Pelo **CPF do próprio lead** (`leads.cpf` = `clientes.cpf`). Não ligar por telefone/e-mail: os 46 registros não têm nenhum dos dois. |
| D2 | Quem pode ver CPF/RG/endereço completo? | `admin_master` e `gerente` veem tudo. `operador` vê só nos leads **dele**, com CPF mascarado. |
| D3 | O operador pode consultar CPF novo? | Não recomendo agora: cada consulta tem custo na API Brasil (**preço não verificado**). Começar só com admin/gerente. |
| D4 | Resumo da IA: automático ou por botão? | Por botão primeiro. Automático gera custo de IA em todos os leads e só depois de medir. |
| D5 | Prazo para guardar documentos (CNH, renda)? | **Só advogado responde** (LGPD: base legal, retenção, aviso ao cliente). Sem isso, não proponho apagar nem reter automaticamente. |

## 3.1 Respostas da Adriana (12/12/2026)

- **D2:** qualquer colaborador logado pode ver o CPF completo (decisão dela, diferente da recomendação).
  Continua valendo a regra do lead: o operador só abre os leads atribuídos a ele (`leads_select_por_cargo`).
  Consequência: **sem máscara** na aba. Registrar que isso amplia quem lê CPF e documentos.
- **D3:** "pode consultar novamente sem custo". Interpretação minha, **a confirmar**: reconsulta de CPF já
  guardado em `clientes` não gasta (a função devolve o cache). CPF **novo** pode custar na API Brasil, não verificado.
- **D4:** resumo da IA **por botão**.
- **D5:** **sem prazo**, pode guardar. Mantém-se a recomendação de confirmar a base legal com advogado.

## 4. Fases, com antes → depois

**Fase 1 — só leitura, sem mexer em banco (risco baixo).**
- Antes: documentos soltos na conversa; sem resumo na ficha; CPF aparece aberto no campo de edição.
- Depois: aba nova mostra documentos do lead, resumo e dados que o lead já tem. CPF mascarado.
- Arquivos (previstos): componente novo em `src/components/admin/leads/`, serviço novo em `src/services/`,
  1 linha na ficha. Sem migração. Artigo novo na Central de Ajuda.
- Não depende de D1, D2 (usa só a regra de acesso do lead que já existe), nem de D3/D5.

**Fase 2 — "Consultar CPF" na aba (altera banco: grava em `clientes`).**
- Antes: consulta de CPF só no cadastro de veículo.
- Depois: botão na aba chama `consultar-cpf` com o CPF do lead e mostra RG, nascimento, mãe, situação.
- Exige: D1, D2, D3. Sem migração se só ler o cache; **com** migração se criarmos o vínculo.

**Fase 3 — fechar a política aberta de `clientes` (altera banco; a mais sensível).**
- Antes: `allow_auth_all_clientes` (qualquer logado lê e altera os 46 registros).
- Depois: leitura só para `admin_master`/`gerente`; operador só pelo lead dele via função segura.
- Risco: telas que hoje leem `clientes` direto podem quebrar. **Levantei:** nenhuma tela do painel lê a
  tabela (só a função `consultar-cpf`, que usa a chave de serviço e não depende da política). Conferir
  de novo antes de aplicar.
- Mesma lição de `docs/atribuicao-de-leads.md`: esconder botão não protege; a regra precisa estar no banco.
- Backup e plano de volta antes (regra permanente): `pg_dump` da tabela ou export CSV fora do Git.

**Fase 4 (opcional) — resumo automático** após D4.

## 5. Autocrítica: o que um especialista atacaria

1. **"Isso vira um banco de CPF sem finalidade."** Concordo com o risco. Mitigação: só mostrar CPF a quem
   atende o lead, sempre mascarado, e não coletar CPF novo que ninguém pediu.
2. **Documentos pessoais sem prazo de retenção** (LGPD). Hoje o bucket `leads-documentos` não apaga nada.
   Pendência jurídica D5, antes de crescer o uso.
3. **Dados de dono de veículo (`clientes`) misturados com cliente.** O plano evita ligando por CPF e
   não por nome/telefone.
4. **Custo da API Brasil e da IA** não verificado. Limitar por cargo (D3) e por botão (D4).
5. **O que não testei:** a abertura do link assinado dos documentos no painel nunca foi exercitada com
   arquivo real (nenhum cliente enviou desde o deploy de 12/12).

## 6. Para confirmar com advogado / fonte oficial
- Base legal e prazo de retenção para CNH, comprovante de renda e documento do veículo (LGPD).
- Se o cliente precisa ser avisado no WhatsApp de que o documento será guardado.
- Termos e custo da API Brasil para consulta de CPF (conferir no contrato/painel; não verifiquei).
