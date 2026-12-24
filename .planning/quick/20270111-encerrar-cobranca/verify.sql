-- F-sports: conferência da migration 20270111000000_encerrar_cobranca_do_jogo.sql. Só lê. Tem de responder TUDO CERTO.
with problemas as (
  select 'coluna ausente: team_games.billing_closed_at' as p
   where not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'team_games' and column_name = 'billing_closed_at')
  union all
  select 'função ausente: set_game_billing_closed'
   where not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'set_game_billing_closed')
  union all
  select 'execute aberto para anon/public: ' || proname
    from pg_proc
   where pronamespace = 'public'::regnamespace and proname in ('set_game_billing_closed', 'set_game_paid')
     and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('public', oid, 'execute'))
  union all
  select 'set_game_paid sem a trava da cobrança encerrada'
   where (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'set_game_paid') not ilike '%billing_closed_at%'
)
select coalesce((select string_agg(p, E'\n') from problemas), 'TUDO CERTO') as resultado;
