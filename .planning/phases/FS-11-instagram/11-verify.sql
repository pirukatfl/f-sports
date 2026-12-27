-- F-sports · Fase 11 (Instagram): conferência da 20270108000000_instagram.sql.
-- Cole no SQL Editor do Supabase DEPOIS do arquivo. Só lê. Tem de responder uma linha só: TUDO CERTO.
-- É a conferência da fase 10, mais a do Instagram.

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
     and prosrc !~ '(active_uid|is_blocked|is_admin|is_team_owner|is_team_manager|is_team_member|lock_managed_game|guest_link_game)\('
  union all
  select 4, 'função aberta para quem não entrou na conta: ' || assinatura from funcoes
   where prosecdef and has_function_privilege('anon', oid, 'execute')
     and nome not in ('is_team_member', 'is_team_owner', 'invite_preview',
                      'guest_game', 'guest_join', 'guest_status', 'guest_leave')
  union all
  select 5, 'função que cita e-mail ou autor de nota sem conferir admin: ' || assinatura from funcoes
   where prosrc ~ '(auth\.users|rater)' and prosrc !~ 'is_admin\('
     and nome <> 'team_overall' -- só médias do time, nunca quem deu a nota (fase de habilidades)
     and not (nome = 'my_team_ratings' and prosrc ~ 't\.ratings_visible'
              and prosrc ~ 'r\.rated_id = \(select public\.active_uid\(\)\)')
     and not (nome = 'team_player_ratings' and prosrc ~ 't\.ratings_visible' and prosrc ~ 'is_team_manager\(')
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
   where c.table_schema = 'public' and c.table_name = 'profiles' and c.column_name not in ('name', 'avatar_url', 'club_id')
     and has_column_privilege('authenticated', 'public.profiles', c.column_name, 'update')
  union all
  select 9, 'notas: regra que mostra notas de outra pessoa: ' || p.policyname
    from pg_policies p
   where p.schemaname = 'public' and p.tablename = 'peer_ratings' and p.permissive = 'PERMISSIVE'
     and p.cmd <> 'INSERT' and p.qual is distinct from '(rater_id = auth.uid())'
  union all
  -- MVP: só vale a regra "o voto é meu ou eu sou admin". Tira da regra os pedaços permitidos; se sobrar algo, é outra regra.
  select 10, 'MVP: regra que mostra voto de outra pessoa: ' || p.policyname
    from pg_policies p
   where p.schemaname = 'public' and p.tablename = 'game_mvp_votes' and p.permissive = 'PERMISSIVE'
     and (p.cmd <> 'SELECT'
          or p.qual is null
          or p.qual !~ 'voter_id' or p.qual !~ 'is_admin\('
          or regexp_replace(p.qual, 'voter_id|auth\.uid\(\)|is_admin\(\)|public\.|select|as uid|or|[=() ]', '', 'gi') <> '')
  union all
  select 11, 'MVP: contagem aberta a quem não é admin: ' || p.policyname
    from pg_policies p
   where p.schemaname = 'public' and p.tablename = 'game_mvp_tally' and p.permissive = 'PERMISSIVE'
     and (p.cmd <> 'SELECT' or p.qual is null or p.qual !~ 'is_admin\('
          or regexp_replace(p.qual, 'is_admin\(\)|public\.|[() ]', '', 'gi') <> '')
  union all
  select 12, 'MVP: tabela gravável direto: ' || t.nome
    from (values ('game_mvp_votes'), ('game_mvp_results'), ('game_mvp_tally')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
      or has_table_privilege('anon', 'public.' || t.nome, 'insert')
      or has_table_privilege('anon', 'public.' || t.nome, 'update')
      or has_table_privilege('anon', 'public.' || t.nome, 'delete')
  union all
  select 13, 'MVP: função interna aberta: ' || p.oid::regprocedure::text
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('mvp_vote_end', 'mvp_phase', 'settle_game_mvp', 'mvp_month_winners', 'team_games_reset_mvp',
                       'mvp_pending_games', 'settle_mvp_before_leave', 'settle_mvp_before_reserves',
                       'settle_mvp_before_team_formation', 'settle_mvp_before_sport')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 14, 'MVP: falta a função: ' || f.assinatura
    from (values ('vote_mvp(uuid,uuid)'), ('settle_team_mvps(uuid)'), ('team_mvp(uuid)'),
                 ('team_mvp_history(uuid,integer)'), ('team_month_mvps(uuid)'), ('player_mvps(uuid)'),
                 ('admin_team_mvp_votes(uuid,integer)'), ('admin_delete_mvp_vote(uuid,uuid)')) f(assinatura)
   where to_regprocedure('public.' || f.assinatura) is null
  union all
  -- 20261224000000_mvp_congelado.sql: sair do time, mudar reservas ou formação apura antes (a lista de quando fechou)
  select 15, 'MVP: falta o gatilho (aplique 20261224000000_mvp_congelado.sql): ' || g.nome
    from (values ('settle_mvp_before_leave'), ('settle_mvp_before_reserves'), ('settle_mvp_before_team_formation'),
                 ('settle_mvp_before_sport')) g(nome)
   where not exists (select 1 from pg_trigger t where t.tgname = g.nome and not t.tgisinternal)
  union all
  select 16, 'álbum: tabela gravável direto ou aberta: ' || t.nome
    from (values ('team_media'), ('media_settings'), ('media_trash')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
  union all
  select 17, 'álbum: o lixo está legível' where has_table_privilege('authenticated', 'public.media_trash', 'select')
  union all
  select 18, 'álbum: o bucket team-media falta, está público ou sem limite'
   where not exists (select 1 from storage.buckets where id = 'team-media' and not public and file_size_limit = 52428800)
  union all
  select 19, 'álbum: falta a regra do bucket: ' || r.nome
    from (values ('álbum: ver'), ('álbum: subir'), ('álbum: remover apagado')) r(nome)
   where not exists (select 1 from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname = r.nome)
  union all
  select 20, 'álbum: falta o gatilho do lixo'
   where not exists (select 1 from pg_trigger t where t.tgname = 'trash_team_media' and not t.tgisinternal)
  union all
  select 21, 'instagram: tabela gravável direto ou aberta: ' || t.nome
    from (values ('instagram_settings'), ('team_instagram'), ('instagram_posts'), ('instagram_post_items')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
  union all
  select 22, 'instagram: o esquema private está aberto para ' || r.nome
    from (values ('anon'), ('authenticated')) r(nome) where has_schema_privilege(r.nome, 'private', 'usage')
  union all
  select 23, 'instagram: tabela do token legível por ' || r.nome || ': ' || t.nome
    from (values ('anon'), ('authenticated')) r(nome), (values ('instagram_tokens'), ('instagram_states')) t(nome)
   where has_table_privilege(r.nome, 'private.' || t.nome, 'select')
  union all
  select 24, 'instagram: função interna aberta: ' || p.oid::regprocedure::text
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like 'ig\_%'
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 25, 'instagram: função de quem está logado toca no token: ' || assinatura from funcoes
   where has_function_privilege('authenticated', oid, 'execute') and prosrc ~ '(vault\.|instagram_tokens|ig_token)'
     and not (nome = 'disconnect_instagram' and pg_get_function_result(oid) = 'void')
  union all
  select 26, 'instagram: falta o gatilho que apaga o segredo'
   where not exists (select 1 from pg_trigger t where t.tgname = 'drop_instagram_secret' and not t.tgisinternal)
  union all
  select 27, 'instagram: falta a regra do bucket: ' || r.nome
    from (values ('álbum: ajuste do instagram'), ('álbum: trocar ajuste do instagram')) r(nome)
   where not exists (select 1 from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname = r.nome)
)
select ordem, problema as resultado from problemas
union all
select 0, 'TUDO CERTO' where not exists (select 1 from problemas)
order by ordem;
