-- 24/12/2026 (Dryka, recarga automática no cartão): aviso de saldo só com menos de 1 dia.
update ajuda_conteudos
set como_utilizar = replace(
      replace(como_utilizar,
        'Quando faltam menos de 3 dias, o cartão fica vermelho',
        'Quando falta menos de 1 dia (sinal de que a recarga automática não entrou), o cartão fica vermelho'),
      'Para subir o limite ou colocar saldo, use o botão "Abrir pagamentos na Meta" e faça no Gerenciador de Anúncios, em Faturamento e pagamentos: "Limite de gastos da conta" e "Adicionar fundos".',
      'Para colocar saldo, use o botão "Abrir pagamentos na Meta" e faça no Gerenciador de Anúncios, em Cobrança e pagamentos, "Adicionar fundos" (ou deixe a recarga automática no cartão). Na conta pré-paga, o limite sobe sozinho junto com o saldo.')
where id = '774ca61a-1a78-4aca-98f4-6b9b6bf8b143';
