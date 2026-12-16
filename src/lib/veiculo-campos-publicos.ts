// 16/12/2026 — INCIDENTE LGPD. O visitante do site (sem login) só pode ler estas colunas de
// `veiculos`: a migration 20261216140100_veiculos_colunas_publicas_visitante.sql tira dele a
// leitura de proprietario_* (CPF, RG, endereço, telefones...), placa, chassi, renavam,
// preco_minimo, notas_internas, responsavel_id e alterado_por.
//
// Por isso as telas PÚBLICAS nunca usam select('*') em veiculos: o banco recusaria o pedido
// inteiro ("permission denied for column"). Usem esta lista, ou uma parte dela.
// Coluna nova que o site público precise mostrar: acrescentar aqui E num GRANT novo no banco.
export const VEICULO_CAMPOS_PUBLICOS =
  'id, marca, modelo, versao, ano_fabricacao, ano_modelo, cor, quilometragem, cambio, combustivel, portas, final_placa, ipva_pago, preco_venda, valor_fipe, status, is_consignado, descricao, diferenciais, fotos, video_url, publicado_olx, publicado_webmotors, publicado_icarros, created_at, updated_at, preco_classificados, is_zero_km, categoria, destaque, publicado_mercadolivre, publicado_napista, caracteristicas, visualizacoes_site, cliques_whatsapp, nao_exibir_km, mesma_obs_classificados, fipe_ref, info_personalizadas, combustivel_sintetico, categoria_sintetica, qrcode_url, exibir_no_site, codigo_fipe, url_fipe, mes_referencia, slug, em_preparacao, direcao, cilindrada, ml_listing_type, elegivel_portais, ad_types, requires_review, videos, wm_ipva_pago, wm_licenciado, wm_garantia_fabrica, wm_unico_dono, wm_blindado, wm_kit_gas, wm_adaptado_deficiente, wm_veiculo_troca, preco_revenda, wm_alienado, wm_revisado_oficina, wm_revisoes_concessionaria, adaptado_deficientes, alienado, blindado, garantia_fabrica, licenciado, revisado_oficina, revisoes_concessionaria, unico_dono, garantia, laudo_cautelar, tag_promocional, busca_normalizada, alterado_em, data_venda, descricao_webmotors, fotos_criativo, criativo_gerado_em, criativo_dados, lugares, data_devolucao, entrada_estoque_em'
