-- Central de Ajuda (12/12/2026): aviso fixo de LGPD da Clara.
-- Só insere uma linha em ajuda_conteudos (idempotente por título). Escrito a partir do código; SEM teste em conversa real.
-- Plano de volta: delete from public.ajuda_conteudos where titulo = 'Aviso de LGPD da Clara nas conversas';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Aviso de LGPD da Clara nas conversas',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm), conversa do lead',
  'operacional',
  $t$Uma frase fixa de proteção de dados que a Clara (IA do WhatsApp) manda ao cliente: "Fique tranquilo(a), seus dados são 100% protegidos pela LGPD." O sistema acrescenta a frase sozinho, no fim da resposta da Clara, sem depender da IA lembrar.$t$,
  $t$Avisar o cliente, de forma padronizada, no momento em que ele é convidado a passar dados pessoais ou documentos.$t$,
  $t$Você vê a frase na conversa do lead quando a Clara pede CPF, CNH, comprovante de renda, documento do veículo ou data de nascimento, ou quando ela agradece um documento que o cliente enviou.$t$,
  $t$1. A frase sai uma única vez por lead: na primeira resposta da Clara que pede um desses dados ou que confirma o recebimento de um documento.
2. Se a Clara já escreveu "LGPD" na própria resposta, o sistema não repete. Se alguém da equipe ou a Clara já citou LGPD antes na conversa, também não repete.
3. A frase aparece como parte da mensagem da Clara no histórico do lead, em um parágrafo separado no fim.
4. Se você pedir CPF ou documento manualmente pelo chat do painel, o sistema NÃO acrescenta a frase: ela só vale para as respostas da Clara. Nesse caso, escreva o aviso você mesmo.
5. O texto da frase é fixo no código. Para mudar, peça ao suporte técnico; não é editável no painel.
6. Limites: a frase diz que os dados são protegidos pela LGPD; ela não explica para que os dados serão usados nem como pedir a exclusão. Confirme o texto final com o advogado. Hoje não existe, no painel, uma função para apagar documento a pedido do cliente.$t$,
  $t$A Clara precisa estar ativa no lead (IA ligada). O aviso vale para conversas por WhatsApp.$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Aviso de LGPD da Clara nas conversas');
