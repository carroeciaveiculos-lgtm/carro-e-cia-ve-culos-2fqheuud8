-- Central de Ajuda (13/12/2026): atualiza a frase do artigo "Aviso de LGPD da Clara nas conversas" (opção 3 escolhida pela Adriana).
-- Plano de volta: reaplicar o texto da migration 20261212230431_artigo_ajuda_aviso_lgpd_da_clara.sql.
update public.ajuda_conteudos
set o_que_e = replace(o_que_e, '"Fique tranquilo(a), seus dados são 100% protegidos pela LGPD."', '"Fique tranquilo(a), seus dados são tratados conforme a LGPD e usados só para analisar sua proposta."'),
    como_utilizar = replace(replace(como_utilizar, 'a frase diz que os dados são protegidos pela LGPD; ela não explica para que os dados serão usados nem como pedir a exclusão.', 'a frase informa a finalidade (analisar a proposta), mas não diz como pedir a exclusão dos dados nem por quanto tempo ficam guardados.'), 'Confirme o texto final', 'Confirme o texto final')
where titulo = 'Aviso de LGPD da Clara nas conversas';
