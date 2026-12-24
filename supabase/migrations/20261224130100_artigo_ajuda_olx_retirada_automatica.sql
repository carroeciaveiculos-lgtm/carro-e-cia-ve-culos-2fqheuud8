-- 24/12/2026: passo novo no artigo "Publicar e despublicar um veículo nos portais".
update ajuda_conteudos
set como_utilizar = como_utilizar || E'\nSaída da OLX: quando o carro é marcado como Vendido, Devolvido ou Excluído, o anúncio da OLX sai sozinho, em geral em até 20 minutos. Carro em Rascunho não é retirado. Se mais de 5 carros saírem do estoque de uma vez, o sistema não retira nenhum e registra um erro, porque pode ser engano. O que não sair aparece no painel inicial, em "Vendidos ainda anunciados na OLX": nesse caso, retire no painel da OLX. Se o carro voltar para Disponível, é preciso publicar de novo na OLX.'
where id = '1a8552a5-a4ae-403a-9def-f0fe80cdb209'
  and como_utilizar not like '%Saída da OLX:%';
