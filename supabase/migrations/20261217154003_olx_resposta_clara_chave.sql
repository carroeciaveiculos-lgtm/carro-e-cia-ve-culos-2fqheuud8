-- Chave liga/desliga da resposta da Adriana pelo chat da OLX (17/12/2026), alternativa ao segredo
-- OLX_CHAT_RESPOSTA_CLARA. Fica em olx_credenciais (RLS sem policy: só service role e SQL do dono).
-- Começa DESLIGADA; ligar: update public.olx_credenciais set resposta_clara_ativa = true where id = 1;
alter table public.olx_credenciais add column if not exists resposta_clara_ativa boolean not null default false;
