with estado as (
  select current_setting('server_version_num')::int >= 150000 as versao,
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'team_members' and column_name = 'side') as dois_times,
         exists (select 1 from pg_constraint
                  where conrelid = 'public.sports'::regclass and conname = 'sports_shape_check'
                    and pg_get_constraintdef(oid) like '%futebol_areia%') as quadras,
         to_regprocedure('public.invite_preview(uuid)') is not null as convite,
         to_regclass('public.blocked_users') is not null as admin,
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'teams' and column_name = 'lineup_two') as modo,
         coalesce((select p.prosrc ~ 'is_team_manager\(' from pg_proc p
                    where p.oid = to_regprocedure('public.set_lineup_two(uuid,boolean)')), false) as modo_novo,
         has_table_privilege(current_user, 'auth.users', 'select') as usuarios,
         exists (select 1 from public.admins) as tem_admin
)
select 1 as ordem, 'O que fazer agora' as item,
       case when admin and modo_novo then 'JÁ APLICADAS. Não cole de novo a 20261217100000_admin.sql nem a 20261218000000_modo_dois_times.sql.'
            when admin then 'Agora cole a 20261218000000_modo_dois_times.sql (também se ela já tinha sido aplicada antes) e rode este bloco de novo.'
            when not versao or not usuarios then 'PARE. Mande este resultado antes de aplicar qualquer arquivo.'
            when not dois_times and not quadras then 'Aplique primeiro 20261216000000_dois_times.sql, depois 20261216100000_quadras.sql, e rode este bloco de novo.'
            when not dois_times then 'Aplique primeiro 20261216000000_dois_times.sql e rode este bloco de novo.'
            when not quadras then 'Aplique primeiro 20261216100000_quadras.sql e rode este bloco de novo.'
            when not convite then 'Aplique primeiro 20261217000000_convite_preview.sql e rode este bloco de novo.'
            else 'PODE APLICAR a 20261217100000_admin.sql. Depois, a 20261218000000_modo_dois_times.sql.' end as resultado
  from estado
union all select 2, '20261216000000_dois_times.sql', case when dois_times then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 3, '20261216100000_quadras.sql', case when quadras then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 4, '20261217000000_convite_preview.sql', case when convite then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 5, '20261217100000_admin.sql', case when admin then 'aplicada' else 'ainda não aplicada' end from estado
union all select 6, '20261218000000_modo_dois_times.sql',
                 case when modo_novo then 'aplicada'
                      when modo then 'versão anterior aplicada: cole de novo depois da admin'
                      else 'ainda não aplicada' end from estado
union all select 7, 'Versão do Postgres (15 ou mais)', case when versao then 'ok' else 'PARE' end from estado
union all select 8, 'SQL Editor lê os e-mails dos usuários', case when usuarios then 'ok' else 'PARE' end from estado
union all select 9, 'Existe pelo menos um admin', case when tem_admin then 'ok' else 'NÃO: ninguém vai abrir o painel' end from estado
order by ordem;
