-- Central de Ajuda (18/12/2026): ordem dos cards no Kanban e lead Perdido que volta a escrever.
-- Pode rodar de novo sem duplicar.

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Achar no Kanban a conversa que está no Conversador',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'CRM',
  'Menu lateral → Vendas → CRM (/admin/crm), visão Kanban',
  $t$Como o Kanban organiza os cards: em cada coluna, o lead que conversou por último fica no topo, igual à lista do Conversador. E o que acontece quando um cliente de um lead em "Perdido" volta a escrever: o lead sai sozinho de "Perdido" e volta para "Em Contato".$t$,
  $t$Fazer toda conversa que está acontecendo aparecer no funil, sem ficar escondida no fim de uma coluna. Antes, os cards eram ordenados pela data em que o lead entrou, e cada coluna mostra 30 cards por vez: conversas recentes de leads antigos (principalmente em "Perdido") só apareciam depois de vários cliques em "Carregar mais".$t$,
  $t$Quando você vê uma conversa no Conversador (abas Atendendo ou VENDA.IA) e quer achar o card dela no Kanban, ou quando quer saber por que um lead que estava perdido apareceu de novo em "Em Contato".$t$,
  $t$1. Abra o CRM na visão Kanban.
2. Em cada coluna, os primeiros cards são os leads com a mensagem mais recente (do cliente, da Clara ou da equipe). Lead sem nenhuma mensagem entra pela data em que chegou.
3. Cada coluna mostra 30 cards. Para ver mais, clique em "Carregar mais" no fim da coluna.
4. Para achar um lead específico, use a busca do topo (nome, telefone, e-mail ou carro).
5. Se não achar, confira os filtros: o botão "Filtros" mostra quantos estão ligados. Quem é operador abre o Kanban já em "Minha fila" (só os leads dele).
Lead Perdido que volta a escrever: quando o CLIENTE manda mensagem num lead que está em "Perdido", o sistema move o lead para "Em Contato" na hora e apaga o motivo da perda do card. O motivo antigo fica guardado no histórico do lead, com a frase "Cliente voltou a escrever: saiu de Perdido e voltou para Em Contato". Mensagem da Clara, da equipe ou nota interna não muda a etapa. Lead marcado como duplicado nunca volta. Se o cliente só se despediu (ex.: "obrigado"), mova o card de volta para "Perdido" e informe o motivo de novo.
A visão Lista (tabela) continua ordenada pela data em que o lead entrou.$t$,
  $t$Setor Vendas. Usuário ativo no painel.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Achar no Kanban a conversa que está no Conversador'
);
