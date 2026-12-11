-- PASSO 2a — atribuição de leads: backup, dono para fechados/perdidos sem dono, histórico de atribuições e trava.
-- Aplicado em 11/12/2026 com "autorizo" da Adriana, depois de ensaio completo (transação desfeita) por cargo.
-- Diferença do rascunho de 10/12: o trecho "Pedro ativo -> Frederico" saiu, porque os leads do Pedro já foram
-- passados ao Frederico em 11/12 (migration leads_pedro_para_frederico).
-- ROLLBACK no rodapé.

-- 1) Backup (só dos leads que serão mexidos) -------------------------------------------------
create table if not exists public.leads_responsavel_backup_20261210 (
  lead_id uuid primary key,
  responsavel_id_antes uuid,
  motivo text not null,
  salvo_em timestamptz not null default now()
);
alter table public.leads_responsavel_backup_20261210 enable row level security;
-- sem policy de propósito: só service role / postgres enxergam o backup.

insert into public.leads_responsavel_backup_20261210 (lead_id, responsavel_id_antes, motivo)
select id, responsavel_id, 'sem_dono_fechado_ou_perdido'
from public.leads
where responsavel_id is null and status in ('fechado', 'perdido')
on conflict (lead_id) do nothing;

-- 2) Leads FECHADOS ou PERDIDOS sem dono -> Roberto Junior (gerente) ---------------------------
update public.leads l
set responsavel_id = '35570780-7ba0-4efb-a2a0-8e20a5557f31'         -- Roberto Junior
from public.leads_responsavel_backup_20261210 b
where b.lead_id = l.id and b.motivo = 'sem_dono_fechado_ou_perdido'
  and l.responsavel_id is null;

-- 3) Histórico de atribuições -------------------------------------------------------------------
create table if not exists public.lead_atribuicoes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  de_usuario_id uuid,
  para_usuario_id uuid,
  por_usuario_id uuid,                       -- null = sistema (migration, função, cron)
  origem text not null default 'painel',
  created_at timestamptz not null default now()
);
create index if not exists lead_atribuicoes_lead_idx on public.lead_atribuicoes (lead_id, created_at desc);
alter table public.lead_atribuicoes enable row level security;

drop policy if exists lead_atribuicoes_select_gestao on public.lead_atribuicoes;
create policy lead_atribuicoes_select_gestao on public.lead_atribuicoes
  for select to authenticated
  using ((select public.usuario_tem_nivel(array['admin_master', 'gerente'])));
-- sem policy de insert/update/delete: só a função do gatilho (security definer) grava.

-- 4) Trava + registro + aviso ao novo responsável ----------------------------------------------
create or replace function public.leads_guarda_responsavel()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_papel text := coalesce(auth.role(), '');
  v_gestor boolean;
begin
  -- "Enforçado" = chamada vinda do painel/site (anon ou authenticated).
  -- service_role, funções e migrations (sem JWT) passam livres.
  v_gestor := public.usuario_tem_nivel(array['admin_master', 'gerente']);

  if tg_op = 'INSERT' then
    if v_papel = 'authenticated' and not v_gestor then
      new.responsavel_id := v_uid;           -- lead criado por operador nasce dele
    end if;
    return new;
  end if;

  -- UPDATE: só interessa se o responsável mudou
  if new.responsavel_id is not distinct from old.responsavel_id then
    return new;
  end if;

  if v_papel in ('anon', 'authenticated') and not v_gestor then
    raise exception 'Só gerente ou administrador podem atribuir lead a um colaborador.'
      using errcode = '42501';
  end if;

  insert into public.lead_atribuicoes (lead_id, de_usuario_id, para_usuario_id, por_usuario_id, origem)
  values (new.id, old.responsavel_id, new.responsavel_id, v_uid,
          case when v_papel in ('anon', 'authenticated') then 'painel' else 'sistema' end);

  if new.responsavel_id is not null and new.responsavel_id is distinct from v_uid then
    insert into public.notificacoes (usuario_id, tipo, titulo, mensagem)
    values (new.responsavel_id, 'lead_atribuido', 'Lead atribuído a você',
            'O lead ' || coalesce(nullif(trim(new.nome), ''), 'sem nome') || ' foi passado para você.');
  end if;

  return new;
end;
$fn$;

drop trigger if exists trg_leads_guarda_responsavel_upd on public.leads;
create trigger trg_leads_guarda_responsavel_upd
  before update of responsavel_id on public.leads
  for each row execute function public.leads_guarda_responsavel();

drop trigger if exists trg_leads_guarda_responsavel_ins on public.leads;
create trigger trg_leads_guarda_responsavel_ins
  before insert on public.leads
  for each row execute function public.leads_guarda_responsavel();

-- =========================== ROLLBACK (só se algo der errado) ===========================
--   drop trigger if exists trg_leads_guarda_responsavel_upd on public.leads;
--   drop trigger if exists trg_leads_guarda_responsavel_ins on public.leads;
--   update public.leads l set responsavel_id = b.responsavel_id_antes
--     from public.leads_responsavel_backup_20261210 b where b.lead_id = l.id;
--   drop function if exists public.leads_guarda_responsavel();
--   drop table if exists public.lead_atribuicoes;
--   -- a tabela de backup fica guardada; apague só depois de conferir tudo.
