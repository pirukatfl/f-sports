-- F-sports · Fase 04.2 (Jogo e presença): SQL de conferência da migration
-- 20261215000000_jogo.sql.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo app):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Essencial: blocos 0 e 1 antes da migration, 2a e 2b depois. Os outros são conferência extra.
--   * Troque os marcadores TEAM_ID, OWNER_ID, MEMBER_ID e OTHER_ID (dentro das aspas simples) pelos ids
--     do bloco 0. TEAM_ID é um time de esporte com goleiro (futsal) cujo dono é você; OWNER_ID é você;
--     MEMBER_ID é outro jogador desse time, que NÃO seja admin; OTHER_ID é um terceiro jogador do time
--     (só o bloco 4 usa: sem um terceiro jogador, pule esse bloco).
--   * Todo bloco que escreve está entre begin; e rollback; e não deixa nada gravado.
--     Rode o bloco inteiro, com o rollback no fim.
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.
--   * Vários blocos apagam o jogo do time ou trocam a formação antes de testar. É só dentro do bloco:
--     o rollback devolve tudo.


-- 0. Achar ids · esperado: um time com tem_goleiro true, você como owner e pelo menos um member com admin false
select t.id as team_id, t.name as time, s.formation as formacao_do_esporte, s.has_goalkeeper as tem_goleiro,
       m.user_id, m.role, p.name as jogador,
       exists (select 1 from public.admins a where a.user_id = m.user_id) as admin
  from public.teams t
  join public.sports s on s.key = t.sport
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.id = m.user_id
 order by t.created_at, t.id, m.role desc, p.name;


-- 1. Pré-voo, ANTES da migration · esperado: true | true | false (se vier diferente, PARE e não aplique)
select current_setting('server_version_num')::int >= 150000 as pg15_ou_mais,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'teams'
                  and column_name = 'max_reserves') as limite_existe,
       to_regclass('public.team_games') is not null as ja_aplicada;

-- 1b. O que a migration vai mudar nos times, ANTES dela · informativo: qualquer número serve
--     (o limite some; vagas erradas e formação igual à do esporte são consertadas)
select (select count(*) from public.teams where max_reserves is not null) as times_com_limite,
       (select count(*) from public.teams t
         where (select array_agg(v.slot::int order by v.slot) from public.team_slots v where v.team_id = t.id)
               is distinct from (select array_agg(g) from generate_series(1, public.team_starters(t.id)) g))
         as times_com_vagas_erradas,
       (select count(*) from public.teams t join public.sports s on s.key = t.sport
         where t.formation = s.formation) as times_com_formacao_igual_a_do_esporte;


-- ───────── Daqui para baixo: DEPOIS da migration ─────────

-- 2a. Tabelas, policies e funções · esperado: 2 | 2 | 0 | 0 | 0 | 1
begin;
select (select count(*) from pg_class
         where oid in ('public.team_games'::regclass, 'public.team_game_players'::regclass)
           and relrowsecurity) as tabelas_com_rls,
       (select count(*) from pg_policies
         where schemaname = 'public' and tablename in ('team_games', 'team_game_players')
           and cmd = 'SELECT') as policies_de_leitura,
       (select count(*) from pg_policies
         where schemaname = 'public' and tablename in ('team_games', 'team_game_players')
           and cmd <> 'SELECT') as policies_de_escrita,
       (select count(*) from pg_policies
         where schemaname = 'public' and tablename = 'teams'
           and concat(qual, ' ', with_check) like '%is_admin%') as policies_de_admin_em_teams,
       (select count(*) from pg_proc
         where pronamespace = 'public'::regnamespace
           and prosrc ~ 'max_reserves|team_max_players') as funcoes_com_limite_antigo,
       (select count(*) from pg_proc
         where pronamespace = 'public'::regnamespace
           and proname = 'save_team_draw') as versoes_de_save_team_draw;
rollback;

-- 2b. Vagas e formações consertadas · esperado: 0 | 0 | 0
select (select count(*) from public.teams t
         where (select array_agg(v.slot::int order by v.slot) from public.team_slots v where v.team_id = t.id)
               is distinct from (select array_agg(g) from generate_series(1, public.team_starters(t.id)) g))
         as times_com_vagas_erradas,
       (select count(*) from public.teams t join public.sports s on s.key = t.sport
         where t.formation = s.formation) as times_com_formacao_igual_a_do_esporte,
       (select count(*) from public.team_members m
         where m.slot > public.team_starters(m.team_id)) as jogadores_em_vaga_que_nao_existe;

