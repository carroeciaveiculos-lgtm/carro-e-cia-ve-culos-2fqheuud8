-- Central de Ajuda (17/12/2026): artigo do backup diário. Só texto.
-- Pode rodar de novo sem duplicar.

INSERT INTO public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
SELECT
  'Fazer e conferir o backup do sistema',
  '9753df9c-b4bc-4a37-9512-19592eca8ca7'::uuid,
  'Configurações',
  'Menu lateral → Configurações (/admin/configuracoes), aba "Backup"',
  $t$A cópia de segurança de todo o sistema: banco inteiro (leads, estoque, contratos, conversas, usuários) e os arquivos guardados no sistema (PDFs de contratos e documentos). É feita sozinha todo dia às 3h da manhã, criptografada com senha, guardada numa pasta privada da Cloudflare e avisada por e-mail.$t$,
  $t$Ter como recuperar os dados se algo der muito errado (apagamento por engano, invasão, falha do servidor). Soma-se à cópia que o Supabase já faz sozinho por 7 dias, que não guarda os arquivos.$t$,
  $t$Conferir de vez em quando se o último backup está "Concluído". Usar "Fazer backup agora" antes de uma mudança grande no sistema ou quando o e-mail de backup não chegar.$t$,
  $t$1. Abra Configurações e clique na aba "Backup".
2. Veja em "Último backup concluído" a data e o tamanho.
3. Para fazer na hora: clique em "Fazer backup agora". Leva alguns minutos; a lista "Últimos backups" se atualiza sozinha e mostra "Concluído" ou "Falhou".
4. Quando termina, chega o e-mail "Backup do sistema" com o arquivo anexado (se couber) e um link que vale 24 horas. Se falhar, chega o e-mail "Backup do sistema FALHOU".
5. Para abrir o arquivo: instale o 7-Zip no computador, clique com o botão direito no arquivo .7z, "Extrair" e digite a senha do backup.
Observações: a senha NUNCA vai no e-mail; quem perder a senha não consegue abrir nenhum backup. O e-mail tem dados protegidos pela LGPD: não encaminhe. Só é possível pedir um backup a cada 30 minutos. Backups antigos não são apagados.$t$,
  $t$Cargo administrador ou gerente. Senha do backup guardada pela administração.$t$
WHERE NOT EXISTS (
  SELECT 1 FROM public.ajuda_conteudos WHERE titulo = 'Fazer e conferir o backup do sistema'
);
