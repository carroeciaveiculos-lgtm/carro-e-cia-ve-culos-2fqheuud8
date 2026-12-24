-- 24/12/2026: só avaliações nota 5 que existem no perfil do Google da loja, lidas em 24/12/2026
-- (pedido da Dryka). Nome reduzido (primeiro nome e inicial) e mês da avaliação no lugar do nome
-- completo. Nada é apagado: o que sai fica com publicado = false e pode voltar em Design.

-- Saem: três exemplos criados pela migration 20260624174000 (não existem no Google).
update public.site_depoimentos set publicado = false, verificado = false
where id in (
  '74dbec0e-6f93-42c4-a97d-f30eb86134fb',
  '91027a98-9f3f-4246-9842-23e78824d213',
  '92d4a30b-964a-4ae7-8639-4da0a3df0e19'
);

-- Saem: duas avaliações reais que têm nota 4 no Google e estavam gravadas como 5.
update public.site_depoimentos set publicado = false, estrelas = 4
where id in ('6cbf5ea4-3d5b-491f-8d66-096683ef9788', '4ceec6ea-5576-4a44-99da-c4d72026fb43');

-- Sai até a Dryka confirmar que o autor é cliente.
update public.site_depoimentos set publicado = false
where id = '8a364176-02fd-4f23-9bd0-2ab0502f9118';

-- Ficam: conferidas uma a uma no Google.
update public.site_depoimentos d set nome_cliente = v.nome, tipo = v.tipo
from (values
  ('e9b22e53-336f-42d1-8a8b-ef1c248d44f5'::uuid, 'Jair C.', 'Google · jan/2021'),
  ('2e3e0d2f-1219-4185-9c00-0e230ae38eb9'::uuid, 'Rondineli O.', 'Google · abr/2019'),
  ('2cb48919-fbd7-4f97-8c72-b778ccff8185'::uuid, 'Carlucio A.', 'Google · abr/2022'),
  ('914b2df9-11f4-4235-a93f-2f08feeded60'::uuid, 'Rodrigo G.', 'Google · mar/2022'),
  ('db86e567-91f2-451a-ac92-2d0999c6a8dc'::uuid, 'Marlucio M.', 'Google · set/2018')
) as v(id, nome, tipo)
where d.id = v.id;

-- Entram: notas 5 que ainda não estavam no site.
insert into public.site_depoimentos (nome_cliente, texto, estrelas, tipo, publicado, verificado)
select v.nome, v.texto, 5, v.tipo, true, true
from (values
  ('Luiz A.', 'Equipe extremamente atenciosa e educada. Recomendo!', 'Google · ago/2026'),
  ('Hellena', 'Excelente atendimento', 'Google · set/2025'),
  ('Cleber G.', 'Qualidade e procedência.', 'Google · fev/2020')
) as v(nome, texto, tipo)
where not exists (
  select 1 from public.site_depoimentos s where s.nome_cliente = v.nome and s.texto = v.texto
);
