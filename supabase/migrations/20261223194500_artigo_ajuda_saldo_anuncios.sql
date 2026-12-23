-- 23/12/2026: Central de Ajuda do Monitoramento ganha o cartão de saldo da Meta (etapa 1 da Central
-- de Campanhas, aprovada pela Dryka). Só texto. Aplicar junto com a publicação do cartão.
update public.ajuda_conteudos
set como_utilizar = como_utilizar || E'\n10. No topo, o cartão "Saldo da Meta" mostra o limite de gastos da conta, quanto já foi gasto, o saldo pré-pago, a verba por dia dos anúncios ativos e por quantos dias o dinheiro dá. Ele lê a Meta na hora: use "Atualizar" depois de colocar saldo. Quando faltam menos de 3 dias, o cartão fica vermelho e, uma vez por dia às 8h, chega um aviso no sino (e no WhatsApp da Adriana e do Luiz, quando o modelo de mensagem estiver aprovado pela Meta).\n11. O cartão só lê. Para subir o limite ou colocar saldo, use o botão "Abrir pagamentos na Meta" e faça no Gerenciador de Anúncios, em Faturamento e pagamentos: "Limite de gastos da conta" e "Adicionar fundos".',
    dependencias = dependencias || E' O cartão de saldo usa o mesmo token da Meta; o limite e o saldo só mudam pelo Gerenciador de Anúncios.',
    updated_at = now()
where id = '774ca61a-1a78-4aca-98f4-6b9b6bf8b143';
