-- 22/12/2026: Central de Ajuda explica o cartão da OLX em cada veículo. Só texto; não repete.

update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\n\nVer a situação de um carro na OLX (desde 22/12/2026):\n1. Em Portais, clique no veículo para abrir os cartões dos portais.\n2. O cartão da OLX mostra se o carro está publicado, em análise, recusado ou fora do ar, e se está no Básico ou no Destaque Ouro. A informação é lida na própria OLX.\n3. Clique em "Ver anúncio" para abrir o anúncio.\n4. Para ver só os carros em destaque, use os filtros: Plataforma OLX e Modalidade Destaque Ouro.\n5. Publicar, destacar ou tirar do ar ainda não é feito por essa tela: use o painel da OLX.\n6. "Pelo nosso registro" quer dizer que não foi possível conferir na OLX naquele momento.'
where titulo = 'Conectar a conta da OLX ao sistema (Portais)'
  and como_utilizar not like '%Ver a situação de um carro na OLX%';
