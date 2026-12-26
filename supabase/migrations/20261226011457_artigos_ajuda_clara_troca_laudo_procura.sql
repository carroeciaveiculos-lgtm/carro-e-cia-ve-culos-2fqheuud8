-- 25/12/2026: Central de Ajuda acompanha o que a Clara faz com troca, laudo e carro que a loja não tem.
-- Só aplicar junto com 20261226011436. Se o artigo foi editado no painel, para sem alterar nada.
do $mig$
begin
  update public.ajuda_conteudos
     set o_que_e = replace(o_que_e, 'entrada, carro na troca)', 'entrada)'),
         como_utilizar = replace(replace(replace(como_utilizar,
           -- desde 25/12/2026 ele recebe todos os avisos (PR 264)
           'no aparelho da equipe de vendas, no WhatsApp da Adriana, no sino do painel e por e-mail, com nome, telefone e o que o cliente escreveu. Se ele falou só de financiamento, o Roberto Junior também recebe.',
           'no aparelho da equipe de vendas, no WhatsApp da Adriana e do Roberto Junior, no sino do painel e por e-mail, com nome, telefone e o que o cliente escreveu.'),
           ' nem dados do carro da troca: quem pede é o consultor.',
           ': quem pede é o consultor.'),
           '8. Laudo cautelar: ela não confirma nem promete enviar. O consultor responde.',
           $t$8. Carro na troca: a Clara não chama mais o consultor só por isso. Ela diz que a loja aceita alguns veículos depois da avaliação, pergunta modelo, ano, quilometragem e estado, e agenda a avaliação na loja (aparece na Agenda como avaliação). Quanto vale o carro e a diferença a pagar, só o consultor informa. Se o cliente falar da troca e de pagamento juntos, ela chama o consultor e já pede os dados do carro.
9. Laudo cautelar: ela responde que sim, todos os carros têm. Não fala do resultado. Se o cliente pedir o arquivo, ela chama o consultor.$t$)
   where id = 'a7d5d2b8-b0e1-459d-af87-30028b0cf4bd'
     and md5(como_utilizar) = '89033deaf8ededed3a45fb1abc10c052';
  if not found then
    raise exception 'artigo da negociação mudou; refazer a migration';
  end if;
  update public.ajuda_conteudos
     set como_utilizar = replace(como_utilizar,
       'Nenhuma mensagem vai para o cliente por esta tela.',
       $t$14. A Clara também cadastra em "Quem quer comprar": quando a loja não tem o carro, ela pergunta os detalhes e o valor máximo e cria o card no lead do cliente. Se ele não tem modelo em mente, o card mostra "Sem modelo definido": converse com ele e complete, porque sem modelo não há busca de pares. A autorização de 90 dias só entra ligada se ele respondeu sim à pergunta no WhatsApp.
Nenhuma mensagem vai para o cliente por esta tela.$t$)
   where id in (select id from public.ajuda_conteudos
                 where titulo = 'Ligar quem quer comprar a quem quer vender (Compra e Venda)')
     and md5(como_utilizar) = '3f32709930ff22b515c2799b98188c8c';
  if not found then
    raise exception 'artigo de Compra e Venda mudou; refazer a migration';
  end if;
end
$mig$;
