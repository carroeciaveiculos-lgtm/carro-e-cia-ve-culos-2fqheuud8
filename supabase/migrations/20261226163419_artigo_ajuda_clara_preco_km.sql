-- 26/12/2026: Central de Ajuda acompanha a regra "preço e km só quando o cliente pedir".
-- Se o trecho foi editado no painel, para sem alterar nada.
do $mig$
declare
  antigo constant text := '6. A Clara continua informando o preço anunciado e a quilometragem.';
begin
  update public.ajuda_conteudos
     set como_utilizar = replace(como_utilizar, antigo,
       '6. Preço anunciado e quilometragem: a Clara só informa quando o cliente pede na conversa, e só o que ele pediu. Quem chega por anúncio recebe ano, versão, câmbio, opcionais e fotos. Ao assumir a conversa, não conte que o cliente já sabe o preço: confira no Conversador.')
   where id = 'a7d5d2b8-b0e1-459d-af87-30028b0cf4bd'
     and position(antigo in como_utilizar) > 0;
  if not found then
    raise exception 'artigo da negociação mudou; refazer a migration';
  end if;
end
$mig$;
