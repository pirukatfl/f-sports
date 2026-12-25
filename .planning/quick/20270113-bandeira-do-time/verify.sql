-- Conferência da 20270113 (bandeira do time). Todas as linhas devem dar ok = true.
select 'colunas' as item, count(*) = 2 as ok
  from information_schema.columns where table_schema = 'public' and table_name = 'teams' and column_name in ('flag_url', 'card_show_flag');
select 'bucket público' as item, public as ok from storage.buckets where id = 'team-flags';
select 'policies' as item, count(*) = 4 as ok from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'bandeira%';
select 'set sem anon' as item, not has_function_privilege('anon', 'public.set_team_flag(uuid,text,boolean)', 'execute') as ok;
select 'leitura traz bandeira' as item, pg_get_functiondef('public.team_card_style(uuid)'::regprocedure) like '%flag_url%' as ok;
