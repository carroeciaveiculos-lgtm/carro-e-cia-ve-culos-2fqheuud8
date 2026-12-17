import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { S3Client, GetObjectCommand } from 'npm:@aws-sdk/client-s3@3'
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@3'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { constantTimeEqual } from '../_shared/hmac-validator.ts'
import { isInternalRequestAuthorized } from '../_shared/internal-auth.ts'

// Backup diário (17/12/2026). Chamada SÓ pelo robô do GitHub
// (.github/workflows/backup-diario.yml), com a chave de serviço em x-backup-key
// ou o x-internal-secret. Visitante e painel não entram.
//
// acao 'inicio' → cria/atualiza a linha em backups_execucoes (status rodando)
// acao 'fim'    → grava tamanho/arquivo e manda o e-mail (anexo criptografado
//                 até LIMITE_ANEXO; acima disso, só o link de 24 h)
// acao 'erro'   → grava o erro e manda e-mail curto avisando a falha
// Ensaio (ensaio=true) nunca manda e-mail.
//
// O e-mail nunca leva dado de cliente nem a senha do arquivo. Destino no
// segredo BACKUP_EMAIL_DESTINO (o repositório é público). Ver docs/backup-diario.md.

const REMETENTE = 'Carro e Cia Veículos <vendas@carroeciamotors.com.br>'
// Gmail pessoal recebe até 25 MB e o anexo cresce ~37% no envio (Base64).
const LIMITE_ANEXO = 17 * 1024 * 1024
const VALIDADE_LINK_S = 24 * 60 * 60

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

