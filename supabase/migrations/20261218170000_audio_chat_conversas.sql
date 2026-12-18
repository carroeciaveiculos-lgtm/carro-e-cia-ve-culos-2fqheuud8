-- 18/12/2026 (pedido da Adriana): áudio no chat de Conversas.
-- 1) leads.preferencia_resposta: o cliente pediu para a IA responder em áudio ou em texto.
-- 2) conversation_history.audio_caminho: arquivo do áudio (do cliente ou gravado pela equipe) no
--    bucket PRIVADO leads-documentos, em "<lead_id>/<arquivo>". A leitura já é protegida pela policy
--    leads_documentos_leitura_por_lead (só quem enxerga o lead gera o link). O texto da mensagem
--    não muda (a transcrição continua em message_text), então nada que lê o histórico é afetado.
-- 3) o bucket passa a aceitar áudio (OGG, MP3, M4A, AAC, AMR). Continua privado, limite de 20 MB.
-- Plano de volta:
--   alter table public.leads drop column if exists preferencia_resposta;
--   alter table public.conversation_history drop column if exists audio_caminho;
--   update storage.buckets set allowed_mime_types = array['application/pdf','image/jpeg','image/png',
--     'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
--   where id = 'leads-documentos';

alter table public.leads
  add column if not exists preferencia_resposta text
  check (preferencia_resposta in ('audio', 'texto'));

comment on column public.leads.preferencia_resposta is
  'Como o cliente pediu para receber as respostas da IA: audio, texto ou nulo (segue o formato da mensagem dele).';

alter table public.conversation_history
  add column if not exists audio_caminho text
  check (audio_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_.-]+$');

comment on column public.conversation_history.audio_caminho is
  'Áudio desta mensagem no bucket privado leads-documentos (<lead_id>/<arquivo>).';

update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/amr'
]
where id = 'leads-documentos';
