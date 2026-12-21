-- 21/12/2026 (pedido da Dryka): opção de reagendar visita/avaliação + lembrete ao cliente às 7h.
--
-- Regra dela de 24/11/2026 mantida: remarcar NÃO vira duas visitas. O agendamento antigo fica
-- "cancelado" (ou continua "nao_compareceu", se o cliente já tinha faltado) e nasce um novo,
-- ligado a ele por `reagendado_de`. Como é uma linha nova, lembrete e no-show começam do zero
-- para o horário novo e nunca disparam para o antigo.
ALTER TABLE public.agendamentos_visita
  ADD COLUMN IF NOT EXISTS reagendado_de UUID REFERENCES public.agendamentos_visita(id) ON DELETE SET NULL;

-- Um agendamento só pode ser reagendado uma vez (clique duplo, duas pessoas ao mesmo tempo).
-- Para mudar de novo, reagenda-se o novo.
CREATE UNIQUE INDEX IF NOT EXISTS agendamentos_visita_reagendado_de_key
  ON public.agendamentos_visita (reagendado_de);

-- Tudo ou nada: cancela o antigo e cria o novo na mesma transação. SECURITY INVOKER de propósito:
-- vale a RLS de quem chama (operador só mexe em agendamento de lead que ele enxerga).
CREATE OR REPLACE FUNCTION public.reagendar_agendamento(
  p_id UUID,
  p_data_hora TIMESTAMPTZ,
  p_observacoes TEXT DEFAULT NULL,
  p_veiculo_id UUID DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_antigo public.agendamentos_visita%ROWTYPE;
  v_novo UUID;
BEGIN
  SELECT * INTO v_antigo FROM public.agendamentos_visita WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agendamento não encontrado. Recarregue a página e tente de novo.';
  END IF;
  IF v_antigo.status = 'realizado' THEN
    RAISE EXCEPTION 'O cliente já compareceu a este agendamento. Registre um agendamento novo.';
  END IF;
  IF p_data_hora IS NULL OR p_data_hora <= now() THEN
    RAISE EXCEPTION 'Escolha uma data e um horário que ainda não passaram.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.agendamentos_visita WHERE reagendado_de = p_id) THEN
    RAISE EXCEPTION 'Este agendamento já foi reagendado. Use o agendamento novo.';
  END IF;

  IF v_antigo.status = 'agendado' THEN
    UPDATE public.agendamentos_visita SET status = 'cancelado', updated_at = now() WHERE id = p_id;
  END IF;

  INSERT INTO public.agendamentos_visita (lead_id, veiculo_id, data_hora, tipo, observacoes, reagendado_de)
  VALUES (
    v_antigo.lead_id,
    coalesce(p_veiculo_id, v_antigo.veiculo_id),
    p_data_hora,
    v_antigo.tipo,
    coalesce(p_observacoes, v_antigo.observacoes),
    p_id
  )
  RETURNING id INTO v_novo;

  -- Venda fechada não volta de etapa por causa de um reagendamento.
  UPDATE public.leads SET status = 'agendamento'
  WHERE id = v_antigo.lead_id AND status IS DISTINCT FROM 'agendamento' AND status IS DISTINCT FROM 'fechado';

  RETURN v_novo;
END;
$$;

REVOKE ALL ON FUNCTION public.reagendar_agendamento(UUID, TIMESTAMPTZ, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reagendar_agendamento(UUID, TIMESTAMPTZ, TEXT, UUID) TO authenticated, service_role;
