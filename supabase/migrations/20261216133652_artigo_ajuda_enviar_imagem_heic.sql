-- 16/12/2026: Central de Ajuda explica o botão "Enviar imagem" do Conversador e a foto HEIC (PR #170).
-- Só texto; não repete se já tiver sido aplicado.
update public.ajuda_conteudos
set como_utilizar = replace(
  como_utilizar,
  'O botão de imagem envia foto.',
  'O botão de imagem ("Enviar imagem") manda uma foto ao cliente pelo WhatsApp: clique nele, escolha a foto no computador ou no celular e ela é enviada na hora. Aceita JPG, PNG e também HEIC/HEIF (o formato das fotos do iPhone, desde 16/12/2026). A foto HEIC é convertida para JPG no próprio navegador antes de sair, porque o WhatsApp só aceita JPG ou PNG; leva poucos segundos e o ícone fica girando enquanto isso. Se aparecer "Não foi possível converter a foto HEIC", tente outra foto ou envie em JPG.'
)
where id = 'fc2637e9-8d42-4021-b01c-00108961512a'
  and como_utilizar like '%O botão de imagem envia foto.%';
