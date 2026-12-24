-- F-sports: conferência da migration 20270109000000_dinheiro_so_para_quem_administra.sql. Só lê.
-- Tem de responder TUDO CERTO; se vier uma lista, cada linha diz o que falta.
with problemas as (
  select 'policy de leitura ainda aberta ao elenco/jogador em ' || tablename || ': ' || policyname as p
    from pg_policies
   where schemaname = 'public'
     and tablename in ('team_billing', 'team_member_billing', 'monthly_payments', 'game_payments')
     and cmd = 'SELECT' and permissive = 'PERMISSIVE'
     and (qual ilike '%is_team_member%' or qual ilike '%auth.uid%' or qual ilike '%active_uid%')
  union all
  select 'policy de leitura sem is_team_manager em ' || t
    from unnest(array['team_billing', 'team_member_billing', 'monthly_payments', 'game_payments']) t
   where not exists (
     select 1 from pg_policies where schemaname = 'public' and tablename = t and cmd = 'SELECT'
        and permissive = 'PERMISSIVE' and qual ilike '%is_team_manager%')
  union all
  select 'team_game_payments ainda devolve a linha do jogador'
   where (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'team_game_payments') ilike '%is_team_member%'
  union all
  select 'execute aberto para anon/public: team_game_payments'
   where exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'team_game_payments'
     and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('public', oid, 'execute')))
)
select coalesce((select string_agg(p, E'\n') from problemas), 'TUDO CERTO') as resultado;
