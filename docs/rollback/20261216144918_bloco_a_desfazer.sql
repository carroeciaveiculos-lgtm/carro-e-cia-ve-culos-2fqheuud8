-- DESFAZ a migration 20261216143000_bloco_a_fechar_acesso_visitante.sql.
-- Só usar se algo do painel/site quebrar depois do Bloco A. Recria exatamente
-- as regras e permissões que existiam em 16/12/2026 (conferidas no banco).
-- Fica fora de supabase/migrations de propósito, para não ser aplicado sozinho.

drop policy if exists "documentos_veiculos_select_equipe" on storage.objects;
create policy "Public Access" on storage.objects for select to public
  using (bucket_id = any (array['documentos-veiculos'::text, 'contratos-consignacao'::text, 'logos-e-imagens'::text]));
create policy "public_read_propostas_geradas" on storage.objects for select to public
  using (bucket_id = 'propostas-geradas'::text);
create policy "allow service role write xp9rus_0" on storage.objects for insert to public
  with check (bucket_id = 'veiculos'::text);
create policy "allow service role write xp9rus_1" on storage.objects for update to public
  using (bucket_id = 'veiculos'::text);

create policy "allow_all_veiculos_cache" on public.veiculos_cache for all to public using (true) with check (true);
create policy "public_read_ai_prompts_config" on public.ai_prompts_config for select to anon using (true);
create policy "allow_anon_update_simulacoes" on public.simulacoes for update to anon using (true) with check (true);
create policy "allow_insert" on public.wm_sync_test_results for insert to public with check (true);
create policy "allow_read" on public.wm_sync_test_results for select to public using (true);

grant execute on function public.get_platform_sync_dashboard(text) to public, anon, authenticated;
grant execute on function public.get_veiculos_publicados_plataforma(text) to public, anon, authenticated;
grant execute on function public.get_wm_dashboard(uuid) to public, anon, authenticated;
grant execute on function public.auto_retry_stuck_ml_listings() to public, anon, authenticated;
grant execute on function public.get_or_create_conversa(uuid, text, text, text, text) to public, anon, authenticated;
grant execute on function public.replace_storage_url(text, text) to public, anon, authenticated;
grant execute on function public.handle_internal_note_notification() to public, anon, authenticated;
grant execute on function public.handle_lead_status_notification() to public, anon, authenticated;
grant execute on function public.leads_guarda_responsavel() to public, anon, authenticated;
grant execute on function public.notify_new_vehicle_trigger() to public, anon, authenticated;
grant execute on function public.registrar_evento_lead() to public, anon, authenticated;
grant execute on function public.registrar_historico_ai_prompt() to public, anon, authenticated;
grant execute on function public.trigger_articles_version_insert() to public, anon, authenticated;
grant execute on function public.trigger_pages_version_insert() to public, anon, authenticated;
grant execute on function public.rls_auto_enable() to public, anon, authenticated;
