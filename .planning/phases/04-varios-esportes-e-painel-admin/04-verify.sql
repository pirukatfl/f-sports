-- F-sports · Fase 4 (Vários esportes e painel admin): SQL de conferência da migration
-- 20261213000000_esportes.sql.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo .env.local):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Troque os marcadores TEAM_ID, OWNER_ID, MEMBER_ID e ADMIN_ID (dentro das aspas simples)
--     pelos ids dos blocos 0a e 0b. TEAM_ID é um time de futsal, OWNER_ID é o dono dele,
--     MEMBER_ID é um membro de TEAM_ID que não é o dono, ADMIN_ID é o seu id (bloco 0b;
--     normalmente o mesmo que OWNER_ID).
--   * SEU_EMAIL_AQUI aparece só nos blocos 0b e 3a: troque pelo email com que você entra no app
--     apenas no editor. O seu email NUNCA deve ser salvo neste arquivo nem commitado.
--   * Todo bloco de teste que escreve está entre begin; ... rollback; e não deixa nada gravado.
--     A exceção é o bloco 3a (marcar você como admin), que grava de verdade.
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.


-- 0a. Achar ids · esperado: um time de futsal com o dono e pelo menos um membro
select t.id as team_id, t.name as time, t.sport, m.user_id, m.role, p.name
  from public.teams t
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.id = m.user_id
 order by t.created_at, m.role desc;

-- 0b. O seu id (ADMIN_ID) · esperado: 1 linha; o id é o ADMIN_ID
select id, email from auth.users where email = 'SEU_EMAIL_AQUI';


-- 1. Pré-voo (rode ANTES da migration)
-- 1a. Versão do Postgres · esperado: true (se vier false, PARE e não aplique a migration)
select current_setting('server_version_num')::int >= 150000 as pg15_ou_mais,
       current_setting('server_version') as versao;

-- 1b. Posições em uso · esperado: só GOL, FIX, ALA, PIV ou nulo
select position, count(*) from public.team_members group by 1 order by 1;

-- 1c. Vagas em uso · esperado: maior slot <= 5
select max(slot) as maior_slot, count(slot) as titulares from public.team_members;

-- 1d. Habilidades com nome fora de 2 a 30 letras · esperado: nenhuma linha
select key, label, char_length(label) as letras
  from public.skills
 where char_length(label) not between 2 and 30;

-- 1e. Checks de team_members · esperado: team_members_position_check e team_members_slot_check presentes
select conname, pg_get_constraintdef(oid) as definicao
  from pg_constraint
 where conrelid = 'public.team_members'::regclass and contype = 'c'
 order by 1;

-- 1f. Policies que a migration recria · esperado: 3 linhas
select tablename, policyname, cmd
  from pg_policies
 where schemaname = 'public'
   and policyname in ('cria time próprio', 'avalia colega do time', 'edita a própria nota')
 order by 1, 2;

-- 1g. Tabelas novas ainda não existem · esperado: null, null, null
select to_regclass('public.admins') as admins,
       to_regclass('public.positions') as positions,
       to_regclass('public.sport_slots') as sport_slots;


-- 2. Estrutura (rode DEPOIS da migration; um bloco por vez)
-- 2a. Esportes · esperado: futsal | Futsal | true | 1-2-1 | true | quadra | 5
select key, label, active, formation, has_goalkeeper, shape, starters
  from public.sports
 order by sort;

-- 2b. Vagas do futsal · esperado: 1 GOL, 2 FIX, 3 ALA, 4 ALA, 5 PIV
select slot, position from public.sport_slots where sport = 'futsal' order by slot;

-- 2c. Posições · esperado: GOL Goleiro 1, FIX Fixo 2, ALA Ala 3, PIV Pivô 4, todas ativas
select sport, key, label, sort, active from public.positions order by sport, sort;

-- 2d. Esporte dos jogadores · esperado: só futsal
select coalesce(sport, '(nulo)') as sport, count(*) from public.team_members group by 1 order by 1;

-- 2e. Checks e chaves estrangeiras de team_members · esperado: team_members_position_fkey,
--     team_members_slot_fkey com ON DELETE SET NULL (slot), team_members_team_sport_fkey;
--     sem team_members_position_check nem team_members_slot_check
select conname, contype, pg_get_constraintdef(oid) as definicao
  from pg_constraint
 where conrelid = 'public.team_members'::regclass and contype in ('c', 'f')
 order by 1;

