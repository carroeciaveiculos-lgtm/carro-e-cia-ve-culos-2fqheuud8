-- 03/12/2026: Central de Ajuda acompanha o PR #70 (botão "Remapear" do NaPista visível em Portais e
-- Revisão de Pendências só com erro atual). Autorização permanente para artigos (09/11/2026).
-- Rollback: trocar os textos novos pelos antigos (os dois replace abaixo, invertidos).

-- "Resolver erro de mapeamento ao publicar (Webmotors e NaPista)"
update public.ajuda_conteudos
   set como_utilizar = replace(
         replace(
           como_utilizar,
           'aparece em Revisão de Pendências com o botão "Resolver mapeamento".',
           'aparece em Revisão de Pendências com o botão "Resolver mapeamento". A Revisão mostra só o erro que ainda vale: carro vendido, devolvido ou excluído não aparece, e um erro antigo some sozinho quando o mesmo carro é publicado com sucesso depois dele.'
         ),
         E'\nObservação: o Mercado Livre não usa esse mapeamento de catálogo.',
         E'\n8. Só para o NaPista, também dá para resolver direto em Portais: no card do NaPista, abaixo do botão "Sincronizar catálogo NaPista", aparece "N veículo(s) pendente(s) de mapeamento NaPista". Em cada veículo, clique no modelo e na versão sugeridos ou, depois de corrigir o cadastro, clique em "Remapear": o sistema tenta mapear sozinho de novo e mostra "Mapeado automaticamente agora!" quando consegue. Se o modelo não tiver nenhuma sugestão, clique antes em "Sincronizar catálogo da marca".\nObservação: o Mercado Livre não usa esse mapeamento de catálogo.'
       ),
       updated_at = now()
 where id = '450fcd0d-31e7-471e-be9b-84077ffb8557';
