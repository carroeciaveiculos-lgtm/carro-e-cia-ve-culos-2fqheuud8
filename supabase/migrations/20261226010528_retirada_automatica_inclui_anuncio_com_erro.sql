-- Pedido 2 da Dryka (25/12/2026): anúncio marcado com erro também sai do portal quando o carro é
-- vendido ou devolvido. Antes só entravam 'publicado' e 'agendado': uma RAM Rampage vendida em
-- 17/11/2026 ficou na Webmotors porque a última ATUALIZAÇÃO dela tinha falhado (linha em 'error').
-- Só entram linhas que têm o número do anúncio (post_id); erro sem número nunca chegou ao portal.
CREATE OR REPLACE FUNCTION public.auto_unpublish_sold_vehicle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status IN ('vendido', 'devolvido') AND (OLD.status IS NULL OR OLD.status NOT IN ('vendido', 'devolvido')) THEN
    UPDATE public.estoque_publicacoes
    SET status = 'pending_close', updated_at = NOW()
    WHERE veiculo_id = NEW.id
      AND (
        status IN ('publicado', 'agendado')
        OR (post_id IS NOT NULL AND status IN ('error', 'pending_update', 'pending_modalidade'))
      );
  END IF;
  RETURN NEW;
END;
$function$;
