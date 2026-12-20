-- F-sports · Fase 09 (Pagamentos): conferência da migration 20261229000000_pagamentos.sql.
-- Rode DEPOIS de colar o arquivo. Só lê. Tem de responder TUDO CERTO; se vier uma lista, cada linha diz o que falta.
with problemas as (
  select 'tabela sem RLS: ' || c.relname as p
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in ('team_billing', 'team_member_billing', 'monthly_payments', 'game_payments')
     and not c.relrowsecurity
  union all
  select 'falta a policy conta bloqueada em ' || t
    from unnest(array['team_billing', 'team_member_billing', 'monthly_payments', 'game_payments']) t
   where not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'conta bloqueada')
  union all
  select 'função ausente: ' || f
    from unnest(array['set_team_billing', 'set_member_plan', 'set_monthly_paid', 'set_game_paid', 'team_game_payments']) f
   where not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = f)
  union all
  select 'execute aberto para anon/public: ' || proname
    from pg_proc
   where pronamespace = 'public'::regnamespace
     and proname in ('set_team_billing', 'set_member_plan', 'set_monthly_paid', 'set_game_paid', 'team_game_payments')
     and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('public', oid, 'execute'))
  union all
  select 'anon ou authenticated escreve direto em ' || table_name
    from information_schema.role_table_grants
   where table_schema = 'public' and table_name in ('team_billing', 'team_member_billing', 'monthly_payments', 'game_payments')
     and privilege_type in ('INSERT', 'UPDATE', 'DELETE') and grantee in ('anon', 'authenticated')
)
select coalesce((select string_agg(p, E'\n') from problemas), 'TUDO CERTO') as resultado;
