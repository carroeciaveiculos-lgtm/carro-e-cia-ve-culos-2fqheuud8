-- 18/12/2026 (pedido da Dryka, thread "Mostrar no Kanban todos os atendimentos"):
-- quando o CLIENTE volta a escrever num lead que está em "Perdido", o lead sai de Perdido e
-- volta para "Em Contato", para a conversa reaparecer no funil em vez de ficar escondida.
--
-- Vale para toda mensagem do cliente gravada em conversation_history (sender = 'client'),
-- qualquer que seja o canal (WhatsApp, chat de portal). Mensagem da Clara, da equipe ou nota
-- interna não reabre o lead.
-- Nunca reabre lead marcado como duplicado (motivo_perda = 'duplicado'): ele já foi juntado a
-- outro e não recebe mensagem nova (ver receive-leads e _shared/lead-dedup.ts).
-- O motivo da perda é limpo do lead, mas fica guardado no histórico (lead_eventos, tipo
-- 'retorno'). A troca de etapa também entra no histórico pelo gatilho registrar_evento_lead,
-- como "Sistema".
-- Se algo falhar aqui, a mensagem do cliente é gravada do mesmo jeito (o erro só vira aviso).
--
-- Rollback:
--   drop trigger if exists trg_lead_perdido_volta_ao_escrever on public.conversation_history;
--   drop function if exists public.lead_perdido_volta_ao_escrever();

create or replace function public.lead_perdido_volta_ao_escrever()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  motivo_anterior text;
begin
  if new.sender is distinct from 'client' or new.lead_id is null then
    return new;
  end if;

  begin
    select l.motivo_perda into motivo_anterior
      from public.leads l
     where l.id = new.lead_id
       and l.status = 'perdido'
       and coalesce(l.motivo_perda, '') <> 'duplicado'
       for update;

    if not found then
      return new;
    end if;

    update public.leads
       set status = 'em_contato',
           motivo_perda = null
     where id = new.lead_id;

    if found then
      insert into public.lead_eventos (lead_id, tipo, descricao, valor_anterior, valor_novo, feito_por)
      values (
        new.lead_id,
        'retorno',
        'Cliente voltou a escrever: saiu de Perdido e voltou para Em Contato'
          || coalesce(' (motivo da perda era: ' || motivo_anterior || ')', ''),
        'perdido',
        'em_contato',
        'Sistema'
      );
    end if;
  exception when others then
    raise warning 'lead_perdido_volta_ao_escrever falhou para o lead %: %', new.lead_id, sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function public.lead_perdido_volta_ao_escrever() from public, anon, authenticated;

drop trigger if exists trg_lead_perdido_volta_ao_escrever on public.conversation_history;
create trigger trg_lead_perdido_volta_ao_escrever
  after insert on public.conversation_history
  for each row execute function public.lead_perdido_volta_ao_escrever();
