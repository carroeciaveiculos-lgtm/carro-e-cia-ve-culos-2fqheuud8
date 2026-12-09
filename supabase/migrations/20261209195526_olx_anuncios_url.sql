-- Guarda o link público do anúncio na OLX (devolvido pela consulta de status). Só acrescenta coluna; não mexe em dados.
alter table public.olx_anuncios add column if not exists url text;
comment on column public.olx_anuncios.url is 'Link público do anúncio na OLX, preenchido pela ação status do olx-sync.';
