-- F-sports · Fase 17 (temporada): conferência da migration 20270120000000_temporada.sql.
--
-- Como usar (SQL Editor do Supabase): o editor mostra só o resultado da última consulta, então rode UM bloco por vez.
-- Os dois só leem; nada muda no banco.
--   Bloco 0, ANTES de aplicar: a primeira linha diz o que fazer.
--   Bloco 1, DEPOIS de aplicar: tem de responder uma linha só, "TUDO CERTO". Cada outra linha é um problema.
--   O bloco 1 substitui o do 16-verify.sql como conferência geral: tem as mesmas regras, mais as da fase 17.
--
-- As únicas funções abertas a quem não entrou na conta são is_team_member, is_team_owner, invite_preview,
-- guest_game, guest_join, guest_status e guest_leave. A fase 17 não abre nenhuma.


-- 0. Pré-voo, ANTES · só lê · esperado: "PODE APLICAR a 20270120000000_temporada.sql"
select case
         when to_regclass('public.badge_awards') is not null then 'JÁ APLICADA: rode o bloco 1'
         when to_regclass('public.game_marks') is null or to_regprocedure('public.cancel_team_game_series(uuid)') is null
           then 'Aplique primeiro as migrations anteriores (até 20270119000000_jogo_vira_em_4_horas.sql) e rode este bloco de novo.'
         else 'PODE APLICAR a 20270120000000_temporada.sql'
       end as o_que_fazer;

