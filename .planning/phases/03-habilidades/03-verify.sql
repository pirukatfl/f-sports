-- F-sports · Fase 3 (Habilidades): SQL de conferência da migration 20261212000000_habilidades.sql.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo .env.local):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Troque os marcadores TEAM_ID, OWNER_ID, MEMBER_ID e OUTSIDER_ID (dentro das aspas simples)
--     pelos ids dos blocos 0a e 0b. MEMBER_ID é um membro de TEAM_ID que não é o dono.
--     OUTSIDER_ID é alguém fora de TEAM_ID; se não houver, use 00000000-0000-0000-0000-000000000000
--     (a RLS barra antes de qualquer chave estrangeira).
--   * Todo bloco que escreve está entre begin; ... rollback; e não deixa nada gravado.
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.


-- 0a. Achar ids · esperado: um time com o dono e pelo menos um membro
select t.id as team_id, t.name as time, m.user_id, m.role, p.name
  from public.teams t
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.id = m.user_id
 order by t.created_at, m.role desc;

-- 0b. Candidatos a OUTSIDER_ID · esperado: perfis que não estão em TEAM_ID (pode vir vazio)
select p.id as outsider_id, p.name
  from public.profiles p
 where not exists (select 1 from public.team_members m where m.team_id = 'TEAM_ID' and m.user_id = p.id);


-- 1. Pré-voo (rode ANTES da migration)
-- 1a. esperado: self_ratings_score_check, peer_ratings_score_check (1 a 10) e peer_ratings_check
select conrelid::regclass as tabela, conname, pg_get_constraintdef(oid) as definicao
  from pg_constraint
 where conrelid in ('public.self_ratings'::regclass, 'public.peer_ratings'::regclass) and contype = 'c'
 order by 1, 2;

-- 1b. esperado: notas que serão convertidas para 40-99 (normalmente nenhuma linha)
select 'self' as tabela, score, count(*) from public.self_ratings group by score
union all
select 'peer', score, count(*) from public.peer_ratings group by score
order by 1, 2;


-- 2. Estrutura (rode DEPOIS da migration; um bloco por vez)
-- 2a. esperado: as duas notas com (score >= 40) AND (score <= 99); peer_ratings_check (rater_id <> rated_id) continua
select conrelid::regclass as tabela, conname, pg_get_constraintdef(oid) as definicao
  from pg_constraint
 where conrelid in ('public.self_ratings'::regclass, 'public.peer_ratings'::regclass) and contype = 'c'
 order by 1, 2;

-- 2b. esperado: {security_invoker=true}
select reloptions from pg_class where oid = 'public.team_skill_averages'::regclass;

-- 2c. esperado: true e {search_path=""}
select prosecdef, proconfig from pg_proc where oid = 'public.team_skill_stats()'::regprocedure;

-- 2d. esperado: false, true, false, true, true
select has_function_privilege('anon', 'public.team_skill_stats()', 'execute') as anon_funcao,
       has_function_privilege('authenticated', 'public.team_skill_stats()', 'execute') as auth_funcao,
       has_table_privilege('anon', 'public.team_skill_averages', 'select') as anon_view,
       has_table_privilege('authenticated', 'public.team_skill_averages', 'select') as auth_view,
       has_table_privilege('authenticated', 'public.sports', 'select') as auth_esportes;

-- 2e. esperado: "apaga a própria nota", "avalia colega do time", "edita a própria nota" (com with check
--     preenchido) e "vejo as notas que dei"; nenhuma política de leitura para o time todo
select polname, polcmd, pg_get_expr(polqual, polrelid) as using_expr, pg_get_expr(polwithcheck, polrelid) as with_check_expr
  from pg_policy
 where polrelid = 'public.peer_ratings'::regclass
 order by polname;

-- 2f. esperado: futsal | Futsal | 7 | CHU,PAS,DRI,MAR,VEL,FIS,GOL
select s.key, s.label, count(k.key) as habilidades, string_agg(k.short, ',' order by k.sort) as codigos
  from public.sports s
  left join public.skills k on k.sport = s.key
 group by s.key, s.label, s.sort
 order by s.sort;

