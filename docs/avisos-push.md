# Avisos de lead novo por push (celular e computador)

Criado em 13/12/2026. Estado: **código pronto, DESLIGADO** até aplicar as migrations e criar as chaves.

## O que faz

Cada lead novo gera um aviso no celular (painel instalado na Tela de Início) e no computador, mesmo com o
painel fechado. O aviso diz só **a origem e o horário** ("Novo lead: Instagram Ads — Chegou às 14:32") e abre
`/admin/leads`, que pede login. **Nunca** leva nome, telefone, CPF ou veículo do cliente (regra LGPD da Adriana).
O conteúdo vai criptografado até o aparelho (RFC 8291); o serviço de push da Apple/Google/Mozilla não lê.

Quem recebe: colaboradores ativos com nível `admin_master` ou `gerente`, mais o responsável do lead
(`leads.responsavel_id`) — **só nos aparelhos em que cada um tocou "Ativar"** no sino de notificações.

## Peças

| Peça                                                            | Onde                                                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Service worker (recebe e mostra; só abre links `/admin…`)       | `public/admin-sw.js`                                                                        |
| Manifesto (já existia, `display: standalone`)                   | `public/admin-manifest.json`, colocado por `src/hooks/use-painel-pwa.ts`                    |
| Botões Ativar / Enviar teste / Desligar                         | `src/components/admin/AvisosPushAparelho.tsx` (dentro do sino)                              |
| Chamadas do navegador                                           | `src/services/push-avisos.ts`                                                               |
| Aparelhos inscritos (RLS: cada um vê só os seus; grava via RPC) | migration `20261214145341_push_inscricoes.sql`                                              |
| Gatilho "lead novo → push"                                      | migration `20261215183514_push_lead_novo_gatilho.sql` (aplicada 15/12/2026)              |
| Envio                                                           | Edge Function `push-avisos` (`npm:web-push@3.6.7`), `verify_jwt = false` + checagem interna |

A chave pública VAPID é entregue pela função (`{acao:'chave'}`), **não** por variável `VITE_*` — de propósito,
para não mexer no `deploy.yml` (incidente da tela branca de 04/10/2026).

## Para ligar (ordem)

1. Aplicar `20261214145341_push_inscricoes.sql`.
2. Gerar o par VAPID **uma vez** e gravar como segredos `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` (opcional
   `VAPID_SUBJECT`, padrão `https://www.carroeciamotors.com.br`). A chave privada nunca vai para o código, chat ou e-mail.
   Trocar a chave depois invalida todas as inscrições (cada pessoa precisa tocar "Ativar" de novo).
3. Ensaio: `{lead_id, dry_run:true}` com `x-internal-secret` → 200 com o texto; sem segredo e sem sessão → 401.
4. No iPhone (iOS 16.4+): Safari → `/admin/login` → Compartilhar → Adicionar à Tela de Início → abrir pelo ícone →
   entrar → sino → Ativar → Enviar teste. No computador: sino → Ativar → Enviar teste.
5. Só então aplicar `20261215183514_push_lead_novo_gatilho.sql` (feito em 15/12/2026, 18:35 UTC).

## Regras das plataformas (fontes oficiais)

- iPhone/iPad: só com o site adicionado à Tela de Início e manifesto `standalone`; pedido de permissão só depois de
  toque do usuário; não precisa de conta Apple Developer. WebKit, 16/02/2023:
  https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Safari não aceita push invisível: se o service worker não mostrar o aviso, o Safari tira a permissão. Servidor
  precisa alcançar `*.push.apple.com`; payload até 4 KB; erro 410 = inscrição vencida (apagamos). Apple:
  https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
- Push API / service worker: https://developer.mozilla.org/en-US/docs/Web/API/Push_API

## Limites conhecidos

- No computador, o navegador precisa estar aberto (pode ser em segundo plano); com ele fechado, o aviso chega quando abrir (TTL 6 h).
- Modo Foco/Não Perturbe do celular segura o aviso.
- Cada navegador/aparelho é uma inscrição; trocar de navegador = tocar "Ativar" de novo.

## Becos sem saída

- `navigator.serviceWorker.ready` trava na tela `/admin` (sem barra): o escopo do SW é `/admin/`. Usar
  `getRegistration('/admin/')` (feito em `push-avisos.ts`).
- `new Notification()` não existe no iPhone: só `registration.showNotification()` pelo service worker.
