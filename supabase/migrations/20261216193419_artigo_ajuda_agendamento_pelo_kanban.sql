-- Central de Ajuda (16/12/2026): artigo do agendamento manual pelo Kanban. Pode rodar de novo sem duplicar.

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Registrar agendamento pelo Kanban',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Agendamentos',
  'Menu lateral → Vendas → CRM (/admin/crm), visão Kanban',
  $t$A janela "Dados do agendamento", que abre quando alguém arrasta o card de um lead para a coluna "Agendamentos" no Kanban. Nela o colaborador registra a visita ou a avaliação que combinou com o cliente por telefone, WhatsApp ou na loja.$t$,
  $t$Deixar todo agendamento combinado pela equipe registrado no sistema, igual aos que a Clara marca: ele aparece na tela de Agendamentos e no card do lead, o cliente recebe o lembrete automático e a equipe recebe o aviso de agendamento novo.$t$,
  $t$Sempre que você combinar com o cliente um dia e um horário para ele vir à loja ver um carro (visita) ou trazer o carro dele para avaliação na troca.$t$,
  $t$1. No CRM, na visão Kanban, arraste o card do lead para a coluna "Agendamentos".
2. A janela "Dados do agendamento" abre. O card só muda de coluna depois que você salvar. Se clicar em "Cancelar", nada muda.
3. Preencha a Data e o Horário combinados (obrigatórios). Data ou horário que já passaram não são aceitos.
4. Escolha o Tipo: "Visita" (ver ou testar um carro) ou "Avaliação" (carro do cliente na troca).
5. Em "Veículo de interesse", confira o carro. Se o lead já tinha um carro ligado, ele vem marcado. Se não for um carro específico, deixe "Nenhum carro específico".
6. Em "Observações", anote o que ajuda no atendimento (ex.: vem com a esposa, quer test drive, vai trazer o carro da troca).
7. Clique em "Salvar agendamento". O card vai para "Agendamentos" com o selo da data, e o agendamento aparece em Vendas → Agendamentos.
Avisos da janela: se o período (manhã até 11h59, tarde a partir de 12h) já tiver 3 agendamentos, aparece um aviso amarelo, porque a capacidade da loja é de 3 por período. Ainda dá para salvar, se a equipe combinou. Se o lead já tiver um agendamento em aberto, aparece um aviso azul e o botão "Só mover o card", que muda a coluna sem criar outro agendamento.
O que acontece depois de salvar: a equipe recebe no WhatsApp o aviso de agendamento novo (número da loja em Redes Sociais, celular da Adriana e aparelho da equipe de vendas) e no sino do painel. O texto aprovado do WhatsApp começa com "Novo agendamento pela Clara!", mas a mensagem informa que foi registrado no painel e por quem. O cliente recebe o lembrete no WhatsApp de 1 a 3 horas antes do horário (lead sem telefone não recebe). Se o agendamento ficar sem resultado até 2 horas depois do horário, o sistema marca "Não compareceu" e manda ao cliente a mensagem para remarcar; por isso, marque o resultado (Compareceu, Não veio ou Cancelar) em Vendas → Agendamentos.
Quem pode: administrador e gerente registram em qualquer lead; o operador, só nos leads dele. Nome e telefone do cliente vêm do cadastro do lead.$t$,
  $t$Setor Vendas. Usuário ativo no painel. O lead precisa estar no CRM. Para o lembrete ao cliente, o lead precisa ter telefone.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Registrar agendamento pelo Kanban'
);
