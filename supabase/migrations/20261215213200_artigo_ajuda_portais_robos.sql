-- 15/12/2026: Central de Ajuda acompanha o "Robô conferiu" dos portais e o aviso de carro vendido
-- ainda anunciado na OLX. Só texto; não repete se já tiver sido acrescentado.

update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\n\nPortais: robô conferiu e carros vendidos na OLX (desde 15/12/2026):\n1. No bloco "Sincronizações com Portais", cada portal mostra "Última" (última vez que um anúncio foi criado, alterado ou tirado) e "Robô conferiu" (última vez que o robô rodou, mesmo sem nada para mudar).\n2. Mercado Livre, Webmotors e NaPista rodam a cada 10 minutos. O portal só fica amarelo com "O robô parou de rodar" quando passa mais de 1 hora sem rodada. Ficar dias sem "Última" é normal quando nenhum anúncio mudou.\n3. A OLX é conferida 1 vez por dia, às 9h (horário de Brasília). Se a OLX recusar o acesso, o portal fica vermelho: reconecte a OLX em Portais.\n4. Vermelho com "Última rodada com erro": passe o mouse para ver o motivo técnico e abra Portais.\n5. Na lista do dia, administradores e gerentes veem "Vendidos ainda anunciados na OLX": carro que saiu do estoque e continua no ar na OLX. O sistema NÃO tira o anúncio sozinho; remova em Portais.'
where titulo = 'Ler o painel inicial (Visão Executiva)'
  and como_utilizar not like '%Portais: robô conferiu e carros vendidos na OLX%';
