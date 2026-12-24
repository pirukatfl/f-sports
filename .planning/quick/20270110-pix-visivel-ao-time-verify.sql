-- F-sports: conferência da migration 20270110000000_pix_visivel_ao_time.sql. Só lê. Tem de responder TUDO CERTO.
with problemas as (
  select 'função ausente: team_pix' as p
   where not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'team_pix')
  union all
  select 'execute aberto para anon/public: team_pix'
   where exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'team_pix'
     and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('public', oid, 'execute')))
  union all
  select 'team_pix sem is_team_member'
   where (select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'team_pix') not ilike '%is_team_member%'
)
select coalesce((select string_agg(p, E'\n') from problemas), 'TUDO CERTO') as resultado;
