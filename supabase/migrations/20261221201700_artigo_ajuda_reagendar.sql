-- 21/12/2026: Central de Ajuda do reagendamento e do lembrete às 7h. Pode rodar de novo sem duplicar.
INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Reagendar uma visita ou avaliação',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Agendamentos',
  'Menu lateral → Vendas → Agendamentos (/admin/agendamentos)',
  $t$O botão "Reagendar", que troca o dia e o horário de uma visita ou avaliação já marcada.$t$,
  $t$Mudar o horário sem perder o histórico e sem o cliente receber lembrete ou mensagem de falta do horário antigo.$t$,
  $t$Quando o cliente avisar que não pode vir no horário marcado, ou quando ele faltou e combinou um novo dia.$t$,
  $t$1. Combine o novo dia e horário com o cliente. O sistema NÃO manda mensagem a ele na hora do reagendamento.
2. Abra Vendas → Agendamentos e clique em "Reagendar", na lista ou na janela do dia. O botão também aparece na ficha do lead, no quadro "Agendamento e visita".
3. Preencha a nova data e o novo horário. Horário que já passou não é aceito. Se o período já tiver 3 agendamentos, aparece um aviso amarelo, mas ainda dá para salvar.
4. Ajuste as observações, se precisar, e clique em "Reagendar".
O que acontece: o horário antigo passa a aparecer como "Reagendado" (se o cliente tinha faltado, continua "Não compareceu") e nasce um agendamento novo com o mesmo cliente, carro e tipo. No relatório, o antigo entra em "Cancelados / remarcados" e remarcar não conta como duas visitas. A equipe recebe o aviso no WhatsApp e no sino.
Cada agendamento só pode ser reagendado uma vez. Para mudar de novo, use "Reagendar" no agendamento novo. Quem já compareceu não pode ser reagendado: registre um agendamento novo.
Quando a Clara combina um novo horário com o cliente, ela faz a mesma troca sozinha.
Lembrete: o cliente recebe pelo WhatsApp às 7h do dia da visita. Se a visita for marcada no próprio dia, depois das 7h, ele recebe de 1 a 3 horas antes. A resposta dele aparece no Conversador.$t$,
  $t$Setor Vendas. Usuário ativo no painel. Para o lembrete, o lead precisa ter telefone.$t$
WHERE NOT EXISTS (SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Reagendar uma visita ou avaliação');

UPDATE public.ajuda_conteudos
SET como_utilizar = replace(como_utilizar,
  'O cliente recebe o lembrete no WhatsApp de 1 a 3 horas antes do horário (lead sem telefone não recebe).',
  'O cliente recebe o lembrete no WhatsApp às 7h do dia marcado; se for marcado no próprio dia, depois das 7h, de 1 a 3 horas antes (lead sem telefone não recebe).')
WHERE titulo = 'Registrar agendamento pelo Kanban';

UPDATE public.ajuda_conteudos
SET como_utilizar = replace(como_utilizar,
  'REMARCAÇÃO: quando a Clara remarca uma visita, a antiga fica como "Cancelado" e nasce uma nova.',
  'REMARCAÇÃO: use o botão "Reagendar" (veja o artigo "Reagendar uma visita ou avaliação"). A visita antiga aparece como "Reagendado" e nasce uma nova. A Clara faz a mesma troca quando remarca com o cliente.')
WHERE titulo = 'Acompanhar e Marcar Resultado de Visitas Agendadas';
