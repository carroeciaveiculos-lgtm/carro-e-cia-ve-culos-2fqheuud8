-- Termos de entrada e de entrega do veículo em nome da LGA (18/12/2026, pedido da Dryka).
-- 1) libera o tipo 'termo_entrada' em contratos_consignacao;
-- 2) cria o modelo 'termo_entrada' (check-list de entrada, anexo I da consignação);
-- 3) reescreve o modelo 'termo_entrega' (antes em nome da TRANSLUGA, sem check-list e com "perfeito estado").
-- Os textos são minutas: ainda passam pela revisão dos advogados (Jorge Alvim e Bruno Ferreira).
-- Conferido antes (18/12/2026, leitura no banco): o termo_entrega em produção era igual ao seed de 30/07/2026.
-- Plano de volta:
--   delete from public.document_templates where document_type = 'termo_entrada';
--   update public.document_templates set name = 'Termo de Entrega', content = <texto de 20260730160000> where document_type = 'termo_entrega';
--   (a restrição pode ficar como está; só voltar se nenhum termo_entrada tiver sido gerado)

alter table public.contratos_consignacao
  drop constraint if exists contratos_consignacao_tipo_documento_check;
alter table public.contratos_consignacao
  add constraint contratos_consignacao_tipo_documento_check
  check (tipo_documento = any (array['consignacao', 'venda', 'compra', 'termo_entrega', 'termo_entrada']));

insert into public.document_templates (document_type, name, content, is_default)
values (
  'termo_entrada',
  'Termo de Entrada e Check-list do Veículo',
  $t$Documento nº {{numero_documento}} - Anexo I do termo de consignação

1. PARTES
PROPRIETÁRIO (CONSIGNANTE): {{proprietario_nome}}
CPF: {{proprietario_cpf}}   RG: {{proprietario_rg}}
Endereço: {{proprietario_endereco}}
Telefone: {{proprietario_telefone}}   E-mail: {{proprietario_email}}

RECEBEDORA (CONSIGNATÁRIA): LGA COMERCIO DE VEICULOS LTDA (Carro e Cia Motors)
CNPJ: 17.125.199/0001-87
Endereço: Av. Guilherme Ferreira, 1131, São Benedito, Uberaba/MG, CEP 38.022-200
Representante: {{representante_loja}}

2. VEÍCULO
Marca/Modelo/Versão: {{marca}} {{veiculo_modelo}} {{versao}}
Ano fabricação/modelo: {{ano_fabricacao}}/{{ano_modelo}}   Cor: {{cor}}
Placa: {{placa}}   Chassi: {{chassi}}   RENAVAM: {{renavam}}
Combustível: {{combustivel}}   Câmbio: {{cambio}}

3. ENTRADA
Data e hora: {{data_hora}}
Quilometragem no odômetro: {{km_atual}} km
Nível de combustível: {{nivel_combustivel}}

4. CHECK-LIST VISUAL
{{checklist}}

5. AVARIAS QUE O VEÍCULO JÁ TEM
{{avarias}}

6. ITENS ENTREGUES COM O VEÍCULO
{{itens_entregues}}

7. FOTOS
As fotos tiradas na entrada (frente, traseira, laterais, painel com quilometragem e combustível, interior, pneus e cada avaria), com data e hora, fazem parte deste termo e ficam arquivadas pela RECEBEDORA.

8. DECLARAÇÕES DO PROPRIETÁRIO
O PROPRIETÁRIO declara que as informações acima são verdadeiras, que não omitiu defeito ou histórico que conhece (sinistro, enchente, leilão, motor retificado, quilometragem alterada) e que entregou os itens marcados.

9. GUARDA PELA LOJA
A RECEBEDORA recebe o veículo no estado descrito e responde pela sua guarda desde a data e hora acima até a devolução ou a venda. Test-drive só com interessado identificado e acompanhado por funcionário; outros deslocamentos só para limpeza, vistoria e fotos.

10. ALCANCE
Este check-list é visual. Não é laudo mecânico nem vistoria cautelar e não garante que o veículo não tenha defeito oculto.

11. DADOS PESSOAIS E ASSINATURA
Os dados pessoais deste termo são usados só para este negócio e para cumprir obrigações legais. As partes podem assinar este termo eletronicamente.

Observações: {{observacoes}}

Uberaba/MG, {{data_entrega}}.$t$,
  true
)
on conflict (document_type) do nothing;

update public.document_templates
set
  name = 'Termo de Entrega do Veículo',
  content = $t$Documento nº {{numero_documento}}
Motivo da entrega: {{motivo_entrega}}

1. PARTES
ENTREGADORA: LGA COMERCIO DE VEICULOS LTDA (Carro e Cia Motors)
CNPJ: 17.125.199/0001-87
Endereço: Av. Guilherme Ferreira, 1131, São Benedito, Uberaba/MG, CEP 38.022-200
Representante: {{representante_loja}}

RECEBEDOR: {{proprietario_nome}}
CPF: {{proprietario_cpf}}   RG: {{proprietario_rg}}
Endereço: {{proprietario_endereco}}
Telefone: {{proprietario_telefone}}   E-mail: {{proprietario_email}}

2. VEÍCULO
Marca/Modelo/Versão: {{marca}} {{veiculo_modelo}} {{versao}}
Ano fabricação/modelo: {{ano_fabricacao}}/{{ano_modelo}}   Cor: {{cor}}
Placa: {{placa}}   Chassi: {{chassi}}   RENAVAM: {{renavam}}
Combustível: {{combustivel}}   Câmbio: {{cambio}}

3. ENTREGA
Data e hora: {{data_hora}}
Quilometragem no odômetro: {{km_atual}} km
Nível de combustível: {{nivel_combustivel}}

4. CHECK-LIST NA ENTREGA
{{checklist}}

5. AVARIAS E OBSERVAÇÕES SOBRE O ESTADO
{{avarias}}

6. ITENS ENTREGUES COM O VEÍCULO
{{itens_entregues}}

7. DECLARAÇÃO DO RECEBEDOR
O RECEBEDOR declara que examinou o veículo e o recebe no estado descrito acima, com os itens listados. A partir da data e hora acima, a guarda do veículo passa ao RECEBEDOR, que responde pelo seu uso, inclusive por multas e infrações cometidas desde então.

8. GARANTIA LEGAL
Na entrega por venda, as avarias anotadas neste termo não afastam a garantia legal por vício oculto prevista no Código de Defesa do Consumidor.

9. DADOS PESSOAIS E ASSINATURA
Os dados pessoais deste termo são usados só para este negócio e para cumprir obrigações legais. As partes podem assinar este termo eletronicamente.

Observações: {{observacoes}}

Uberaba/MG, {{data_entrega}}.$t$,
  updated_at = now()
where document_type = 'termo_entrega';
