-- APLICADA em 16/12/2026 14:39 UTC (versão real 20261216143904), depois do deploy do PR #174.
--
-- 16/12/2026 — INCIDENTE LGPD. APLICAR SÓ DEPOIS que o site publicado já estiver
-- com o código deste mesmo PR (as telas públicas deixaram de pedir select('*') e passaram a
-- pedir VEICULO_CAMPOS_PUBLICOS, de src/lib/veiculo-campos-publicos.ts). Se aplicar antes, a
-- página do veículo e a vitrine da home quebram (erro "permission denied for column").
--
-- allow_anon_select_veiculos deixava o visitante ler TODAS as
-- colunas dos veículos à venda no site, inclusive os dados do proprietário. RLS escolhe linhas,
-- não colunas — quem esconde coluna é o GRANT. Aqui o papel anon (visitante sem login) perde a
-- leitura da tabela inteira e ganha de volta só as colunas do anúncio.
--
-- Ficam FORA para o visitante: proprietario_* (22 colunas), placa, chassi, chassi_completo,
-- renavam, preco_minimo, notas_internas, responsavel_id, alterado_por.
-- Quem está logado (papel authenticated) não muda nada.
--
-- ATENÇÃO para o futuro: coluna NOVA em veiculos nasce invisível para o visitante. Se o site
-- público precisar dela, acrescente aqui num GRANT novo E em VEICULO_CAMPOS_PUBLICOS.
--
-- Resíduo conhecido: busca_normalizada continua liberada porque a busca do /estoque filtra por
-- ela, e ela contém o texto da placa dos veículos à venda (só placa, sem dado do proprietário).
--
-- Para desfazer: grant select on public.veiculos to anon;

revoke select on public.veiculos from anon;

grant select (
  id,
  marca,
  modelo,
  versao,
  ano_fabricacao,
  ano_modelo,
  cor,
  quilometragem,
  cambio,
  combustivel,
  portas,
  final_placa,
  ipva_pago,
  preco_venda,
  valor_fipe,
  status,
  is_consignado,
  descricao,
  diferenciais,
  fotos,
  video_url,
  publicado_olx,
  publicado_webmotors,
  publicado_icarros,
  created_at,
  updated_at,
  preco_classificados,
  is_zero_km,
  categoria,
  destaque,
  publicado_mercadolivre,
  publicado_napista,
  caracteristicas,
  visualizacoes_site,
  cliques_whatsapp,
  nao_exibir_km,
  mesma_obs_classificados,
  fipe_ref,
  info_personalizadas,
  combustivel_sintetico,
  categoria_sintetica,
  qrcode_url,
  exibir_no_site,
  codigo_fipe,
  url_fipe,
  mes_referencia,
  slug,
  em_preparacao,
  direcao,
  cilindrada,
  ml_listing_type,
  elegivel_portais,
  ad_types,
  requires_review,
  videos,
  wm_ipva_pago,
  wm_licenciado,
  wm_garantia_fabrica,
  wm_unico_dono,
  wm_blindado,
  wm_kit_gas,
  wm_adaptado_deficiente,
  wm_veiculo_troca,
  preco_revenda,
  wm_alienado,
  wm_revisado_oficina,
  wm_revisoes_concessionaria,
  adaptado_deficientes,
  alienado,
  blindado,
  garantia_fabrica,
  licenciado,
  revisado_oficina,
  revisoes_concessionaria,
  unico_dono,
  garantia,
  laudo_cautelar,
  tag_promocional,
  busca_normalizada,
  alterado_em,
  data_venda,
  descricao_webmotors,
  fotos_criativo,
  criativo_gerado_em,
  criativo_dados,
  lugares,
  data_devolucao,
  entrada_estoque_em
) on public.veiculos to anon;