-- 2g. esperado: só futsal
select sport, count(*) from public.teams group by 1;

-- 2h. esperado: só name
select column_name from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'teams'
   and grantee = 'authenticated' and privilege_type = 'UPDATE'
 order by 1;


-- 3. Anonimato
-- 3a. Membro não vê notas de outros, mas vê a média · esperado: notas_de_outros = 0 e medias >= 1
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'OWNER_ID', 'MEMBER_ID', 'passe', 80)
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.peer_ratings where rater_id <> 'MEMBER_ID') as notas_de_outros,
       (select count(*) from public.team_skill_averages where team_id = 'TEAM_ID') as medias;
rollback;

-- 3b. Quem é de fora não vê médias do time · esperado: 0 e 0
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'OWNER_ID', 'MEMBER_ID', 'passe', 80)
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score;
select set_config('request.jwt.claims', json_build_object('sub', 'OUTSIDER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.team_skill_averages where team_id = 'TEAM_ID') as view_medias,
       (select count(*) from public.team_skill_stats() where team_id = 'TEAM_ID') as funcao_medias;
rollback;

-- 3c. Sem login · esperado: ERRO 42501 (permissão negada)
begin;
set local role anon;
select count(*) from public.team_skill_averages;
rollback;


-- 4. Regras (personificando MEMBER_ID, salvo indicação)
-- 4a. Avaliar a si mesmo · esperado: ERRO 23514 (peer_ratings_check)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'MEMBER_ID', 'passe', 80);
rollback;

-- 4b. Nota 39 · esperado: ERRO 23514 (peer_ratings_score_check)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'passe', 39);
rollback;

-- 4c. Nota 100 · esperado: ERRO 23514 (peer_ratings_score_check)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'passe', 100);
rollback;

-- 4d. Avaliar quem não é do time · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OUTSIDER_ID', 'passe', 80);
rollback;

-- 4e. Gravar nota em nome de outro (rater_id do dono) · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'OWNER_ID', 'MEMBER_ID', 'passe', 80);
rollback;

-- 4f. Habilidade de outro esporte (vôlei criado como postgres e desfeito no rollback) · esperado: ERRO 42501
begin;
insert into public.sports (key, label, sort) values ('volei', 'Vôlei', 2);
insert into public.skills (key, label, sort, sport) values ('saque', 'Saque', 1, 'volei');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'saque', 80);
rollback;

-- 4g. Passar a própria nota para outro autor · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'passe', 80)
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score;
update public.peer_ratings set rater_id = 'OWNER_ID' where team_id = 'TEAM_ID' and rater_id = 'MEMBER_ID';
rollback;

-- 4h. Alterar a nota depois (upsert duas vezes) · esperado: 85
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'passe', 80)
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score, updated_at = now();
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
values ('TEAM_ID', 'MEMBER_ID', 'OWNER_ID', 'passe', 85)
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score, updated_at = now();
select score from public.peer_ratings
 where team_id = 'TEAM_ID' and rater_id = 'MEMBER_ID' and rated_id = 'OWNER_ID' and skill = 'passe';
rollback;

-- 4i. Dono troca o esporte do time · esperado: ERRO 42501 (permissão negada)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.teams set sport = 'futsal' where id = 'TEAM_ID';
rollback;

-- 4j. Dono renomeia o time · esperado: 1 linha
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.teams set name = name where id = 'TEAM_ID' returning id;
rollback;

-- 4k. Membro cria esporte · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.sports (key, label, sort) values ('volei', 'Vôlei', 2);
rollback;

-- 4l. Autoavaliação 100 · esperado: ERRO 23514 (self_ratings_score_check)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.self_ratings (user_id, skill, score) values ('MEMBER_ID', 'passe', 100);
rollback;

-- 4m. Autoavaliação 75 (upsert) · esperado: 75
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
insert into public.self_ratings (user_id, skill, score) values ('MEMBER_ID', 'passe', 75)
on conflict (user_id, skill) do update set score = excluded.score
returning score;
rollback;
