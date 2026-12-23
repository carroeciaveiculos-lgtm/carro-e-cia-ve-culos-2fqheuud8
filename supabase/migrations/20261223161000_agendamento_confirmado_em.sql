-- 23/12/2026 (pedido da Dryka): selo "Confirmou" na agenda quando o cliente responde que vem.
ALTER TABLE public.agendamentos_visita
  ADD COLUMN IF NOT EXISTS confirmado_em TIMESTAMPTZ;

COMMENT ON COLUMN public.agendamentos_visita.confirmado_em IS
  'Quando o cliente confirmou a presença. Vazio = ainda não confirmou.';

-- "SIM" em resposta ao lembrete confirma direto no banco, mesmo com a Clara pausada no lead. Só
-- vale quando a última mensagem ao cliente foi o lembrete: um "sim" a outra pergunta não conta.
-- Respostas com outras palavras ("pode me esperar") são registradas pela Clara (confirmar_presenca).
CREATE OR REPLACE FUNCTION public.confirmar_presenca_pela_resposta()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ultima TEXT;
  v_agendamento UUID;
BEGIN
  -- Mensagem sem texto (foto, áudio) nunca confirma.
  IF NEW.message_text IS NULL OR lower(NEW.message_text) !~
    '^[^[:alnum:]]*(sim|confirmo|confirmado|confirmada|vou sim)([^[:alnum:]]+(sim|confirmo|confirmado|confirmada|obrigado|obrigada))*[^[:alnum:]]*$'
  THEN
    RETURN NEW;
  END IF;

  SELECT message_text INTO v_ultima
  FROM public.conversation_history
  WHERE lead_id = NEW.lead_id AND sender IN ('bot', 'human') AND created_at <= NEW.created_at
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_ultima IS NULL OR v_ultima !~
    '^\[Template: (confirmacao_visita_dia|lembrete_agendamento|lembrete_videochamada)\]'
  THEN
    RETURN NEW;
  END IF;

  -- O lembrete mais recente é o que o cliente está respondendo.
  SELECT id INTO v_agendamento
  FROM public.agendamentos_visita
  WHERE lead_id = NEW.lead_id AND status = 'agendado' AND lembrete_enviado_em IS NOT NULL
    AND data_hora > now() - interval '2 hours'
  ORDER BY lembrete_enviado_em DESC
  LIMIT 1;

  UPDATE public.agendamentos_visita SET confirmado_em = now()
  WHERE id = v_agendamento AND confirmado_em IS NULL;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- O selo nunca pode impedir a mensagem do cliente de ser gravada.
  RAISE WARNING 'confirmar_presenca_pela_resposta: %', SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.confirmar_presenca_pela_resposta() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_confirmar_presenca_pela_resposta ON public.conversation_history;
CREATE TRIGGER trg_confirmar_presenca_pela_resposta
  AFTER INSERT ON public.conversation_history
  FOR EACH ROW WHEN (NEW.sender = 'client')
  EXECUTE FUNCTION public.confirmar_presenca_pela_resposta();
