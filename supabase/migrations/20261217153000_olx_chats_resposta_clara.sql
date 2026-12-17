-- Clara no chat da OLX (17/12/2026). Ver docs/clara-chat-portais.md.
-- Liga cada conversa do chat da OLX (chatId) ao lead do CRM, para a Clara poder responder por ali
-- quando o WhatsApp recusar a abertura (erros 131049/130472 da Meta) ou quando o lead não tiver
-- telefone. Só cria a tabela: nada é enviado à OLX por esta migration.
--
-- Segurança: RLS ligado e SEM policy (mesmo padrão de olx_credenciais). Só a service role (Edge
-- Functions) lê ou escreve. A tabela não guarda texto de mensagem nem contato do cliente.

create table if not exists public.olx_chats (
  chat_id text primary key,
  lead_id uuid not null references public.leads(id) on delete cascade,
  list_id text,
  ultima_mensagem_id text,
  -- Uma única resposta automática da Clara por conversa: marca quando foi enviada (ou ensaiada).
  clara_respondeu_em timestamptz,
  clara_resposta_status text check (clara_resposta_status in ('enviada', 'ensaio', 'falhou')),
  clara_resposta_http integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists olx_chats_lead_id_idx on public.olx_chats (lead_id);
alter table public.olx_chats enable row level security;
revoke all on public.olx_chats from anon, authenticated;

-- Aviso laranja no Conversador para lead que parece propaganda de fornecedor (pedido da Adriana,
-- 17/12/2026). Marcado pelo olx-chat-webhook; a equipe confirma e marca o lead como perdido.
alter table public.leads add column if not exists possivel_propaganda boolean not null default false;

-- Leads já existentes do chat da OLX com a mesma regra do código (link, ou 2+ sinais de venda).
update public.leads l
set possivel_propaganda = true
where l.origem = 'olx'
  and l.observacoes ilike '%Chat da OLX:%'
  and (
    l.observacoes ~* '(https?://|www\.)'
    or (
      (l.observacoes ~* '\mescalar\M')::int
      + (l.observacoes ~* 'sem precisar')::int
      + (l.observacoes ~* 'sua equipe')::int
      + (l.observacoes ~* 'automa(ç|c)(ã|a)o|automatiz')::int
      + (l.observacoes ~* '\mplataforma\M')::int
      + (l.observacoes ~* 'demonstra(ç|c)(ã|a)o')::int
      + (l.observacoes ~* 'nossa (solu(ç|c)(ã|a)o|ferramenta|empresa)')::int
      + (l.observacoes ~* 'aumentar (suas|as) vendas')::int
      + (l.observacoes ~* 'mais leads|gerar leads')::int
      + (l.observacoes ~* '\mparceria\M')::int
    ) >= 2
  );

-- Conversas do chat da OLX que já viraram lead (o chatId ficou em leads.external_lead_id quando o
-- lead nasceu do chat). Só liga chat e lead; não envia nada.
insert into public.olx_chats (chat_id, lead_id, ultima_mensagem_id)
select distinct on (l.external_lead_id)
  l.external_lead_id, l.id, substring(p.chave from length('olx-chat:') + 1)
from public.leads l
join public.portal_leads_recebidos p on p.lead_id = l.id and p.chave like 'olx-chat:%'
where l.origem = 'olx' and l.external_lead_id is not null
order by l.external_lead_id, p.created_at desc
on conflict (chat_id) do nothing;
