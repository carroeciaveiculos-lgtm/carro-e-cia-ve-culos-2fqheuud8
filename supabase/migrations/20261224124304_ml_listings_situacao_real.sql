-- 24/12/2026 (Dryka autorizou a conferência diária do Mercado Livre): guarda a situação que o próprio
-- Mercado Livre informa, com o motivo. Preenchido pela function ml-conferir-anuncios.
-- Só acrescenta colunas; as políticas de ml_listings (equipe ativa) continuam valendo.
alter table public.ml_listings
  add column if not exists situacao_ml text,
  add column if not exists motivo_ml text,
  add column if not exists encerrado_em timestamptz,
  add column if not exists conferido_em timestamptz;
