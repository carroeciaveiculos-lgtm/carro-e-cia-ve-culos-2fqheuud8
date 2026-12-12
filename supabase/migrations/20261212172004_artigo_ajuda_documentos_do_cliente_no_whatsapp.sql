-- Central de Ajuda (12/12/2026): documentos e fotos que o cliente manda pelo WhatsApp aparecem na conversa do lead.
-- Só insere uma linha em ajuda_conteudos (idempotente por título). Escrito a partir do código; SEM teste com cliente real.
-- Plano de volta: delete from public.ajuda_conteudos where titulo = 'Documentos que o cliente envia pelo WhatsApp';

insert into public.ajuda_conteudos (titulo, setor_id, categoria, caminho, grupo, o_que_e, para_que_serve, quando_utilizar, como_utilizar, dependencias)
select
  'Documentos que o cliente envia pelo WhatsApp',
  '37b8d5ed-232c-425d-a80e-07b714c473a2',
  'Leads',
  'Menu lateral → Vendas → Leads (CRM) (/admin/crm), dentro da conversa do lead',
  'operacional',
  $t$O cliente pode mandar pelo WhatsApp fotos e documentos (CNH, comprovante de renda, documento do veículo para consignação, etc.). Eles aparecem na conversa do lead como um cartão com o nome, o tipo e o tamanho do arquivo. Os tipos aceitos são PDF, JPG, JPEG, PNG, DOC e DOCX, de até 20 MB.$t$,
  $t$Receber a documentação do cliente sem precisar abrir o WhatsApp do celular, guardada no próprio lead e protegida: o arquivo fica em armazenamento privado e só quem está logado no painel e já enxerga aquele lead consegue abrir.$t$,
  $t$Quando o cliente disser que mandou um documento, ao analisar financiamento ou consignação, ou ao conferir a documentação de uma venda.$t$,
  $t$1. Abra Vendas → Leads (CRM), clique no lead e abra a conversa.
2. Procure o cartão do arquivo na conversa (ícone de documento, nome e tamanho). Fotos aparecem também em miniatura.
3. Clique em "Abrir" (ou na miniatura). O sistema gera um link que vale só 5 minutos e abre o arquivo em outra aba. Depois disso o link deixa de funcionar; é só clicar de novo.
4. Cuidado: os arquivos dos clientes não passam por antivírus. Abra PDFs e Word só se confiar no cliente. Em caso de dúvida, peça para ele reenviar.
5. Se o cliente mandar um tipo não aceito (planilha, zip, programa), a conversa mostra "tipo não aceito" e a Clara pede para ele reenviar em PDF, foto ou Word.
6. Se aparecer "não consegui salvar o arquivo", o documento não foi guardado: peça o reenvio ou confira direto no WhatsApp do celular.
7. A Clara agradece o envio e avisa que a equipe vai conferir; ela não lê o conteúdo do documento.
8. Privacidade: CNH e comprovante de renda são dados pessoais sensíveis. Não baixe para o computador sem necessidade e não repasse fora da equipe.$t$,
  $t$O cliente precisa ter conversado com o WhatsApp da loja e o lead precisa existir no painel. Você precisa estar logado e ter acesso ao lead (operador vê só os leads dele).$t$
where not exists (select 1 from public.ajuda_conteudos where titulo = 'Documentos que o cliente envia pelo WhatsApp');
