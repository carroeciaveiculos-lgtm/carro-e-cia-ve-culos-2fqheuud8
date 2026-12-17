-- Central de Ajuda (17/12/2026): o aviso do agendamento manual passou a usar o modelo
-- aviso_agendamento_equipe (sem "pela Clara"). Atualiza a frase do artigo. Pode rodar de novo.
UPDATE public.ajuda_conteudos
SET como_utilizar = replace(
  como_utilizar,
  'O texto aprovado do WhatsApp começa com "Novo agendamento pela Clara!", mas a mensagem informa que foi registrado no painel e por quem.',
  'A mensagem diz "Novo agendamento registrado no painel por" e o nome de quem registrou, com o cliente, o tipo, o carro, o dia, a hora e o telefone.'
)
WHERE titulo = 'Registrar agendamento pelo Kanban';
