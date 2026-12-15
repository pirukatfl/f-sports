select 'tabela sem "conta bloqueada"' as falta, t.tablename::text as nome
  from pg_tables t
 where t.schemaname = 'public' and not exists (
       select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename
          and p.policyname = 'conta bloqueada' and p.permissive = 'RESTRICTIVE')
union all
select 'funcao definer que nao confere bloqueio', p.oid::regprocedure::text
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
   and has_function_privilege('authenticated', p.oid, 'execute')
   and p.prosrc !~ '(active_uid|is_blocked|is_admin|is_team_owner|is_team_manager|is_team_member|lock_managed_game)\(' and p.proname <> 'is_admin'
union all
select 'funcao definer aberta para anon', p.oid::regprocedure::text
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
   and has_function_privilege('anon', p.oid, 'execute') and p.proname not in ('is_team_member', 'is_team_owner', 'invite_preview')
union all
select 'cita auth.users ou rater_id sem is_admin', p.oid::regprocedure::text
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
   and p.prosrc ~ '(auth\.users|rater)' and p.prosrc !~ 'is_admin\('
   and not (p.proname = 'my_team_ratings' and p.prosrc ~ 't\.ratings_visible');
