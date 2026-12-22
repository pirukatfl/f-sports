-- Conferência da 20270107000000_pin_do_jogo.sql. Cada linha deve dar ok = true.
select 'colunas lat/lng' as item,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'team_games' and column_name in ('lat', 'lng')) = 2 as ok
union all
select 'set_game_pin sem execute para anon/public',
       not has_function_privilege('anon', 'public.set_game_pin(uuid, double precision, double precision)', 'execute')
union all
select 'set_game_pin com execute para authenticated',
       has_function_privilege('authenticated', 'public.set_game_pin(uuid, double precision, double precision)', 'execute')
union all
select 'gatilhos do pin',
       (select count(*) from pg_trigger where tgrelid = 'public.team_games'::regclass
         and tgname in ('team_games_place_pin', 'team_games_inherit_pin')) = 2;
