-- 08/12/2026: "mais de 20 anos" -> "mais de 25 anos" nos 2 posts do blog que falam do tempo da loja
-- (decisão da Adriana, 08/12/2026). Só estes 2 posts; 2 ocorrências em cada (verificado antes).
--
-- Conferido ANTES (08/12/2026): nenhum dos 2 posts continha "25 anos" — por isso o rollback é exato.
-- Rollback: update public.blog_posts set content = replace(content, 'mais de 25 anos', 'mais de 20 anos')
--           where slug in ('mercado-automotivo-2026-uberaba', 'dores-clientes-concessionaria-uberaba');
update public.blog_posts
set content = replace(content, 'mais de 20 anos', 'mais de 25 anos'),
    updated_at = now()
where slug in ('mercado-automotivo-2026-uberaba', 'dores-clientes-concessionaria-uberaba')
  and content like '%mais de 20 anos%';
