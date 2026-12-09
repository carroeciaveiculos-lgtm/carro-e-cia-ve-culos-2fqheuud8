-- Central de Ajuda (09/12/2026): arquivar e restaurar conversa. Só insere em ajuda_conteudos (idempotente por título).
-- Escrito a partir do código; sem teste logado. Plano de volta:
--   delete from public.ajuda_conteudos where titulo = 'Arquivar e restaurar uma conversa';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Arquivar e restaurar uma conversa',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Conversas',
  'Menu lateral → Vendas → Conversas (/admin/conversas) → abrir a conversa → menu ⋮',
  'operacional',
  $t$A opção "Arquivar conversa" do menu ⋮ no alto da conversa. Ela esconde a conversa da lista, sem apagar nada: as mensagens e o lead continuam como estão.$t$,
  $t$Deixar a lista do Conversador limpa, sem perder o histórico.$t$,
  $t$Quando a conversa já foi resolvida, é de teste, ou o cliente pediu para não ser contatado e você não precisa mais vê-la todo dia.$t$,
  $t$1. Abra Vendas → Conversas e clique na conversa.
2. Clique no menu ⋮ (três pontinhos) no alto da conversa e em "Arquivar conversa". Aparece o aviso "Conversa arquivada" e ela some da lista.
3. Para ver as arquivadas, abra os filtros da lista e ligue "Ver arquivadas". Abra a conversa e, no menu ⋮, clique em "Restaurar conversa".
4. Se o cliente escrever de novo, a conversa volta sozinha para a lista.
5. Arquivar não muda a etapa do lead, não pausa a Clara e não apaga mensagens. Para parar a Clara, use "Pausar IA" no mesmo menu.
6. Não existe opção de apagar a conversa de vez. Isso foi proposital, para não haver perda de dados.$t$,
  $t$Nenhuma.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Arquivar e restaurar uma conversa');