-- 2c. Privilégios · esperado: false | false | false | false | false | false
begin;
select has_function_privilege('authenticated', 'public.game_phase(text, timestamptz)', 'execute') as usa_fase,
       has_function_privilege('authenticated', 'public.game_spots(uuid)', 'execute') as usa_vagas,
       has_function_privilege('authenticated', 'public.game_queue(uuid)', 'execute') as usa_fila,
       has_function_privilege('authenticated', 'public.lock_managed_game(uuid)', 'execute') as usa_trava,
       has_table_privilege('authenticated', 'public.team_games', 'insert, update, delete') as grava_jogo,
       has_table_privilege('authenticated', 'public.team_game_players', 'insert, update, delete') as grava_presenca;
rollback;


-- ───────── Abrir o jogo ─────────

-- 3a. Dono abre jogo com formação 2-2 e 4 reservas · esperado: open | 12 | 2 | 14
begin;
delete from public.team_games where team_id = 'TEAM_ID';
update public.teams set formation = '2-2' where id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.open_team_game('TEAM_ID', (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Quadra', 4);
select phase as fase, line_spots as vagas_na_linha, goal_spots as vagas_no_gol, line_spots + goal_spots as total
  from public.team_game_summary('TEAM_ID');
rollback;

-- 3b. Dono abre o segundo com um aberto · esperado: ERRO PT409 (game_open)
begin;
delete from public.team_games where team_id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.open_team_game('TEAM_ID', (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Quadra', 4);
select public.open_team_game('TEAM_ID', (now() at time zone 'America/Sao_Paulo') + interval '4 days', 'Outra', 4);
rollback;

-- 3c. Membro comum tenta abrir · esperado: ERRO 42501 (forbidden)
--     (só vale se MEMBER_ID não for admin; admin pode abrir)
begin;
delete from public.team_games where team_id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.open_team_game('TEAM_ID', (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Quadra', 4);
rollback;


-- ───────── Presença e lista de espera ─────────

-- 4. Precisa de OTHER_ID. Duas vagas na linha, três confirmam, um desiste · esperado: 1 | OTHER_ID | 0
--    (espera do terceiro antes, quem subiu quando MEMBER_ID desistiu, espera do terceiro depois)
begin;
delete from public.team_games where team_id = 'TEAM_ID';
update public.teams set formation = '1' where id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.jogo', public.open_team_game('TEAM_ID',
         (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Quadra', 0)::text, true);
select * from public.set_game_presence(current_setting('fs.jogo')::uuid, 'OWNER_ID', 'line');
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select * from public.set_game_presence(current_setting('fs.jogo')::uuid, 'MEMBER_ID', 'line');
select set_config('request.jwt.claims', json_build_object('sub', 'OTHER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.antes', r.wait::text, true)
  from public.set_game_presence(current_setting('fs.jogo')::uuid, 'OTHER_ID', 'line') r;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.subiu', array_to_string(r.promoted, ','), true)
  from public.set_game_presence(current_setting('fs.jogo')::uuid, 'MEMBER_ID', 'out') r;
select current_setting('fs.antes') as espera_antes, current_setting('fs.subiu') as quem_subiu, l.wait as espera_depois
  from public.team_game_list(current_setting('fs.jogo')::uuid) l
 where l.user_id = 'OTHER_ID';
rollback;


-- ───────── A hora do jogo ─────────

-- 5a. Jogo começou há 1 hora e o membro responde · esperado: ERRO PT423 (game_started)
--     (só vale se MEMBER_ID não for admin)
begin;
delete from public.team_games where team_id = 'TEAM_ID';
insert into public.team_games (id, team_id, starts_at, place, reserves)
values ('00000000-0000-4000-8000-000000000042', 'TEAM_ID', now() - interval '1 hour', 'Quadra', 4);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select * from public.set_game_presence('00000000-0000-4000-8000-000000000042', 'MEMBER_ID', 'line');
rollback;

-- 5b. Jogo começou há 1 hora e o dono marca o membro · esperado: started | line | 0
begin;
delete from public.team_games where team_id = 'TEAM_ID';
insert into public.team_games (id, team_id, starts_at, place, reserves)
values ('00000000-0000-4000-8000-000000000042', 'TEAM_ID', now() - interval '1 hour', 'Quadra', 4);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select * from public.set_game_presence('00000000-0000-4000-8000-000000000042', 'MEMBER_ID', 'line');
select s.phase as fase, l.answer as resposta, l.wait as espera
  from public.team_game_summary('TEAM_ID') s
 cross join lateral public.team_game_list(s.game_id) l
 where l.user_id = 'MEMBER_ID';
rollback;

-- 5c. Passadas 13 horas, ninguém muda mais nada · esperado: ERRO PT410 (game_over)
--     (o membro é testado primeiro; se ele passasse, o erro seria P0001 "membro passou")
begin;
delete from public.team_games where team_id = 'TEAM_ID';
insert into public.team_games (id, team_id, starts_at, place, reserves)
values ('00000000-0000-4000-8000-000000000042', 'TEAM_ID', now() - interval '13 hours', 'Quadra', 4);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
do $$ begin
  perform public.set_game_presence('00000000-0000-4000-8000-000000000042', 'MEMBER_ID', 'line');
  raise exception 'membro passou';
exception when sqlstate 'PT410' then null;
end $$;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select * from public.set_game_presence('00000000-0000-4000-8000-000000000042', 'MEMBER_ID', 'line');
rollback;

-- 5d. Passadas 13 horas, o dono abre o próximo com a lista zerada · esperado: open | Outra | 0 | closed
begin;
delete from public.team_games where team_id = 'TEAM_ID';
insert into public.team_games (id, team_id, starts_at, place, reserves, created_at)
values ('00000000-0000-4000-8000-000000000042', 'TEAM_ID', now() - interval '13 hours', 'Quadra', 4, now() - interval '2 days');
insert into public.team_game_players (game_id, team_id, user_id, answer)
values ('00000000-0000-4000-8000-000000000042', 'TEAM_ID', 'MEMBER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.open_team_game('TEAM_ID', (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Outra', 4);
select phase as fase, place as local, line_in + goal_in as confirmados,
       (select g.status from public.team_games g
         where g.id = '00000000-0000-4000-8000-000000000042') as jogo_antigo
  from public.team_game_summary('TEAM_ID');
rollback;


-- ───────── Admin ─────────

-- 6. Admin fora do time abre e marca, e "Seus times" dele não muda · esperado: open | 1 | true | 0
--    (MEMBER_ID vira admin e sai do time só dentro do bloco)
begin;
delete from public.team_games where team_id = 'TEAM_ID';
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.times', count(*)::text, true) from public.teams;
reset role;
insert into public.admins (user_id) values ('MEMBER_ID') on conflict do nothing;
set local role authenticated;
select set_config('fs.jogo', public.open_team_game('TEAM_ID',
         (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Quadra', 4)::text, true);
select * from public.set_game_presence(current_setting('fs.jogo')::uuid, 'OWNER_ID', 'line');
select s.phase as fase, s.line_in as confirmados,
       (select count(*) from public.teams) = current_setting('fs.times')::int as seus_times_iguais,
       (select count(*) from public.teams where id = 'TEAM_ID') as time_em_seus_times
  from public.team_game_summary('TEAM_ID') s;
rollback;


-- ───────── Correções da revisão da 04.1 e convite ─────────

-- 7a. save_team_draw com três argumentos, como o app antigo chama · esperado: equilibrado | 2-2 | 2
begin;
update public.teams set formation = '2-2' where id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.save_team_draw(p_team => 'TEAM_ID', p_mode => 'equilibrado', p_picks => jsonb_build_array(
         jsonb_build_object('user_id', 'OWNER_ID', 'side', 1, 'slot', 1),
         jsonb_build_object('user_id', 'MEMBER_ID', 'side', 2, 'slot', 1)));
select d.mode, d.formation,
       (select count(*) from public.team_draw_players x where x.team_id = d.team_id) as jogadores
  from public.team_draws d
 where d.team_id = 'TEAM_ID';
rollback;

-- 7b. Sorteio feito com 3-1 num time que agora usa 2-2 · esperado: ERRO PT409 (stale_draw)
begin;
update public.teams set formation = '2-2' where id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.save_team_draw(p_team => 'TEAM_ID', p_mode => 'equilibrado', p_picks => jsonb_build_array(
         jsonb_build_object('user_id', 'OWNER_ID', 'side', 1, 'slot', 1),
         jsonb_build_object('user_id', 'MEMBER_ID', 'side', 2, 'slot', 1)),
       p_formation => '3-1', p_goalkeeper => true);
rollback;

-- 7c. Time escolhe 2-2 e depois o esporte vira 2-2 · esperado: 2-2 | null | 1,2,3,4,5
--     (troca a formação do ESPORTE INTEIRO dentro do bloco; quem desfaz é o rollback)
begin;
update public.sports set formation = '1-2-1' where key = (select sport from public.teams where id = 'TEAM_ID');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_formation('TEAM_ID', '2-2');
reset role;
select set_config('fs.antes', formation, true) from public.teams where id = 'TEAM_ID';
update public.sports set formation = '2-2' where key = (select sport from public.teams where id = 'TEAM_ID');
select current_setting('fs.antes') as formacao_antes, t.formation as formacao_depois,
       (select string_agg(v.slot::text, ',' order by v.slot) from public.team_slots v where v.team_id = t.id) as vagas
  from public.teams t
 where t.id = 'TEAM_ID';
rollback;

-- 7d. Link válido mostra o nome e sempre entra · esperado: nome do time | true
begin;
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
insert into public.team_invites (token, team_id, created_by)
values ('00000000-0000-4000-8000-000000000042', 'TEAM_ID', 'OWNER_ID');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.invite_team_name('00000000-0000-4000-8000-000000000042') as nome,
       public.accept_invite('00000000-0000-4000-8000-000000000042') = 'TEAM_ID' as entrou;
rollback;
