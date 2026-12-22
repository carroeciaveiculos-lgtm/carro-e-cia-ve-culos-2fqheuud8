-- 22/12/2026 (pedido da Adriana): cadastro manual completo de lead.
-- 1) O Funil separa os canais do cadastro manual, que antes caíam em "Outros canais".
-- 2) Artigo novo na Central de Ajuda e correção de duas frases vencidas de "Gerenciador de Leads".
-- Não altera nenhum lead.

create or replace function public.canal_do_lead(p_origem text, p_ctwa text, p_gclid text, p_anuncio text, p_campanha text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p_origem = 'google_ads' or nullif(p_gclid, '') is not null
      -- Só o Google grava campanha_id direto no lead.
      or nullif(p_campanha, '') is not null then 'google'
    when p_origem in ('facebook_ads', 'instagram_ads') or nullif(p_ctwa, '') is not null
      or nullif(p_anuncio, '') is not null then 'meta'
    when p_origem in ('napista', 'webmotors', 'olx', 'mercadolivre', 'icarros') then p_origem
    -- Canais do cadastro manual (mesma lista de src/lib/lead-canal.ts).
    when p_origem in ('indicacao', 'cliente_de_porta', 'ligacao', 'cliente_antigo', 'prospeccao', 'feirao') then p_origem
    when p_origem in ('facebook', 'instagram', 'facebook_marketplace') then 'redes_sociais'
    when p_origem in ('whatsapp_organico', 'whatsapp') then 'whatsapp_direto'
    when p_origem ilike 'site%' then 'site'
    when nullif(btrim(p_origem), '') is null then 'sem_origem'
    else 'outros'
  end
$$;

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Cadastrar um lead manualmente',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm)',
  'operacional',
  $t$O botão "Novo Lead" (e o "+" no alto de cada coluna do quadro) abre o formulário para cadastrar um cliente que não chegou sozinho pelo WhatsApp, pelo site ou pelos portais.$t$,
  $t$Registrar quem passou na loja, ligou ou foi indicado, com o canal certo, para o atendimento ter histórico e o Funil mostrar de onde vêm as vendas.$t$,
  $t$Quando o cliente aparece na loja, liga, vem por indicação ou é encontrado em um feirão. Se ele já escreveu no WhatsApp da loja, o lead já existe: procure antes pela busca.$t$,
  $t$1. Abra Vendas → Leads (CRM) e clique em "Novo Lead". Para criar já em uma etapa, use o "+" no alto da coluna.
2. Preencha os quatro campos obrigatórios: nome, telefone com DDD, canal de origem e o que o cliente quer.
3. Se aparecer o aviso de telefone repetido, leia: lead em atendimento não pode ser cadastrado de novo, clique em "Abrir o lead que já existe". Se ele for de outro vendedor, peça ao gerente para transferir. Se o lead antigo já foi vendido ou perdido, você pode abrir o antigo ou cadastrar outro.
4. Os outros campos são opcionais. Preencha só o que o cliente informou: telefone secundário, e-mail, Instagram, cidade, carro de interesse (do estoque ou escrito), faixa de orçamento, forma de pagamento e observações. Quem quer vender ou consignar tem os campos do próprio carro (marca, modelo, ano e quilometragem).
5. O CPF não é pedido aqui. Quando for necessário, por exemplo no financiamento, preencha na ficha do lead.
6. Em "Etapa": Agendamentos abre o formulário da visita, Vendas abre o registro da venda (carro, valor e pagamento) e Perdido pede o motivo. Se você cancelar essa segunda tela, o lead fica cadastrado na coluna Lead.
7. Em "Responsável", administrador e gerente escolhem o vendedor. Para o vendedor, o lead fica com ele mesmo.
8. "Clara atende este lead" vem ligada: ela responde quando o cliente escrever no WhatsApp. Desligue se o cliente já está com um vendedor.
9. Clique em "Salvar lead". A equipe recebe o aviso normal de lead novo. Nenhuma mensagem vai para o cliente nesse momento: para chamar, clique em "Iniciar com IA" na ficha, confira o texto e envie.$t$,
  $t$Nenhuma. Qualquer usuário com acesso ao CRM cadastra lead.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Cadastrar um lead manualmente');

update public.ajuda_conteudos
   set como_utilizar = replace(replace(como_utilizar,
     'Atenção: não existe botão "Novo Lead" nesta tela: os leads chegam sozinhos (WhatsApp, site, portais e Clara). Quem agenda',
     'Atenção: os leads chegam sozinhos (WhatsApp, site, portais e Clara). Para cadastrar um cliente à mão, use "Novo Lead" (veja o artigo "Cadastrar um lead manualmente"). Quem agenda'),
     'modelo de interesse, origem e temperatura.',
     'modelo de interesse e canal de origem.')
 where titulo = 'Gerenciador de Leads';

-- ROLLBACK
--   delete from public.ajuda_conteudos where titulo = 'Cadastrar um lead manualmente';
--   canal_do_lead: recriar com o texto da migration 20261221230100.
