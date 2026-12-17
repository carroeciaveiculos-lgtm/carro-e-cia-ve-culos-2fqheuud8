# Backup diário do sistema (17/12/2026)

Pedido da Adriana (17/12/2026): botão no CRM para backup automático, enviado por e-mail.
Decisões dela no mesmo dia: manter o backup diário do Supabase (plano pago, 7 dias), **sem PITR**,
e somar uma cópia própria no Cloudflare R2 que inclui os **arquivos** (PDFs), que o Supabase não guarda.
E-mail de destino: o que ela indicou no pedido (segredo `BACKUP_EMAIL_DESTINO`, não fica no código,
porque o repositório é público). Ela foi avisada do risco de LGPD de mandar a base para fora da empresa.

## Peças

| Peça                | Onde                                                                                 | O que faz                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Robô                | `.github/workflows/backup-diario.yml`                                                | 03:17 de Brasília, todo dia. Copia banco (cargos, estrutura, dados, pelo Supabase CLI 3.7.0) + todos os arquivos do Storage, cria `.7z` AES-256 com nomes escondidos (`-mhe=on`), testa a abertura, sobe para o R2 privado e confere o tamanho |
| Download do Storage | `scripts/backup/baixar-storage.mjs`                                                  | Baixa todos os buckets; só imprime contagens                                                                                                                                                                                                   |
| Registro + e-mail   | function `backup-aviso` (`verify_jwt=false`)                                         | `inicio`/`fim`/`erro` em `backups_execucoes`; e-mail pelo Resend: anexo se ≤ 17 MB, link assinado de 24 h sempre; falha gera e-mail curto                                                                                                      |
| Botão               | function `backup-agora` (`verify_jwt=true`) + `src/components/admin/BackupPanel.tsx` | Configurações → aba Backup (só admin/gerente). Bloqueia 2º pedido em 30 min                                                                                                                                                                    |
| Histórico           | tabela `backups_execucoes` (migration `20261217160000`)                              | Só admin/gerente leem; ninguém do painel grava                                                                                                                                                                                                 |
| Ajuda               | migration `20261217160100`                                                           | Artigo "Fazer e conferir o backup do sistema"                                                                                                                                                                                                  |

## Limites verificados (17/12/2026)

- Supabase: backup diário só em plano pago (Pro 7 dias); **não inclui objetos do Storage**.
  PITR ~US$ 100/mês (7 dias). https://supabase.com/docs/guides/platform/backups
- Método do dump: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- Resend: 40 MB por e-mail após Base64. https://resend.com/docs/api-reference/emails/send-email
- Gmail pessoal: 25 MB (https://support.google.com/mail/answer/6584). Bloqueia arquivo compactado
  com senha que contenha outro compactado (https://support.google.com/mail/answer/6590): por isso
  o `.7z` leva os `.sql` e os PDFs soltos, nunca um `.zip` dentro.
- Brevo transacional: 20 MB (https://help.brevo.com/hc/en-us/articles/4402811730962). Não usado.
- R2: 10 GB grátis/mês (https://developers.cloudflare.com/r2/pricing/).
- Tamanho em 17/12: banco 106 MB (public 36 MB, ~16 MB de logs); Storage 70 arquivos, 8 MB.

## Segredos

GitHub (Settings → Secrets → Actions): `SUPABASE_DB_URL` (string do **Session pooler**, o runner
do GitHub não tem IPv6), `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_SENHA` (12+ caracteres, mínimo pedido pela Adriana em 17/12; quem perder,
perde o backup), `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY`, `R2_BACKUP_ENDPOINT`.
Variável opcional `R2_BACKUP_BUCKET` (padrão `carroecia-backups`).

Supabase (Edge Functions → Secrets): `GITHUB_BACKUP_TOKEN` (token fino só deste repositório,
permissão **Actions: escrita**), `BACKUP_EMAIL_DESTINO`, `R2_BACKUP_ACCESS_KEY_ID`,
`R2_BACKUP_SECRET_ACCESS_KEY`, `R2_BACKUP_ENDPOINT` (ou cai no `R2_ENDPOINT`), opcional
`R2_BACKUP_BUCKET`. `RESEND_API_KEY` já existe.

Bucket R2 `carroecia-backups`: **privado**, sem domínio público, token só desse bucket. Nunca usar o
bucket das imagens do site (`carroeciamotors-imagens` é público por `imagens.carroeciamotors.com.br`).

## Regras

- Repositório público: nenhum passo imprime nome de arquivo ou dado; sem `set -x`; sem `upload-artifact`.
- Nada apaga backup antigo (regra da Adriana: nunca apagar permanentemente). ~10 MB/dia cabe no
  grátis do R2 por anos; se um dia precisar limpar, pedir a ela.
- Antes dos segredos existirem, o agendamento só avisa e sai sem erro (não manda e-mail de falha toda noite).
- Ensaio: Actions → Backup diario → Run workflow → `ensaio` marcado. Faz e mede tudo, não sobe nem envia.

## Como restaurar (resumo)

1. Baixar o `.7z` (link do e-mail ou painel da Cloudflare → R2 → `carroecia-backups`).
2. Abrir com 7-Zip e a `BACKUP_SENHA`. Conferir o SHA-256 do e-mail antes.
3. Banco: seguir o guia oficial de restauração (link acima): `roles.sql`, `schema.sql`, `data.sql` com `psql`.
4. Arquivos: pasta `arquivos/<bucket>/...`, reenviar para os buckets.
   Restauração mexe em produção: só com autorização expressa.

## Becos sem saída

- Edge Function não roda `pg_dump`: por isso o dump é no GitHub Actions.
- PITR não guarda arquivos do Storage e custa ~US$ 100/mês: recusado por ela em 17/12.
