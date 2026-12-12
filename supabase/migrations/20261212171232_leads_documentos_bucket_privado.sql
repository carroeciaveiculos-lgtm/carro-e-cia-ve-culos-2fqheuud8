-- Documentos que o cliente manda pelo WhatsApp (CNH, comprovante de renda, documento do veículo...).
-- Bucket PRIVADO: só quem já enxerga o lead (regra de cargo da tabela leads) lê o arquivo.
-- A gravação é feita só pela Edge Function receive-leads (service role), por isso não há policy de INSERT.
-- Plano de volta: delete from storage.objects where bucket_id = 'leads-documentos'; delete from storage.buckets where id = 'leads-documentos'; drop policy "leads_documentos_leitura_por_lead" on storage.objects;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'leads-documentos',
  'leads-documentos',
  false,
  20971520,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

-- Caminho do arquivo: <lead_id>/<arquivo>. O subselect em leads passa pela RLS de quem consulta.
create policy "leads_documentos_leitura_por_lead"
on storage.objects for select to authenticated
using (
  bucket_id = 'leads-documentos'
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
  and exists (
    select 1 from public.leads l
    where l.id = (split_part(name, '/', 1))::uuid
  )
);
