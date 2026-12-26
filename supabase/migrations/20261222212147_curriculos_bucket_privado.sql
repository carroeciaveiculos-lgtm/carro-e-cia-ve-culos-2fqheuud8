-- 22/12/2026 (autorizado pela Dryka): currículos do "Trabalhe Conosco" saem do endereço público de imagens.
-- Bucket PRIVADO: só funcionário ativo logado lê, por link temporário gerado no painel (/admin/vagas).
-- A gravação é feita só pela Edge Function enviar-candidatura (service role), por isso não há policy de INSERT.
-- candidaturas.curriculo_url passa a guardar o caminho do arquivo neste bucket, não um endereço público.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curriculos', 'curriculos', false, 8388608, array['application/pdf'])
on conflict (id) do nothing;

create policy "curriculos_leitura_equipe"
on storage.objects for select to authenticated
using (bucket_id = 'curriculos' and (select public.eh_funcionario_ativo()));

insert into public.ajuda_conteudos
  (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Ver o currículo de um candidato',
  s.id,
  'Vagas',
  '/admin/vagas',
  'A aba Candidaturas Recebidas guarda os dados e o currículo de quem se candidatou pelo site.',
  'Permite avaliar o candidato sem deixar o currículo exposto na internet.',
  'Quando chegar o e-mail de nova candidatura ou quando for selecionar alguém para uma vaga.',
  E'1. Entre no painel e abra Vagas.\n2. Clique na aba Candidaturas Recebidas.\n3. Se quiser, use "Filtrar por vaga".\n4. Clique em "Currículo". O arquivo abre em outra aba.\n5. O link vale por 5 minutos. Depois disso, clique em "Currículo" de novo.\n6. Não encaminhe o arquivo para fora da empresa: ele tem dados pessoais do candidato.',
  'Ter usuário ativo no painel. Os links antigos, recebidos por e-mail até 22/12/2026, não abrem mais.'
from public.setores s
where s.nome = 'Institucional'
  and not exists (select 1 from public.ajuda_conteudos a where a.titulo = 'Ver o currículo de um candidato');
