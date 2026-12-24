-- 24/12/2026: Central de Ajuda explica a conferência diária do Mercado Livre. Só texto.
update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\nConferência diária do Mercado Livre: todo dia às 7h30 o sistema pergunta ao Mercado Livre a situação de cada anúncio dos carros disponíveis. Se um anúncio foi encerrado ou pausado lá, o selo de publicado sai do veículo e o motivo aparece em "Log de sincronização por plataforma" → Mercado Livre, embaixo do nome do carro. O sistema não republica sozinho: para colocar o carro de volta, use "Publicar" no veículo. Isso cria um anúncio novo e pode usar uma vaga do seu pacote no Mercado Livre.',
    updated_at = now()
where id = 'b3954a5f-5f60-4b64-9529-76bdd89364ff'
  and como_utilizar not like '%Conferência diária do Mercado Livre%';
