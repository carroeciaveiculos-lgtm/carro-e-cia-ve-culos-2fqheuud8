-- 22/12/2026 (pedido da Dryka): conciliar vendas passa a ser só do administrador (admin_master).
-- A tela já esconde o card; aqui o banco também recusa. Gerente continua registrando e vendo vendas.
-- Troca só a regra e os textos das duas funções e do artigo; para se algum trecho não for o esperado.
do $mig$
declare
  v_def text;
  v_novo text;
begin
  v_def := pg_get_functiondef('public.conciliar_venda(uuid, date, uuid, text, numeric, text, text, numeric)'::regprocedure);
  if position('Só administrador pode conciliar vendas.' in v_def) = 0 then
    v_novo := replace(v_def, $a$usuario_tem_nivel(array['admin_master', 'gerente'])$a$, $a$usuario_tem_nivel(array['admin_master'])$a$);
    if v_novo = v_def then raise exception 'conciliar_venda: regra de acesso não encontrada'; end if;
    v_novo := replace(v_novo, 'Só administrador ou gerente pode conciliar vendas.', 'Só administrador pode conciliar vendas.');
    if position('Só administrador pode conciliar vendas.' in v_novo) = 0 then raise exception 'conciliar_venda: mensagem não encontrada'; end if;
    execute v_novo;
  end if;

  v_def := pg_get_functiondef('public.registrar_venda(uuid, uuid, numeric, text, text, text, text, numeric)'::regprocedure);
  v_novo := replace(v_def, 'Peça a um gerente para corrigir em "Conciliar vendas".', 'Peça a um administrador para corrigir em "Conciliar vendas".');
  if position('Peça a um administrador para corrigir em "Conciliar vendas".' in v_novo) = 0 then raise exception 'registrar_venda: mensagem não encontrada'; end if;
  execute v_novo;
end
$mig$;

update public.ajuda_conteudos
   set quando_utilizar = replace(quando_utilizar, 'A conciliação é usada por administradores e gerentes quando', 'A conciliação é usada só por administradores, quando'),
       como_utilizar = replace(replace(como_utilizar,
         'Conciliar vendas (administradores e gerentes):', 'Conciliar vendas (só administradores):'),
         '1. Na tela inicial (/admin), clique em "Conciliar vendas".', '1. Na tela inicial (/admin), em "Acesso Rápido aos Módulos", clique no card "Conciliar Vendas".')
 where titulo = 'Registrar a venda com valor e conciliar vendas sem lead';
