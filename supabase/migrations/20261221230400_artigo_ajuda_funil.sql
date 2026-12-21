-- 21/12/2026: Central de Ajuda do funil (origem do lead, lead qualificado e relatório). Pode rodar
-- de novo sem duplicar.
insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Relatório do funil: do anúncio até a venda',
  '37b8d5ed-232c-425d-a80e-07b714c473a2'::uuid,
  'Relatórios',
  'Relatórios (/admin/relatorios), aba "Funil"',
  $t$Os totais da semana, de segunda a domingo: quanto foi gasto em anúncio, quantas conversas e leads chegaram, quantos ficaram qualificados, quantas visitas e quantas vendas. Não mostra nome nem telefone de ninguém.$t$,
  $t$Saber qual canal e qual campanha trazem venda, e quanto custa cada conversa, cada lead qualificado e cada venda.$t$,
  $t$Toda segunda-feira, olhando a semana que terminou, e antes de mudar o investimento em anúncios.$t$,
  $t$1. Abra Relatórios e clique na aba "Funil". Ela já abre na última semana completa.
2. Use as setas para trocar a semana. Em "Uma semana", escolha "4 semanas somadas" para ver o mês.
3. Leia primeiro o quadro amarelo "Antes de ler os números". Ele diz o que falta: anúncio sem coleta, venda sem lead, carro vendido ainda não conciliado.
4. "Investimento em anúncios" mostra Meta e Google separados. Não some os dois: cada um conta conversa do seu jeito.
5. "De onde vieram" e "Por campanha" mostram leads, qualificados e vendas de cada canal.
6. Clique em "Imprimir" para ver a folha e imprimir ou salvar em PDF.

O que é lead qualificado: sabemos o que ele quer (compra, troca, venda ou consignação) e qual carro, e ele já disse como vai pagar ou quanto pode gastar, ou marcou visita. O sistema marca sozinho, uma vez só. Por isso vale a pena preencher a Ficha de Negociação.

A venda conta na semana em que aconteceu, mesmo que o cliente tenha chegado antes.

Carro de interesse na ficha do lead: quando um único carro do estoque combina com o anúncio, o sistema já mostra qual é. Se não for ele, clique na lupa ao lado de "Veículo de Interesse" e escolha o certo.$t$,
  $t$Usuário ativo no painel. O valor vendido só aparece para administrador e gerente. O gasto de cada plataforma depende da coleta dos números dela; sem coleta, a tela avisa.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Relatório do funil: do anúncio até a venda');
