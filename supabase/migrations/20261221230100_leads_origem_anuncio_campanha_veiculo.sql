-- 21/12/2026 (Etapa 3 do funil, pedido da Dryka): cada lead novo guarda o anúncio, a campanha e o
-- carro de interesse. Nenhum lead antigo é alterado aqui.
--
-- `veiculo_interesse_id` é o carro que o cliente PROCUROU; `veiculo_id` continua sendo, no lead
-- fechado, o carro que ele COMPROU.
alter table public.leads
  add column if not exists anuncio_id text,
  add column if not exists campanha_id text,
  add column if not exists veiculo_interesse_id uuid references public.veiculos(id) on delete set null;
create index if not exists leads_veiculo_interesse_id_idx on public.leads (veiculo_interesse_id);
comment on column public.leads.anuncio_id is 'Id do PRIMEIRO anúncio que trouxe o lead (Meta: referral.source_id). Os cliques seguintes ficam em lead_eventos, tipo anuncio.';
comment on column public.leads.campanha_id is 'Id da campanha quando a plataforma informa direto (Google). Na Meta a campanha vem de ads_criativos pelo anuncio_id.';
comment on column public.leads.veiculo_interesse_id is 'Carro do estoque que o cliente procurou. Preenchido sozinho só quando um único carro combina com o texto; senão, a equipe escolhe na ficha.';

-- Frase que o anúncio do Google deixa pronta no WhatsApp. O Google não manda o id do clique nessas
-- conversas; a frase exata é o único sinal. Por isso a origem aqui é "provável", não certeza.
create table if not exists public.anuncio_mensagens (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null check (plataforma in ('meta', 'google')),
  campanha_id text not null,
  campanha_nome text not null,
  mensagem text not null unique,
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);
comment on table public.anuncio_mensagens is 'Mensagem inicial de cada anúncio com botão de WhatsApp. Sem dado de cliente. Mudou a frase no Google Ads? Atualize aqui.';
alter table public.anuncio_mensagens enable row level security;
revoke all on public.anuncio_mensagens from public, anon, authenticated;
grant select on public.anuncio_mensagens to authenticated;
grant all on public.anuncio_mensagens to service_role;
create policy anuncio_mensagens_leitura_equipe on public.anuncio_mensagens
  for select to authenticated using ((select public.eh_funcionario_ativo()));

-- Lidas na conta do Google Ads em 21/12/2026.
insert into public.anuncio_mensagens (plataforma, campanha_id, campanha_nome, mensagem) values
  ('google', '24600032309', 'GOOGLE | Pesquisa | Estoque por segmento | Uberaba 80km', 'Olá! Vi o anúncio e quero saber mais sobre os carros.'),
  ('google', '24644372114', 'CEC - [LEADS] - [ESTOQUE]', 'Olá! Gostaria de informações sobre os veículos do estoque da Carro e Cia.'),
  ('google', '24345428865', 'Leads-Google-Ads-Consignação', 'Olá! Vi seu anúncio no Google e gostaria de obter mais informações.')
on conflict (mensagem) do nothing;

-- Só letras e números, minúsculos, sem acento, com um espaço em cada ponta.
create or replace function public.texto_de_busca(p text)
returns text language sql stable set search_path = ''
as $$ select ' ' || btrim(regexp_replace(lower(public.unaccent(coalesce(p, ''))), '[^a-z0-9]+', ' ', 'g')) || ' ' $$;

-- Devolve o carro só quando exatamente UM do estoque combina com o texto (modelo como palavra
-- inteira e, se o texto traz ano, o ano também). Dois Hilux e nenhum ano = null.
create or replace function public.veiculo_do_texto(p_texto text)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  with t as (select public.texto_de_busca(p_texto) as texto),
  anos as (
    select array(select (m)[1]::int from t, regexp_matches(t.texto, '\m((?:19|20)[0-9]{2})\M', 'g') m) as lista
  ),
  achados as (
    select v.id
    from public.veiculos v, t, anos
    where v.status = 'disponivel'
      and length(btrim(public.texto_de_busca(v.modelo))) >= 2
      and position(public.texto_de_busca(v.modelo) in t.texto) > 0
      and (cardinality(anos.lista) = 0
           or v.ano_modelo::int = any(anos.lista) or v.ano_fabricacao::int = any(anos.lista))
  )
  select case when count(*) = 1 then (array_agg(id))[1] end from achados
$$;
revoke all on function public.veiculo_do_texto(text) from public, anon, authenticated;
grant execute on function public.veiculo_do_texto(text) to service_role;

create or replace function public.leads_veiculo_de_interesse()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Quem quer vender ou consignar não procura carro do estoque.
  if new.intencao in ('venda', 'consignacao') then return new; end if;
  if tg_op = 'INSERT' then
    if new.veiculo_interesse_id is null then
      new.veiculo_interesse_id := case
        -- Portal que já informa o carro do anúncio.
        when new.veiculo_id is not null and new.status is distinct from 'fechado' then new.veiculo_id
        else public.veiculo_do_texto(new.veiculo_interesse)
      end;
    end if;
  elsif new.veiculo_id is distinct from old.veiculo_id and new.veiculo_id is not null
        and new.status is distinct from 'fechado' then
    -- A equipe escolheu o carro na ficha ("Vincular"), antes da venda.
    new.veiculo_interesse_id := new.veiculo_id;
  elsif new.veiculo_interesse is distinct from old.veiculo_interesse
        and new.veiculo_id is null
        and new.veiculo_interesse_id is not distinct from old.veiculo_interesse_id then
    -- O cliente mudou de carro: o vínculo antigo deixa de valer.
    new.veiculo_interesse_id := public.veiculo_do_texto(new.veiculo_interesse);
  end if;
  return new;
exception when others then
  -- Nunca impedir a entrada de um lead por causa desta conveniência.
  raise warning 'leads_veiculo_de_interesse: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.leads_veiculo_de_interesse() from public, anon, authenticated;

-- Nome depois de trg_leads_intencao_pelo_tipo de propósito: os gatilhos rodam em ordem alfabética.
drop trigger if exists trg_leads_veiculo_de_interesse on public.leads;
create trigger trg_leads_veiculo_de_interesse
  before insert or update of veiculo_interesse, veiculo_id on public.leads
  for each row execute function public.leads_veiculo_de_interesse();

-- ROLLBACK
--   drop trigger trg_leads_veiculo_de_interesse on public.leads;
--   drop function public.leads_veiculo_de_interesse(), public.veiculo_do_texto(text), public.texto_de_busca(text);
--   drop table public.anuncio_mensagens;  (as colunas vazias de leads podem ficar)
