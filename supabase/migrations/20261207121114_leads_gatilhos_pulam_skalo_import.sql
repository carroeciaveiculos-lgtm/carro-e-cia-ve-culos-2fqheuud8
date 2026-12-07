-- Importação dos leads do Skalo (07/12/2026): os leads com source = 'skalo_import' não disparam
-- o aviso de lead novo (WhatsApp da equipe) nem a "compra" enviada à Meta ao entrarem.
-- Leads de verdade não mudam. A venda futura de um lead importado (UPDATE para fechado)
-- continua indo para a Meta, por isso o gatilho de compra foi dividido em INSERT e UPDATE.

drop trigger if exists trg_aviso_lead_novo on public.leads;
create trigger trg_aviso_lead_novo
  after insert on public.leads
  for each row
  when (new.source is distinct from 'skalo_import')
  execute function public.notificar_aviso_lead_novo();

drop trigger if exists trigger_notify_lead_fechado on public.leads;
create trigger trigger_notify_lead_fechado
  after update of status on public.leads
  for each row
  execute function public.notify_lead_fechado_capi();
create trigger trigger_notify_lead_fechado_insert
  after insert on public.leads
  for each row
  when (new.source is distinct from 'skalo_import')
  execute function public.notify_lead_fechado_capi();
