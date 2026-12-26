-- 25/12/2026 (pedido da Dryka): o Roberto Junior também recebe no WhatsApp os avisos de
-- atendimento humano e de agendamento novo. Se o artigo foi editado no painel, para sem alterar nada.
do $mig$
declare
  antes text := $t$para o celular da Adriana e para o WhatsApp do Pedro Cardoso, vendedor do pré-atendimento (cada número recebe uma vez só). O template "aviso_novo_agendamento" foi aprovado pela Meta, então o aviso chega a qualquer hora. O aviso de atendimento passado para humano continua indo só para a loja e a Adriana, em texto livre, que o WhatsApp só entrega se a pessoa tiver escrito para o número da Clara nas últimas 24 horas.$t$;
  depois text := $t$para o celular da Adriana, para o aparelho da equipe de vendas e para o celular do Roberto Junior, gerente (cada número recebe uma vez só). O aviso de atendimento passado para humano vai para os mesmos números. Os dois usam modelos aprovados pela Meta ("aviso_novo_agendamento" e "aviso_atendimento_humano"), então chegam a qualquer hora. O aviso de visita cancelada pelo cliente ainda não tem modelo aprovado: no WhatsApp ele só chega a quem escreveu para o número da Clara nas últimas 24 horas, mas aparece sempre no sino e no e-mail.$t$;
begin
  update public.ajuda_conteudos
     set como_utilizar = replace(como_utilizar, antes, depois)
   where id = '2d993ae2-7dee-4b04-b358-ef71f14bfd27'
     and position(antes in como_utilizar) > 0;
  if not found then
    raise exception 'artigo do aviso de agendamento mudou; refazer a migration';
  end if;

  update public.ajuda_conteudos
     set como_utilizar = replace(como_utilizar,
       'celular da Adriana e aparelho da equipe de vendas)',
       'celular da Adriana, aparelho da equipe de vendas e celular do Roberto Junior, gerente)')
   where id = 'f9ffa124-4b57-4487-89e4-e847c401a8e7'
     and position('celular da Adriana e aparelho da equipe de vendas)' in como_utilizar) > 0;
  if not found then
    raise exception 'artigo do agendamento pelo Kanban mudou; refazer a migration';
  end if;
end
$mig$;
