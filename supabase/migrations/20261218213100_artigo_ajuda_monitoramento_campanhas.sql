-- Central de Ajuda (18/12/2026): aba Anúncios > Monitoramento (Fase 2 do monitoramento de campanhas).
-- Só insere uma linha (idempotente por título). Escrito a partir do código; números reais dependem
-- da primeira coleta. Plano de volta: delete from public.ajuda_conteudos where titulo = 'Monitoramento de Campanhas (Meta)';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Monitoramento de Campanhas (Meta)',
  '42cc009b-1f94-4bf1-bd2e-8b486f4c11fa',
  'Anúncios',
  'Menu lateral → Anúncios (/admin/anuncios), aba "Monitoramento"',
  'operacional',
  $t$Tela que mostra, anúncio por anúncio da Meta (Facebook e Instagram), quanto foi gasto, quantas vezes apareceu, quantos cliques teve e quantas CONVERSAS NO WHATSAPP cada um iniciou, com a imagem do criativo. Também mostra os resultados por formato (imagem, carrossel, vídeo), por sexo e idade e por lugar onde o anúncio apareceu (Feed, Stories, Reels...). Os números são copiados da Meta uma vez por dia, de manhã cedo.$t$,
  $t$Descobrir quais criativos, textos e formatos geram mais conversa pelo menor custo, para repetir o padrão nos outros veículos, e orientar a copywriter com um resumo pronto, que pode ser impresso.$t$,
  $t$Toda semana, antes de criar ou trocar anúncios; e sempre que for montar um criativo novo e quiser saber o que já funcionou.$t$,
  $t$1. Abra Anúncios e clique na aba "Monitoramento".
2. Escolha o período (7, 14, 30 ou 90 dias). Se quiser, filtre por formato e por campanha.
3. Os quadros de cima mostram o total do período: gasto, conversas iniciadas, custo por conversa, CTR (de cada 100 pessoas que viram, quantas clicaram) e quantos leads entraram no CRM por esses anúncios.
4. O "Resumo para a copywriter" lista os 3 anúncios com menor custo por conversa (com 3 conversas ou mais), os que devem ser revistos, o formato, o público e o posicionamento que melhor funcionaram. Se aparecer o aviso de amostra pequena, trate como pista, não como regra.
5. No ranking, toque na imagem para ver o criativo grande com o título e o texto. A etiqueta mostra a situação: Vencedor (10 conversas ou mais e custo por conversa igual ou menor que o da conta), Em teste, Pouca entrega (menos de 1.000 impressões) ou Gasta sem conversa. Passe o mouse na etiqueta para ver a regra.
6. Para entregar à copywriter, clique em "Imprimir relatório", confira a prévia e use "Imprimir / Salvar PDF".$t$,
  $t$A coleta diária precisa estar ligada (robô ads-monitoramento-sync) e o token da Meta válido. Só aparecem anúncios da conta usada pelo sistema. "Funcionou" = conversa iniciada no WhatsApp. A Meta não informa renda nem classe social do público. "Leads no CRM" conta só os leads que você pode ver e que vieram de clique no anúncio para o WhatsApp.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Monitoramento de Campanhas (Meta)');
