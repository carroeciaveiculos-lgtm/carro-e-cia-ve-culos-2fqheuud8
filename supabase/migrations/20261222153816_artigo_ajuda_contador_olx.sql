-- 22/12/2026: Central de Ajuda explica o contador da OLX em Portais. Só texto; não repete se
-- já tiver sido acrescentado.

update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\n\nQuantos anúncios da OLX estão em uso (desde 22/12/2026):\n1. Abra Portais e veja o cartão "OLX" no bloco "Veículos por modalidade".\n2. "Básico" mostra quantos anúncios do plano já foram usados e o limite (30). "Destaque Ouro" mostra quantos destaques já foram usados e o limite (6).\n3. O número é lido na própria OLX toda vez que a tela abre. Fica vermelho quando o limite é atingido.\n4. Se aparecer uma mensagem no lugar dos números, a OLX não respondeu ou o acesso venceu: reconecte a OLX em Portais. Só administrador e gerente veem os números.'
where titulo = 'Conectar a conta da OLX ao sistema (Portais)'
  and como_utilizar not like '%Quantos anúncios da OLX estão em uso%';