// Aceita a chave de serviço em qualquer formato (JWT antigo "service_role" ou a
// chave nova "sb_secret_..."), enviada em x-backup-key. Em vez de comparar com
// SUPABASE_SERVICE_ROLE_KEY (que é a antiga e não bate com a nova — 401 do 1º
// ensaio, 17/12), pergunta ao Auth do próprio projeto se a chave abre a área de
// administração. Só chave de serviço válida passa.
async function autorizado(req: Request): Promise<boolean> {
  if (isInternalRequestAuthorized(req)) return true
  const chave = req.headers.get('x-backup-key') ?? ''
  const esperado = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!chave) return false
  if (esperado && constantTimeEqual(chave, esperado)) return true
  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const cab: Record<string, string> = { apikey: chave }
  if (chave.startsWith('eyJ')) cab.Authorization = `Bearer ${chave}`
  try {
    const r = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=1`, { headers: cab })
    await r.body?.cancel()
    return r.status === 200
  } catch {
    return false
  }
}

function r2() {
  const id = Deno.env.get('R2_BACKUP_ACCESS_KEY_ID')
  const segredo = Deno.env.get('R2_BACKUP_SECRET_ACCESS_KEY')
  const endpoint = Deno.env.get('R2_BACKUP_ENDPOINT') || Deno.env.get('R2_ENDPOINT')
  const bucket = Deno.env.get('R2_BACKUP_BUCKET') || 'carroecia-backups'
  if (!id || !segredo || !endpoint) return null
  const cliente = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId: id, secretAccessKey: segredo },
    forcePathStyle: true,
  })
  return { cliente, bucket }
}

function mb(bytes: number) {
  return (bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

function dataBR(d = new Date()) {
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

async function enviarEmail(
  assunto: string,
  html: string,
  anexo?: { nome: string; base64: string },
) {
  const chave = Deno.env.get('RESEND_API_KEY')
  const destinos = (Deno.env.get('BACKUP_EMAIL_DESTINO') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!chave) return 'sem_resend'
  if (destinos.length === 0) return 'sem_destino'
  const corpo: Record<string, unknown> = { from: REMETENTE, to: destinos, subject: assunto, html }
  if (anexo) corpo.attachments = [{ filename: anexo.nome, content: anexo.base64 }]
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
    body: JSON.stringify(corpo),
  })
  if (!res.ok) {
    console.error('backup-aviso: Resend recusou', res.status, (await res.text()).slice(0, 300))
    return `resend_${res.status}`
  }
  return anexo ? 'enviado_com_anexo' : 'enviado_com_link'
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ ok: false, erro: 'metodo' }, 405)
  if (!(await autorizado(req))) return json({ ok: false, erro: 'Unauthorized' }, 401)

  const db = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  try {
    const b = await req.json()
    const acao = String(b.acao ?? '')
    const ensaio = b.ensaio === true

    if (acao === 'inicio') {
      const origem = ['agendado', 'botao', 'manual'].includes(b.origem) ? b.origem : 'manual'
      if (b.execucao_id) {
        const { error } = await db
          .from('backups_execucoes')
          .update({ status: 'rodando', ensaio })
          .eq('id', b.execucao_id)
        if (error) throw new Error(error.message)
        return json({ ok: true, execucao_id: b.execucao_id })
      }
      const { data, error } = await db
        .from('backups_execucoes')
        .insert({ origem, status: 'rodando', ensaio })
        .select('id')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'insert')
      return json({ ok: true, execucao_id: data.id })
    }

    if (!b.execucao_id) return json({ ok: false, erro: 'execucao_id' }, 400)

    if (acao === 'erro') {
      const etapa = String(b.erro ?? 'etapa desconhecida').slice(0, 200)
      const emailStatus = ensaio
        ? 'ensaio'
        : await enviarEmail(
            'Backup do sistema FALHOU',
            `<p>O backup diário do sistema Carro e Cia não foi concluído em ${dataBR()}.</p>
             <p>Etapa que falhou: ${etapa.replace(/[<>&]/g, '')}</p>
             <p>O backup diário automático do Supabase (7 dias) continua valendo. Verifique em
             Painel → Configurações → Backup ou no GitHub (Actions → Backup diario).</p>`,
          )
      await db
        .from('backups_execucoes')
        .update({
          status: 'erro',
          erro: etapa,
          email_status: emailStatus,
          concluido_em: new Date().toISOString(),
        })
        .eq('id', b.execucao_id)
      return json({ ok: true, email_status: emailStatus })
    }

    if (acao === 'fim') {
      const chaveArquivo = String(b.arquivo_chave ?? '')
      const tamanho = Number(b.tamanho_bytes ?? 0)
      const sha = String(b.sha256 ?? '').slice(0, 64)
      const qtdArquivos = Number.isFinite(Number(b.arquivos_storage))
        ? Number(b.arquivos_storage)
        : null

      let emailStatus = 'ensaio'
      if (!ensaio) {
        const conexao = r2()
        if (!conexao || !chaveArquivo) {
          emailStatus = 'sem_r2'
        } else {
          const nome = chaveArquivo.split('/').pop() ?? 'backup.7z'
          const link = await getSignedUrl(
            conexao.cliente,
            new GetObjectCommand({ Bucket: conexao.bucket, Key: chaveArquivo }),
            { expiresIn: VALIDADE_LINK_S },
          )
          let anexo: { nome: string; base64: string } | undefined
          if (tamanho > 0 && tamanho <= LIMITE_ANEXO) {
            const obj = await conexao.cliente.send(
              new GetObjectCommand({ Bucket: conexao.bucket, Key: chaveArquivo }),
            )
            const bytes = await obj.Body?.transformToByteArray()
            if (bytes) anexo = { nome, base64: encodeBase64(bytes) }
          }
          const html = `<p>Backup do sistema Carro e Cia concluído em ${dataBR()}.</p>
            <ul>
              <li>Arquivo: ${nome}</li>
              <li>Tamanho: ${mb(tamanho)} MB</li>
              <li>Arquivos do Storage incluídos: ${qtdArquivos ?? '-'}</li>
              <li>Código de conferência (SHA-256): ${sha}</li>
            </ul>
            <p>${anexo ? 'O arquivo está anexado.' : 'O arquivo é grande demais para anexo.'}
            Link para baixar (vale 24 horas): <a href="${link}">baixar backup</a></p>
            <p>O arquivo é criptografado. Para abrir, use o 7-Zip e a senha do backup guardada
            pela administração. A senha nunca é enviada por e-mail.</p>
            <p>Este e-mail contém dados protegidos pela LGPD: não encaminhe.</p>`
          emailStatus = await enviarEmail(
            `Backup do sistema - ${dataBR().slice(0, 10)}`,
            html,
            anexo,
          )
        }
      }

      const { error } = await db
        .from('backups_execucoes')
        .update({
          status: 'ok',
          arquivo_chave: chaveArquivo || null,
          tamanho_bytes: tamanho || null,
          sha256: sha || null,
          arquivos_storage: qtdArquivos,
          email_status: emailStatus,
          concluido_em: new Date().toISOString(),
        })
        .eq('id', b.execucao_id)
      if (error) throw new Error(error.message)
      return json({ ok: true, email_status: emailStatus })
    }

    return json({ ok: false, erro: 'acao' }, 400)
  } catch (err) {
    console.error('backup-aviso:', (err as Error).message)
    return json({ ok: false, erro: 'interno' }, 500)
  }
})
