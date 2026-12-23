-- 23/12/2026: Central de Ajuda do cancelamento pela Clara, da videochamada e do selo "Confirmou".
-- Pode rodar de novo sem duplicar.
UPDATE public.ajuda_conteudos
SET como_utilizar = como_utilizar || $t$

SELO "CONFIRMOU": aparece ao lado do status quando o cliente responde SIM ao lembrete ou diz à Clara que vem. Sem o selo, o cliente ainda não confirmou. Se o horário for trocado, o novo agendamento começa sem o selo.

CLIENTE AVISOU QUE NÃO VEM: a Clara cancela a visita sozinha, anota o motivo nas observações e avisa a equipe no sino e por e-mail (no WhatsApp, só a quem falou com o número da Clara nas últimas 24 horas). O cliente não recebe a mensagem de falta. Se ele não tiver outro horário marcado, o card volta para a etapa "Em contato". Se ele ainda tiver interesse, a Clara oferece uma videochamada com o consultor, dentro do horário da loja.

VIDEOCHAMADA: aparece na agenda com o tipo "Videochamada". No horário marcado, o consultor liga por vídeo para o WhatsApp do cliente. Ela conta no limite de 3 agendamentos por período. O sistema NÃO marca falta sozinho em videochamada: depois da ligação, marque "Compareceu", "Não veio" ou "Cancelar".$t$
WHERE titulo = 'Acompanhar e Marcar Resultado de Visitas Agendadas'
  AND como_utilizar NOT LIKE '%SELO "CONFIRMOU"%';

UPDATE public.ajuda_conteudos
SET como_utilizar = replace(como_utilizar,
  '"Visita" (ver ou testar um carro) ou "Avaliação" (carro do cliente na troca).',
  '"Visita" (ver ou testar um carro), "Avaliação" (carro do cliente na troca) ou "Videochamada" (o consultor liga por vídeo para o cliente).')
WHERE titulo = 'Registrar agendamento pelo Kanban';