-- 2f. Funções novas · esperado: prosecdef true em todas menos formation_sum;
--     proconfig {search_path=""} em todas
select proname, prosecdef, proconfig
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('is_admin', 'sync_sport_slots', 'sport_team_counts', 'sport_teams_over',
                   'teams_by_sport', 'formation_sum')
 order by 1;

-- 2g. Privilégios · esperado: false, true, false, false, false, false
select has_function_privilege('anon', 'public.is_admin()', 'execute') as anon_is_admin,
       has_function_privilege('authenticated', 'public.is_admin()', 'execute') as auth_is_admin,
       has_function_privilege('authenticated', 'public.sync_sport_slots()', 'execute') as auth_sync,
       has_function_privilege('anon', 'public.teams_by_sport()', 'execute') as anon_times,
       has_table_privilege('authenticated', 'public.admins', 'insert') as auth_insere_admin,
       has_table_privilege('authenticated', 'public.sports', 'delete') as auth_apaga_esporte;

-- 2h. Colunas que logados podem editar · esperado:
--     positions: active, label, sort
--     skills: active, label, short, sort
--     sport_slots: position
--     sports: active, formation, has_goalkeeper, label, shape, sort
--     team_members: number, position, slot
--     teams: name
select table_name, string_agg(column_name, ', ' order by column_name) as colunas
  from information_schema.column_privileges
 where table_schema = 'public'
   and table_name in ('sports', 'positions', 'sport_slots', 'skills', 'teams', 'team_members')
   and grantee = 'authenticated' and privilege_type = 'UPDATE'
 group by 1
 order by 1;

-- 2i. Policies · esperado: inclui "admin vê o próprio registro" (admins); "admin cria esporte",
--     "admin edita esporte" (sports); "posições públicas", "admin cria posição", "admin edita posição"
--     (positions); "vagas públicas", "admin sugere posição da vaga" (sport_slots); "admin cria habilidade",
--     "admin edita habilidade" (skills); "cria time próprio" recriada (teams, com s.active no with check);
--     nenhuma policy de delete em sports, positions, sport_slots ou skills
select tablename, policyname, cmd, with_check
  from pg_policies
 where schemaname = 'public'
   and tablename in ('admins', 'sports', 'positions', 'sport_slots', 'skills', 'teams')
 order by 1, 2;


-- 3. Admin
-- 3a. MARCAR VOCÊ COMO ADMIN (grava de verdade, fora de begin/rollback).
--     Troque SEU_EMAIL_AQUI pelo seu email só no editor; nunca salve nem commite o email.
--     esperado: INSERT 0 1 (ou INSERT 0 0 se você já era admin)
insert into public.admins (user_id)
select id from auth.users where email = 'SEU_EMAIL_AQUI'
on conflict do nothing;

-- 3b. Quem é admin · esperado: 1 linha com o seu email
select a.user_id, u.email
  from public.admins a
  join auth.users u on u.id = a.user_id;

-- 3c. Admin vê tudo · esperado: true, total de times, 1
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select public.is_admin() as admin,
       (select count(*) from public.teams_by_sport()) as times,
       (select count(*) from public.sport_team_counts()) as esportes;
rollback;

-- 3d. Membro comum não vê nada · esperado: false, 0, 0
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.is_admin() as admin,
       (select count(*) from public.teams_by_sport()) as times,
       (select count(*) from public.sport_team_counts()) as esportes;
rollback;

-- 3e. Membro tenta se marcar admin · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.admins (user_id) values ('MEMBER_ID');
rollback;

-- 3f. Membro cria esporte · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.sports (key, label, formation) values ('xadrez', 'Xadrez', '1');
rollback;

-- 3g. Membro edita esporte · esperado: nenhuma linha
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
update public.sports set label = 'Hack' where key = 'futsal' returning key;
rollback;

-- 3h. Sem login · esperado: ERRO 42501 (permissão negada para a função is_admin)
begin;
set local role anon;
select public.is_admin();
rollback;


-- 4. Escrita do admin (personificando ADMIN_ID; cada bloco desfeito no rollback)
-- 4a. Cria futebol 4-4-2 + goleiro · esperado: false | 11 | 11
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
insert into public.sports (key, label, formation, has_goalkeeper, shape)
values ('futebol', 'Futebol', '4-4-2', true, 'campo');
select s.active, s.starters,
       (select count(*) from public.sport_slots v where v.sport = s.key) as vagas
  from public.sports s
 where s.key = 'futebol';
