-- 13/12/2026: Central de Ajuda acompanha os avisos de lead novo por push.
insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Receber aviso de lead novo no celular e no computador',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Sino de notificações, no topo de qualquer tela do painel (/admin)',
  'Um aviso que aparece na tela do celular ou do computador toda vez que entra um lead novo, mesmo com o painel fechado. Mostra só de onde o lead veio e a hora (ex.: "Novo lead: Instagram Ads — Chegou às 14:32"). Nome, telefone e dados do cliente nunca aparecem no aviso: para ver, toque nele e entre no painel.',
  'Saber na hora que chegou cliente novo, sem precisar ficar olhando o CRM.',
  'Uma vez em cada aparelho que você usa (celular, computador do trabalho, notebook).',
  E'No iPhone (precisa de iOS 16.4 ou mais novo):\n1. Abra o Safari em www.carroeciamotors.com.br/admin/login.\n2. Toque em Compartilhar (quadrado com seta para cima) → Adicionar à Tela de Início → Adicionar.\n3. Feche o Safari e abra o painel pelo ícone novo "Carro e Cia CRM". Entre com seu login.\n4. Toque no sino (canto de cima) → Ativar → Permitir.\n5. Toque em Enviar teste. Em alguns segundos deve aparecer "Teste de aviso".\nNo Android: Chrome → painel → sino → Ativar → Permitir → Enviar teste (instalar na tela inicial é opcional).\nNo computador (Chrome, Edge, Firefox ou Safari): abra o painel → sino → Ativar → Permitir → Enviar teste. O navegador precisa estar aberto (pode ficar minimizado).\nPara parar: sino → Desligar (só naquele aparelho).\nSe aparecer "Avisos bloqueados": no iPhone, Ajustes → Notificações → Carro e Cia CRM → Permitir; no computador, clique no cadeado ao lado do endereço → Notificações → Permitir, e toque em Ativar de novo.\nQuem recebe: administradores e gerentes recebem todos os leads; o colaborador recebe os leads atribuídos a ele.',
  'Login no painel. Avisos ligados no servidor pelo setor de Desenvolvimento e TI (chaves de push criadas). Modo Foco/Não Perturbe segura o aviso.'
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Receber aviso de lead novo no celular e no computador');
