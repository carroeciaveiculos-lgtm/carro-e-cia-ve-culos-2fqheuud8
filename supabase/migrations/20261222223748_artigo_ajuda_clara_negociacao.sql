-- 22/12/2026: artigo da Central de Ajuda da regra "negociação é só com o consultor".
insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Quando o cliente quer negociar, a Clara chama o consultor',
  a.setor_id,
  'Conversas',
  a.caminho,
  a.grupo,
  $t$Quando o cliente fala em fechar, forma de pagar (à vista, financiamento, parcelas, entrada, carro na troca) ou desconto, a Clara não responde sobre o assunto. Ela chama a equipe e pede ao cliente que aguarde o consultor.$t$,
  $t$Deixar toda negociação com uma pessoa da loja e evitar promessa de desconto, proposta ou laudo feita pela IA.$t$,
  $t$Sempre que chegar o aviso "Cliente esperando um consultor" ou "Atendimento humano pedido".$t$,
  $t$1. O aviso chega no aparelho da equipe de vendas, no WhatsApp da Adriana, no sino do painel e por e-mail, com nome, telefone e o que o cliente escreveu. Se ele falou só de financiamento, o Roberto Junior também recebe.
2. Abra Vendas → Conversador, procure o cliente e leia a conversa.
3. Responda por TEXTO. Nesse momento a Clara pausa e o atendimento é seu.
4. O cliente já recebeu: "Quem fala com você sobre isso é um dos nossos consultores. Estou chamando ele agora...". Com a loja fechada, a mensagem diz quando ela volta a atender.
5. Enquanto ninguém responde, a Clara continua ajudando com dados do carro, fotos, endereço e visita. Se o cliente voltar a falar de negociação, ela pede de novo que ele aguarde, sem repetir o aviso à equipe por 24 horas.
6. A Clara continua informando o preço anunciado e a quilometragem.
7. A Clara não colhe mais nome completo, CPF e CNH para financiamento nem dados do carro da troca: quem pede é o consultor.
8. Laudo cautelar: ela não confirma nem promete enviar. O consultor responde.$t$,
  $t$Lead com a IA ligada. O aviso por WhatsApp usa o modelo aprovado "aviso_atendimento_humano".$t$
from public.ajuda_conteudos a
where a.id = 'abde3de2-d2ea-4d37-8aa4-cf5a787bd309'
  and not exists (select 1 from public.ajuda_conteudos where titulo = 'Quando o cliente quer negociar, a Clara chama o consultor');

-- ROLLBACK
--   delete from public.ajuda_conteudos where titulo = 'Quando o cliente quer negociar, a Clara chama o consultor';
