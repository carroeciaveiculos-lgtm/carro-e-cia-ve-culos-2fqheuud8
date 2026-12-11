-- 11/12/2026: os 4 leads quentes dos anuncios da Meta (finais de telefone 3264, 6181, 1210, 5911) passam a ter Frederico Tibery
-- como responsavel (decisao da Adriana). O gatilho leads_guarda_responsavel registra em lead_atribuicoes (de -> para)
-- e avisa o Frederico. Rollback: voltar de_usuario_id registrado em lead_atribuicoes (os de final 3264 e 6181 estavam sem dono;
-- os de final 1210 e 5911 estavam com o Roberto Junior).
update public.leads
   set responsavel_id = '27a52f07-36bd-4264-b61b-d392c8c2094b'   -- Frederico Tibery
 where id in (
   '5d91827a-908e-49fd-b24d-cef56d7bd39c',  -- final 3264
   'dab72ce6-2ba5-4d87-bebe-c41b0d3b1b46',  -- final 6181
   'c83edc05-aacc-4a8e-9130-87e6b7c54df8',  -- final 1210
   '5f4bfb88-40aa-4602-9a27-42d4ea0d4049'   -- final 5911
 );
-- ROLLBACK:
-- update public.leads set responsavel_id = null where id in ('5d91827a-908e-49fd-b24d-cef56d7bd39c','dab72ce6-2ba5-4d87-bebe-c41b0d3b1b46');
-- update public.leads set responsavel_id = '35570780-7ba0-4efb-a2a0-8e20a5557f31' where id in ('c83edc05-aacc-4a8e-9130-87e6b7c54df8','5f4bfb88-40aa-4602-9a27-42d4ea0d4049');
