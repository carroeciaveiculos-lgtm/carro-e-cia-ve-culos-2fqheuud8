-- 26/12/2026: artigo do relatório do funil passa a citar o e-mail semanal. Só acrescenta texto.
update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\n\nE-mail semanal: toda segunda-feira, às 8h, o resumo da semana anterior (segunda a domingo) chega por e-mail à administração. Vão só totais, sem dados de clientes. Para trocar o e-mail que recebe, peça ao responsável pelo sistema.'
where titulo = 'Relatório do funil: do anúncio até a venda'
  and como_utilizar not like '%E-mail semanal:%';