-- 1. Conferência, DEPOIS · só lê · esperado: uma linha só, "TUDO CERTO"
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
     and prosrc !~ '(active_uid|is_blocked|is_admin|is_team_owner|is_team_manager|is_team_member|lock_managed_game|guest_link_game|night_lock)\('
  union all
  select 4, 'função aberta para quem não entrou na conta: ' || assinatura from funcoes
   where prosecdef and has_function_privilege('anon', oid, 'execute')
     and nome not in ('is_team_member', 'is_team_owner', 'invite_preview',
                      'guest_game', 'guest_join', 'guest_status', 'guest_leave')
  union all
  select 5, 'função que cita e-mail ou autor de nota sem conferir admin: ' || assinatura from funcoes
   where prosrc ~ '(auth\.users|rater)' and prosrc !~ 'is_admin\('
     and not (nome = 'my_team_ratings' and prosrc ~ 't\.ratings_visible'
              and prosrc ~ 'r\.rated_id = \(select public\.active_uid\(\)\)')
     and nome <> 'team_overall' -- só médias, nunca quem deu a nota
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
  select 16, 'convidado: tabela gravável direto ou aberta a quem não entrou: ' || t.nome
    from (values ('team_game_guests'), ('team_draw_guests'), ('team_guest_links')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
      or has_table_privilege('anon', 'public.' || t.nome, 'insert')
      or has_table_privilege('anon', 'public.' || t.nome, 'update')
      or has_table_privilege('anon', 'public.' || t.nome, 'delete')
  union all
  select 17, 'convidado: nome, nível e segredo legíveis direto da tabela'
   where has_table_privilege('authenticated', 'public.team_game_guests', 'select')
  union all
  select 18, 'convidado: função interna aberta: ' || p.oid::regprocedure::text
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('game_queue', 'game_queue_full', 'guest_insert', 'guest_link_game', 'guest_promoted',
                       'guest_clean_name', 'guest_secret_hash', 'roll_one_team_game')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 19, 'convidado: falta a função: ' || f.assinatura
    from (values ('add_guest(uuid,text,text,integer)'), ('update_guest(uuid,text,text,integer)'), ('remove_guest(uuid)'),
                 ('set_guest_paid(uuid,boolean)'), ('set_guest_link(uuid,boolean,boolean)'), ('team_game_guests_list(uuid)'),
                 ('team_guest_details(uuid)'), ('guest_game(uuid)'), ('guest_join(uuid,text,text,text)'),
                 ('guest_status(uuid,text)'), ('guest_leave(uuid,uuid,text)'), ('guest_team(uuid)'),
                 ('save_team_draw(uuid,text,jsonb,text,boolean,uuid,text,jsonb)')) f(assinatura)
   where to_regprocedure('public.' || f.assinatura) is null
  union all
  select 20, 'noite: tabela gravável direto ou aberta a quem não entrou: ' || t.nome
    from (values ('team_night_rules'), ('game_nights'), ('game_sides'), ('game_side_players'), ('night_events'),
                 ('game_matches')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
      or has_table_privilege('anon', 'public.' || t.nome, 'insert')
      or has_table_privilege('anon', 'public.' || t.nome, 'update')
      or has_table_privilege('anon', 'public.' || t.nome, 'delete')
      or (t.nome <> 'team_night_rules' and has_table_privilege('authenticated', 'public.' || t.nome, 'select'))
  union all
  select 21, 'noite: função interna aberta: ' || p.oid::regprocedure::text
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('night_lock', 'night_can_score', 'night_recompute')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 22, 'noite: falta a função: ' || f.assinatura
    from (values ('night_state(uuid)'), ('set_night_rules(uuid,integer,integer,text,integer,text)'),
                 ('start_night(uuid,jsonb,text)'), ('take_board(uuid)'), ('night_apply(uuid,jsonb)'),
                 ('end_night(uuid)')) f(assinatura)
   where to_regprocedure('public.' || f.assinatura) is null
  union all
  select 23, 'resenha: nota rápida legível ou gravável direto da tabela'
   where has_table_privilege('authenticated', 'public.game_vibes', 'select')
      or has_table_privilege('authenticated', 'public.game_vibes', 'insert')
      or has_table_privilege('authenticated', 'public.game_vibes', 'update')
      or has_table_privilege('authenticated', 'public.game_vibes', 'delete')
      or has_table_privilege('anon', 'public.game_vibes', 'select')
      or has_table_privilege('anon', 'public.game_vibes', 'insert')
      or exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = 'game_vibes'
                    and p.permissive = 'PERMISSIVE')
  union all
  select 24, 'resenha: falta a função: ' || f.assinatura
    from (values ('team_scorers(uuid,timestamp with time zone,timestamp with time zone)'), ('set_game_vibe(uuid,uuid,integer)'),
                 ('my_given_vibes(uuid)'), ('my_game_vibes(uuid)'), ('admin_game_vibes(uuid)'),
                 ('admin_delete_vibe(uuid,uuid,uuid)')) f(assinatura)
   where to_regprocedure('public.' || f.assinatura) is null
  union all
  select 25, 'resenha: falta o autor do gol ou o gatilho da nota rápida'
   where not exists (select 1 from information_schema.columns c where c.table_schema = 'public'
                        and c.table_name = 'night_events' and c.column_name = 'scorer_id')
      or not exists (select 1 from pg_trigger t where t.tgname = 'team_games_reset_vibes' and not t.tgisinternal)
  union all
  select 26, 'regras: tabela gravável direto ou aberta a quem não entrou: ' || t.nome
    from (values ('team_rules'), ('game_marks'), ('push_outbox'), ('notice_prefs')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
      or has_table_privilege('anon', 'public.' || t.nome, 'insert')
      or (t.nome in ('game_marks', 'push_outbox') and has_table_privilege('authenticated', 'public.' || t.nome, 'select'))
  union all
  select 27, 'regras: função do carteiro ou interna aberta: ' || p.oid::regprocedure::text
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('queue_due_notices', 'claim_notices', 'finish_notice', 'notify_promoted', 'notice_send_at')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 28, 'regras: falta a função: ' || f.assinatura
    from (values ('set_team_rules(uuid,boolean,integer,boolean,integer,boolean)'), ('set_arrival(uuid,text,boolean)'),
                 ('set_no_show(uuid,text,boolean)'), ('game_marks_list(uuid)'), ('my_absences(uuid)'),
                 ('team_absences(uuid)'), ('set_notice_pref(uuid,boolean)')) f(assinatura)
   where to_regprocedure('public.' || f.assinatura) is null
  union all
  select 29, 'regras: falta o gatilho: ' || g.nome
    from (values ('team_games_priority'), ('team_games_reset_marks'), ('team_game_players_class')) g(nome)
   where not exists (select 1 from pg_trigger t where t.tgname = g.nome and not t.tgisinternal)
  union all
  select 30, 'temporada: tabela legível ou gravável direto: ' || t.nome
    from (values ('badge_awards'), ('member_breaks')) t(nome)
   where has_table_privilege('authenticated', 'public.' || t.nome, 'select')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'insert')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'update')
      or has_table_privilege('authenticated', 'public.' || t.nome, 'delete')
      or has_table_privilege('anon', 'public.' || t.nome, 'select')
      or has_table_privilege('anon', 'public.' || t.nome, 'insert')
  union all
  select 31, 'temporada: função interna aberta: ' || p.oid::regprocedure::text
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('badge_progress', 'settle_badges', 'settle_badges_before_leave')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 32, 'temporada: falta a função: ' || f.assinatura
    from (values ('player_badges(uuid)'), ('team_badges(uuid)'), ('set_injured(boolean)'), ('my_break()'),
                 ('season_recap(uuid,timestamp with time zone,timestamp with time zone)'),
                 ('team_recap(uuid,timestamp with time zone,timestamp with time zone)')) f(assinatura)
   where to_regprocedure('public.' || f.assinatura) is null
  union all
  select 33, 'temporada: falta o gatilho de sair do time ou a coluna de quem convidou'
   where not exists (select 1 from pg_trigger t where t.tgname = 'settle_badges_before_leave' and not t.tgisinternal)
      or not exists (select 1 from information_schema.columns c where c.table_schema = 'public'
                        and c.table_name = 'team_members' and c.column_name = 'invited_by')
      or has_column_privilege('authenticated', 'public.team_members', 'invited_by', 'update')
)
select ordem, problema as resultado from problemas
union all
select 0, 'TUDO CERTO' where not exists (select 1 from problemas)
order by ordem;
