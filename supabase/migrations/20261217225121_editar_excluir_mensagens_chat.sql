-- Editar e excluir mensagens no chat de Conversas (pedido da Dryka, 17/12/2026).
--
-- O que muda:
--  * Nota interna escrita pela equipe pode ser EDITADA (o texto antigo fica guardado em
--    texto_original) e EXCLUÍDA. Excluir NÃO apaga a linha: só marca excluida_em/excluida_por,
--    e a tela esconde. Regra da Dryka: nunca apagar de forma permanente.
--  * Mensagem já enviada ao cliente pelo WhatsApp NÃO pode ser editada nem apagada: a API da
--    Meta não oferece isso (o cliente continuaria vendo o texto antigo). Ela só pode ser marcada
--    como corrigida (corrigida_em), quando o atendente manda o texto certo como nova mensagem.
--  * Só a nota com autor conhecido (autor_id) é editável. As notas que os robôs gravam
--    (marcadores da Clara, "atendimento_humano_solicitado", "midia_enviada:..." etc.) ficam
--    de fora: os crons dependem do texto delas.
--
-- Quem pode editar/excluir uma nota: quem escreveu, ou admin_master/gerente.
-- Rotinas do servidor (service_role, sem auth.uid()) não são afetadas pela trava.

alter table public.conversation_history
  add column if not exists autor_id uuid default auth.uid(),
  add column if not exists editada_em timestamptz,
  add column if not exists texto_original text,
  add column if not exists excluida_em timestamptz,
  add column if not exists excluida_por uuid,
  add column if not exists corrigida_em timestamptz;

comment on column public.conversation_history.autor_id is
  'Usuário logado que gravou a linha pelo painel (nulo quando foi robô/servidor).';
comment on column public.conversation_history.texto_original is
  'Texto como foi escrito na primeira vez, guardado na primeira edição.';
comment on column public.conversation_history.excluida_em is
  'Nota escondida da tela. A linha continua no banco (nunca apagar de verdade).';
comment on column public.conversation_history.corrigida_em is
  'Mensagem enviada ao cliente que o atendente corrigiu mandando uma nova.';

create or replace function public.conversation_history_trava_edicao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pode_nota boolean;
begin
  -- Servidor (service_role) e migrations: sem usuário logado, sem trava.
  if v_uid is null then
    return new;
  end if;

  -- Gravação nova pelo painel: o autor é sempre quem está logado (não dá para se passar
  -- por outro) e ninguém nasce editada/excluída/corrigida.
  if tg_op = 'INSERT' then
    new.autor_id := v_uid;
    new.texto_original := null;
    new.editada_em := null;
    new.excluida_em := null;
    new.excluida_por := null;
    new.corrigida_em := null;
    return new;
  end if;

  -- Campos que identificam a mensagem nunca mudam pelo painel.
  if new.lead_id is distinct from old.lead_id
     or new.sender is distinct from old.sender
     or new.created_at is distinct from old.created_at
     or new.wamid is distinct from old.wamid
     or new.autor_id is distinct from old.autor_id
     or new.texto_original is distinct from old.texto_original
     or new.editada_em is distinct from old.editada_em
     or new.excluida_por is distinct from old.excluida_por
     or new.status_envio is distinct from old.status_envio
     or new.status_em is distinct from old.status_em
     or new.erro_codigo is distinct from old.erro_codigo
     or new.erro_texto is distinct from old.erro_texto
     or new.reacao is distinct from old.reacao then
    raise exception 'Esta informação da mensagem não pode ser alterada.';
  end if;

  -- coalesce: um NULL aqui viraria "pode" no IF NOT abaixo (achado no teste local).
  v_pode_nota := coalesce(
    old.sender = 'internal_note'
      and old.autor_id is not null
      and old.excluida_em is null
      and (old.autor_id = v_uid
           or coalesce(public.usuario_tem_nivel(array['admin_master', 'gerente']), false)),
    false);

  -- Editar o texto: só nota da equipe.
  if new.message_text is distinct from old.message_text then
    if not v_pode_nota then
      raise exception 'Só dá para editar nota interna escrita por você.';
    end if;
    if length(btrim(new.message_text)) = 0 then
      raise exception 'A nota não pode ficar vazia.';
    end if;
    new.texto_original := coalesce(old.texto_original, old.message_text);
    new.editada_em := now();
  end if;

  -- Excluir (esconder): só nota da equipe, e não tem volta pelo painel.
  if new.excluida_em is distinct from old.excluida_em then
    if old.excluida_em is not null or new.excluida_em is null or not v_pode_nota then
      raise exception 'Só dá para excluir nota interna escrita por você.';
    end if;
    new.excluida_em := now();
    new.excluida_por := v_uid;
  end if;

  -- Marcar como corrigida: só mensagem que a equipe mandou ao cliente.
  if new.corrigida_em is distinct from old.corrigida_em then
    if old.sender <> 'human' or old.corrigida_em is not null or new.corrigida_em is null then
      raise exception 'Só dá para corrigir mensagem enviada pela equipe.';
    end if;
    new.corrigida_em := now();
  end if;

  return new;
end;
$$;

revoke all on function public.conversation_history_trava_edicao() from public, anon, authenticated;

drop trigger if exists conversation_history_trava_edicao on public.conversation_history;
create trigger conversation_history_trava_edicao
  before insert or update on public.conversation_history
  for each row execute function public.conversation_history_trava_edicao();