rollback;

-- 4b. Linha com zero · esperado: ERRO 23514 (sports_formation_check)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
insert into public.sports (key, label, formation) values ('futebol', 'Futebol', '1-0-4');
rollback;

-- 4c. Titulares demais (6-6-6 + goleiro = 19) · esperado: ERRO 23514 (sports_starters_check)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
insert into public.sports (key, label, formation, has_goalkeeper) values ('futebol', 'Futebol', '6-6-6', true);
rollback;

-- 4d. Renomear a chave do esporte · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
update public.sports set key = 'futsal2' where key = 'futsal';
rollback;

-- 4e. Apagar esporte · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
delete from public.sports where key = 'futsal';
rollback;

-- 4f. Nova posição e sugestão da vaga 2 · esperado: ZAG
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
insert into public.positions (sport, key, label, sort) values ('futsal', 'ZAG', 'Zagueiro', 5);
update public.sport_slots set position = 'ZAG' where sport = 'futsal' and slot = 2 returning position;
rollback;

-- 4g. Sugestão com posição de outro esporte · esperado: ERRO 23503 (sport_slots_sport_position_fkey)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
insert into public.sports (key, label, formation, has_goalkeeper, shape)
values ('futebol', 'Futebol', '4-4-2', true, 'campo');
update public.sport_slots set position = 'FIX' where sport = 'futebol' and slot = 2;
rollback;

-- 4h. Habilidade com chave já usada · esperado: ERRO 23505 (skills_pkey)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
insert into public.skills (key, label, sort, sport) values ('passe', 'Passe', 8, 'futsal');
rollback;

-- 4i. Apagar posição · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
delete from public.positions where sport = 'futsal' and key = 'PIV';
rollback;

-- 4j. Apagar habilidade · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
delete from public.skills where key = 'passe';
rollback;

-- 4k. Diminuir titulares (futsal 1-1 + goleiro = 3) · esperado: ninguém nos slots 4 e 5; quem estava
--     neles ficou com slot nulo (escale alguém no slot 4 ou 5 pelo app antes, para ver o efeito)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
update public.sports set formation = '1-1' where key = 'futsal';
select m.user_id, m.slot
  from public.team_members m
 where m.team_id = 'TEAM_ID'
 order by m.slot nulls last;
rollback;


-- 5. Times (cada bloco desfeito no rollback)
-- 5a. Time com esporte desativado (vôlei criado como postgres) · esperado: ERRO 42501
begin;
insert into public.sports (key, label, formation, has_goalkeeper) values ('volei', 'Vôlei', '3-3', false);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.teams (name, sport) values ('Teste 5a', 'volei');
rollback;

-- 5b. Time com esporte que não existe · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.teams (name, sport) values ('Teste 5b', 'xadrez');
rollback;

-- 5c. Time sem esporte informado · esperado: futsal | futsal
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.teams (name) values ('Teste 5c');
select t.sport, m.sport as sport_do_dono
  from public.teams t
  join public.team_members m on m.team_id = t.id
 where t.name = 'Teste 5c';
rollback;


-- 6. Escalação e notas (cada bloco desfeito no rollback)
-- 6a. Slot 6 no futsal · esperado: ERRO 22023 (invalid_slot)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_lineup_slot('TEAM_ID', 'MEMBER_ID', 6);
rollback;

-- 6b. Posição que não é do futsal · esperado: ERRO 23503 (team_members_position_fkey)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.team_members set position = 'ZAG' where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
rollback;

-- 6c. Slot 9 direto na tabela · esperado: ERRO 23503 (team_members_slot_fkey)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.team_members set slot = 9 where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
rollback;

-- 6d. Escalar no slot 2 · esperado: 2 e a posição que ele já tinha, ou FIX se não tinha
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_lineup_slot('TEAM_ID', 'MEMBER_ID', 2);
select slot, position from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
rollback;

-- 6e. Nota em habilidade desativada (desativada como postgres) · esperado: ERRO 42501
begin;
update public.skills set active = false where key = 'passe';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'passe', 80);
rollback;

-- 6f. Jogador troca o próprio esporte · esperado: ERRO 42501 (permissão negada)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
update public.team_members set sport = 'futebol' where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
rollback;


-- Opcional (fase 3): os blocos 3a a 3c de .planning/phases/03-habilidades/03-verify.sql (anonimato das
-- notas) nunca tiveram o resultado informado; vale rodar agora.
