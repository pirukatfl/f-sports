-- Conferência da 20270121000000_lembretes_ligados.sql. Só lê; esperado: uma linha, "TUDO CERTO".
select case
         when (select column_default from information_schema.columns
                where table_schema = 'public' and table_name = 'team_rules' and column_name = 'reminders') <> 'true'
           then 'o padrão de team_rules.reminders não mudou'
         when (select prosrc from pg_proc where oid = 'public.queue_due_notices()'::regprocedure) !~ 'coalesce\(r\.reminders, true\)'
           then 'queue_due_notices é a antiga'
         when has_function_privilege('authenticated', 'public.queue_due_notices()', 'execute')
           then 'queue_due_notices ficou aberta'
         else 'TUDO CERTO'
       end as resultado;
