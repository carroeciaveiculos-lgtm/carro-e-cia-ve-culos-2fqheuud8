-- 25/12/2026: a Central de Ajuda explica a republicação automática do Mercado Livre. Só texto.
update public.ajuda_conteudos
set como_utilizar = replace(
      como_utilizar,
      'O sistema não republica sozinho: para colocar o carro de volta, use "Publicar" no veículo. Isso cria um anúncio novo e pode usar uma vaga do seu pacote no Mercado Livre.',
      'Se o prazo do anúncio venceu e o carro continua disponível e visível no site, o sistema cria sozinho um anúncio novo, no tipo marcado no cadastro, usando uma vaga do pacote. Ele não republica anúncio proibido ou encerrado à mão, carro em revisão, carro que já tem anúncio parecido no ar, nem quando falta vaga daquele tipo; se mais de 8 vencerem de uma vez, não republica nenhum. O sino do painel mostra o que foi republicado e o que precisa de alguém. Nesses casos, resolva o motivo e use "Publicar" no veículo.'),
    updated_at = now()
where id = 'b3954a5f-5f60-4b64-9529-76bdd89364ff';
