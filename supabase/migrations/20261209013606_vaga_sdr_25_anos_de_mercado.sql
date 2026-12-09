-- 08/12/2026: "mais de 20 anos" -> "mais de 25 anos" só na vaga SDR (fala da loja).
-- Rollback: update public.vagas set descricao = replace(descricao, 'mais de 25 anos', 'mais de 20 anos')
--           where id = '0c7d1332-f4ac-4e1f-8d0d-d46c469640d7';
update public.vagas
set descricao = replace(descricao, 'mais de 20 anos', 'mais de 25 anos')
where id = '0c7d1332-f4ac-4e1f-8d0d-d46c469640d7' and descricao like '%mais de 20 anos%';
