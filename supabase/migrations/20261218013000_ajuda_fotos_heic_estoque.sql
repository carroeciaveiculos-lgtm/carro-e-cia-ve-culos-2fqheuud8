-- Central de Ajuda: fotos HEIC (iPhone) no cadastro do estoque (18/12/2026).
-- Só acrescenta um bloco ao artigo "Fotos, vídeo e roteiro de 20 fotos do veículo".
-- Não repete se o bloco já estiver lá.
update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\n\nAtualização de 18/12/2026 — fotos do iPhone (HEIC):\n- O iPhone salva as fotos no formato HEIC, que o Chrome, o Edge e o Android não mostram. Agora o sistema converte para JPG sozinho.\n- Pelo botão "Fotos" ou "Upload em Lote": pode escolher a foto HEIC normalmente; ela vira JPG antes de ser guardada.\n- Pelo "Sync Drive" ou num cadastro que já tem fotos HEIC: ao abrir o veículo, aparece a faixa amarela "Convertendo fotos do iPhone (HEIC) para JPG: X de Y". Pode continuar usando o cadastro. Ao terminar, cada foto fica no mesmo lugar da lista (a capa continua capa) e o aviso diz quantas foram convertidas.\n- Se alguma não converter, ela continua em HEIC: feche e abra o cadastro de novo para tentar outra vez.\n- Para as fotos já saírem em JPG do iPhone: Ajustes > Câmera > Formatos > "Mais compatível".',
    updated_at = now()
where id = 'eb3a52e6-5188-4bcc-b416-474e71b630dc'
  and position('fotos do iPhone (HEIC)' in como_utilizar) = 0;
