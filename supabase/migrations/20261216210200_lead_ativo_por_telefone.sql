-- 16/12/2026 (Dryka, "autorizo toda a lista única e a sua sugestão"): botão "Iniciar nova
-- conversa" do Conversador, como no Skalo. Antes de criar um lead novo pelo telefone digitado,
-- o painel pergunta se esse número já é um lead ATIVO (não fechado nem perdido), com e sem o
-- 9º dígito. O operador só enxerga os leads dele (regra de leads por cargo), então sem esta
-- consulta ele criaria um lead DUPLICADO de um cliente que já é de outro vendedor.
--
-- Devolve no máximo 1 linha: o id do lead (não é dado pessoal) e se quem pergunta pode abrir
-- esse lead. Nunca devolve nome, telefone ou dono. Só funcionário ativo consegue chamar.

create or replace function public.lead_ativo_por_telefone(p_telefone text)
returns table (lead_id uuid, posso_abrir boolean)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  d text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  variantes text[];
begin
  if not public.eh_funcionario_ativo() then
    return;
  end if;
  if length(d) in (10, 11) then
    d := '55' || d;
  end if;
  if length(d) < 12 or length(d) > 13 then
    return;
  end if;
  variantes := array[d];
  -- 55 + DDD + 9 + 8 dígitos  <->  55 + DDD + 8 dígitos (o WhatsApp às vezes manda sem o 9)
  if length(d) = 13 and substr(d, 5, 1) = '9' then
    variantes := variantes || (substr(d, 1, 4) || substr(d, 6));
  elsif length(d) = 12 then
    variantes := variantes || (substr(d, 1, 4) || '9' || substr(d, 5));
  end if;

  return query
    select l.id,
           (public.usuario_tem_nivel(array['admin_master', 'gerente'])
             or (l.responsavel_id = auth.uid() and public.usuario_tem_nivel(array['operador'])))
      from public.leads l
     where l.telefone = any (variantes)
       and coalesce(l.status, '') not in ('fechado', 'perdido')
     order by l.created_at desc
     limit 1;
end;
$$;

revoke all on function public.lead_ativo_por_telefone(text) from public, anon;
grant execute on function public.lead_ativo_por_telefone(text) to authenticated;

-- Para desfazer:
--   drop function if exists public.lead_ativo_por_telefone(text);
