-- PASSO 2b — visibilidade por cargo (RLS). Aplicado em 11/12/2026 com "autorizo" da Adriana, depois de ensaio completo.
-- Antes: qualquer usuário logado lê e altera TODOS os leads e tudo ligado a eles.
-- Depois:
--   admin_master e gerente  -> veem e mexem em todos os leads.
--   operador                -> só os leads em que ele é o responsável.
--   bloqueado / sem cadastro -> nada.
--   Lead sem dono           -> só gerente e administrador veem.
-- As tabelas ligadas ao lead seguem o lead. Edge Functions usam service role e não são afetadas.
-- ROLLBACK no rodapé.

-- LEADS -----------------------------------------------------------------------------------------
drop policy if exists allow_auth_all_leads on public.leads;

create policy leads_select_por_cargo on public.leads
  for select to authenticated
  using (
    (select public.usuario_tem_nivel(array['admin_master', 'gerente']))
    or (responsavel_id = (select auth.uid()) and (select public.usuario_tem_nivel(array['operador'])))
  );

create policy leads_insert_por_cargo on public.leads
  for insert to authenticated
  with check ((select public.usuario_tem_nivel(array['admin_master', 'gerente', 'operador'])));

create policy leads_update_por_cargo on public.leads
  for update to authenticated
  using (
    (select public.usuario_tem_nivel(array['admin_master', 'gerente']))
    or (responsavel_id = (select auth.uid()) and (select public.usuario_tem_nivel(array['operador'])))
  )
  with check (
    (select public.usuario_tem_nivel(array['admin_master', 'gerente']))
    or (responsavel_id = (select auth.uid()) and (select public.usuario_tem_nivel(array['operador'])))
  );

create policy leads_delete_gestao on public.leads
  for delete to authenticated
  using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));

-- TABELAS LIGADAS AO LEAD ------------------------------------------------------------------------
-- "Posso ver o lead" = o SELECT em leads (que já aplica a regra acima) devolve a linha.

drop policy if exists allow_auth_all_conversation_history on public.conversation_history;
create policy conversation_history_por_lead on public.conversation_history
  for all to authenticated
  using (exists (select 1 from public.leads l where l.id = conversation_history.lead_id))
  with check (exists (select 1 from public.leads l where l.id = conversation_history.lead_id));

drop policy if exists allow_auth_all_internal_notes on public.internal_notes;
create policy internal_notes_por_lead on public.internal_notes
  for all to authenticated
  using (exists (select 1 from public.leads l where l.id = internal_notes.lead_id))
  with check (exists (select 1 from public.leads l where l.id = internal_notes.lead_id));

drop policy if exists allow_auth_all_followups on public.followups;
drop policy if exists authenticated_all_followups on public.followups;
create policy followups_por_lead on public.followups
  for all to authenticated
  using (exists (select 1 from public.leads l where l.id = followups.lead_id))
  with check (exists (select 1 from public.leads l where l.id = followups.lead_id));

drop policy if exists allow_auth_all_lead_tags on public.lead_tags;
create policy lead_tags_por_lead on public.lead_tags
  for all to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_tags.lead_id))
  with check (exists (select 1 from public.leads l where l.id = lead_tags.lead_id));

drop policy if exists allow_auth_all_agendamentos_visita on public.agendamentos_visita;
create policy agendamentos_visita_por_lead on public.agendamentos_visita
  for all to authenticated
  using (exists (select 1 from public.leads l where l.id = agendamentos_visita.lead_id))
  with check (exists (select 1 from public.leads l where l.id = agendamentos_visita.lead_id));

drop policy if exists lead_eventos_select_auth on public.lead_eventos;
create policy lead_eventos_select_por_lead on public.lead_eventos
  for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_eventos.lead_id));

-- =========================== ROLLBACK (volta ao estado de antes) ===========================
--   drop policy if exists leads_select_por_cargo on public.leads;
--   drop policy if exists leads_insert_por_cargo on public.leads;
--   drop policy if exists leads_update_por_cargo on public.leads;
--   drop policy if exists leads_delete_gestao on public.leads;
--   create policy allow_auth_all_leads on public.leads for all to authenticated using (true) with check (true);
--   drop policy if exists conversation_history_por_lead on public.conversation_history;
--   create policy allow_auth_all_conversation_history on public.conversation_history for all to authenticated using (true) with check (true);
--   drop policy if exists internal_notes_por_lead on public.internal_notes;
--   create policy allow_auth_all_internal_notes on public.internal_notes for all to authenticated using (true) with check (true);
--   drop policy if exists followups_por_lead on public.followups;
--   create policy allow_auth_all_followups on public.followups for all to authenticated using (true) with check (true);
--   create policy authenticated_all_followups on public.followups for all to authenticated using (true) with check (true);
--   drop policy if exists lead_tags_por_lead on public.lead_tags;
--   create policy allow_auth_all_lead_tags on public.lead_tags for all to authenticated using (true) with check (true);
--   drop policy if exists agendamentos_visita_por_lead on public.agendamentos_visita;
--   create policy allow_auth_all_agendamentos_visita on public.agendamentos_visita for all to authenticated using (true) with check (true);
--   drop policy if exists lead_eventos_select_por_lead on public.lead_eventos;
--   create policy lead_eventos_select_auth on public.lead_eventos for select to authenticated using (true);
