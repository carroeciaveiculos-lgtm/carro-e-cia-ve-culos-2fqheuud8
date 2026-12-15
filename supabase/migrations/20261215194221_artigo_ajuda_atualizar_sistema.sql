-- 15/12/2026: Central de Ajuda acompanha o aviso "Nova versão · Atualizar" perto do
-- sino do painel. Só texto; não repete se já existir.

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Atualizar o sistema quando aparecer "Nova versão"',
  '308efc6e-5db3-4cc9-83e3-e39ecdccd5e1',
  'Geral',
  'Barra do topo do painel, ao lado do sino (qualquer tela do /admin)',
  'Um botão laranja "Nova versão · Atualizar" (no celular, só "Atualizar") que aparece ao lado do sino quando o sistema recebeu uma atualização enquanto o painel estava aberto.',
  'Fazer o painel carregar a versão nova sem precisar fechar o app ou limpar nada. Evita telas com erro como "Algo deu errado nesta tela" depois de uma atualização.',
  'Sempre que o botão aparecer. Ele some sozinho depois de clicar.',
  E'1. O painel confere sozinho, a cada 5 minutos e toda vez que você volta para a aba ou para o app, se saiu uma versão nova.\n2. Quando sai, aparece o botão laranja "Nova versão · Atualizar" ao lado do sino.\n3. Termine o que estiver digitando (um formulário não salvo se perde ao atualizar) e clique no botão.\n4. A tela recarrega já na versão nova, na mesma página em que você estava.\n5. Se aparecer a tela "Algo deu errado nesta tela", clique em "Recarregar a página": ele também busca a versão nova. Se o erro continuar, avise o setor de Desenvolvimento e TI.',
  'Login no painel.'
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Atualizar o sistema quando aparecer "Nova versão"');
