with funcoes as (
  select p.oid, p.prosecdef, p.prosrc, p.proname::text as nome, p.oid::regprocedure::text as assinatura
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
), problemas as (
  select 1 as ordem, 'tabela sem a regra de conta bloqueada: ' || t.tablename as problema
    from pg_tables t
   where t.schemaname = 'public' and not exists (
         select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename
            and p.policyname = 'conta bloqueada' and p.permissive = 'RESTRICTIVE')
  union all
  select 2, 'fotos sem a regra de conta bloqueada'
   where not exists (select 1 from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
                        and p.policyname = 'conta bloqueada' and p.permissive = 'RESTRICTIVE')
  union all
  select 3, 'função que não confere bloqueio: ' || assinatura from funcoes
   where prosecdef and has_function_privilege('authenticated', oid, 'execute') and nome <> 'is_admin'
     and prosrc !~ '(active_uid|is_blocked|is_admin|is_team_owner|is_team_manager|is_team_member|lock_managed_game)\('
  union all
  select 4, 'função aberta para quem não entrou na conta: ' || assinatura from funcoes
   where prosecdef and has_function_privilege('anon', oid, 'execute')
     and nome not in ('is_team_member', 'is_team_owner', 'invite_preview')
  union all
  select 5, 'função que cita e-mail ou autor de nota sem conferir admin: ' || assinatura from funcoes
   where prosrc ~ '(auth\.users|rater)' and prosrc !~ 'is_admin\('
     and not (nome = 'my_team_ratings' and prosrc ~ 't\.ratings_visible'
              and prosrc ~ 'r\.rated_id = \(select public\.active_uid\(\)\)')
  union all
  select 6, 'função com mais de uma versão: ' || nome from funcoes
   where nome in ('set_lineup_slot', 'save_team_draw') group by nome having count(*) <> 1
  union all
  select 7, 'time sem um dono só: ' || t.name from public.teams t
   where (select array_agg(m.user_id) from public.team_members m where m.team_id = t.id and m.role = 'owner')
         is distinct from array[t.owner_id]
  union all
  select 8, 'perfil: coluna aberta demais para gravar: ' || c.column_name
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'profiles' and c.column_name not in ('name', 'avatar_url')
     and has_column_privilege('authenticated', 'public.profiles', c.column_name, 'update')
  union all
  select 9, 'notas: regra que mostra notas de outra pessoa: ' || p.policyname
    from pg_policies p
   where p.schemaname = 'public' and p.tablename = 'peer_ratings' and p.permissive = 'PERMISSIVE'
     and p.cmd <> 'INSERT' and p.qual is distinct from '(rater_id = auth.uid())'
)
select ordem, problema as resultado from problemas
union all
select 0, 'TUDO CERTO' where not exists (select 1 from problemas)
order by ordem;
