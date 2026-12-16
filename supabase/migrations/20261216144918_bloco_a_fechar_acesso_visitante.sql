-- Bloco A da auditoria de acesso (16/12/2026, autorizado pela Adriana):
-- fecha para o VISITANTE SEM LOGIN (papel anon) o que só a equipe deveria ver.
-- NÃO mexe em public.veiculos (fica com a thread "Compartilhar veículo do estoque").
-- Não muda nada do que a equipe logada já vê (isso é o Bloco B).

-- 1. Arquivos (Storage) -------------------------------------------------------

-- "Public Access" liberava leitura/listagem de documentos-veiculos,
-- contratos-consignacao e logos-e-imagens para qualquer pessoa.
drop policy if exists "Public Access" on storage.objects;

-- A equipe continua lendo documentos-veiculos pela API (contratos já tem
-- auth_select_contratos_consignacao; logos tem leitura pública própria).
create policy "documentos_veiculos_select_equipe" on storage.objects
  for select to authenticated
  using (bucket_id = 'documentos-veiculos');

-- Propostas: tira a listagem pública. Os links públicos já enviados continuam
-- abrindo (a pasta segue pública); só não dá mais para listar os arquivos.
drop policy if exists "public_read_propostas_geradas" on storage.objects;

-- Pasta veiculos: visitante podia enviar e substituir arquivos.
drop policy if exists "allow service role write xp9rus_0" on storage.objects;
drop policy if exists "allow service role write xp9rus_1" on storage.objects;

-- 2. Tabelas -----------------------------------------------------------------

-- Cadastro de placas: visitante lia, alterava e apagava.
-- A equipe segue com allow_auth_all_veiculos_cache e as demais.
drop policy if exists "allow_all_veiculos_cache" on public.veiculos_cache;

-- Regras da Clara: só o painel e o servidor leem.
drop policy if exists "public_read_ai_prompts_config" on public.ai_prompts_config;

-- Simulações: visitante continua podendo ENVIAR (simulador do site), não alterar.
drop policy if exists "allow_anon_update_simulacoes" on public.simulacoes;

-- Resultados de teste da Webmotors: nenhum código usa; só o servidor.
drop policy if exists "allow_insert" on public.wm_sync_test_results;
drop policy if exists "allow_read" on public.wm_sync_test_results;

-- 3. Funções do banco chamáveis sem login ---------------------------------------
-- Ficam liberadas ao visitante só: increment_page_view (contador do site),
-- usuario_tem_nivel e usuario_em_setor (usadas dentro das regras de acesso).

-- Usadas pelo painel: tira do visitante, mantém para a equipe.
revoke execute on function public.get_platform_sync_dashboard(text) from public, anon;
revoke execute on function public.get_veiculos_publicados_plataforma(text) from public, anon;
revoke execute on function public.get_wm_dashboard(uuid) from public, anon;
grant execute on function public.get_platform_sync_dashboard(text) to authenticated, service_role;
grant execute on function public.get_veiculos_publicados_plataforma(text) to authenticated, service_role;
grant execute on function public.get_wm_dashboard(uuid) to authenticated, service_role;

-- Usadas só pelo servidor (service_role) ou por cron.
revoke execute on function public.auto_retry_stuck_ml_listings() from public, anon, authenticated;
revoke execute on function public.get_or_create_conversa(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.replace_storage_url(text, text) from public, anon, authenticated;
grant execute on function public.auto_retry_stuck_ml_listings() to service_role;
grant execute on function public.get_or_create_conversa(uuid, text, text, text, text) to service_role;
grant execute on function public.replace_storage_url(text, text) to service_role;

-- Funções de gatilho: o banco não confere EXECUTE quando o gatilho dispara,
-- então ninguém precisa chamá-las pela API.
revoke execute on function public.handle_internal_note_notification() from public, anon, authenticated;
revoke execute on function public.handle_lead_status_notification() from public, anon, authenticated;
revoke execute on function public.leads_guarda_responsavel() from public, anon, authenticated;
revoke execute on function public.notify_new_vehicle_trigger() from public, anon, authenticated;
revoke execute on function public.registrar_evento_lead() from public, anon, authenticated;
revoke execute on function public.registrar_historico_ai_prompt() from public, anon, authenticated;
revoke execute on function public.trigger_articles_version_insert() from public, anon, authenticated;
revoke execute on function public.trigger_pages_version_insert() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
