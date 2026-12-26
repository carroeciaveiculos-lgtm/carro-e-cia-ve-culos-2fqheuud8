-- Artigo "Vender, devolver, reativar, despublicar ou excluir um veículo": retirada automática
-- passou a incluir anúncio marcado com erro (25/12/2026).
UPDATE public.ajuda_conteudos
SET como_utilizar = replace(
  como_utilizar,
  'Para garantir que o anúncio saia dos portais, use "Despublicar" ANTES de marcar como vendido, e depois confira na tela Portais.',
  'Ao marcar como vendido ou devolvido, o sistema pede sozinho a retirada do anúncio nos portais (a Webmotors e o NaPista são atendidos a cada 10 minutos). Desde 25/12/2026 isso vale também para anúncio que está com "Erro" no sistema, desde que ele tenha o código do anúncio registrado. Na Webmotors a retirada exclui o anúncio e não dá para desfazer.'
)
WHERE id = '4624c201-00b5-46af-8dd8-6005ac8fb336';
