-- F-sports · Fase 2 (Escalação): SQL de conferência da migration 20261211000000_escalacao.sql.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo .env.local):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Troque os marcadores TEAM_ID, OWNER_ID, MEMBER_ID, PLAYER_A e PLAYER_B (dentro das
--     aspas simples) pelos ids do bloco 0. PLAYER_A e PLAYER_B são jogadores do mesmo time.
--   * Todo bloco que escreve está entre begin; ... rollback; e não deixa nada gravado.
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.


-- 0. Achar ids · esperado: um time com o dono e pelo menos um membro
select t.id as team_id, t.name as time, m.user_id, m.role, m.slot, m.number, p.name
  from public.teams t
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.id = m.user_id
 order by t.created_at, m.role desc;


-- 1. Pré-voo (rode ANTES da migration) · esperado: linhas que serão zeradas / apagadas (normalmente 0)
-- 1a. Números repetidos no mesmo time (todos menos o mais antigo ficarão sem número):
select team_id, number, count(*)
  from public.team_members
 where number is not null
 group by 1, 2
having count(*) > 1;

-- 1b. Notas órfãs que serão apagadas (autor ou avaliado já não está no time):
select count(*) as notas_orfas
  from public.peer_ratings r
 where not exists (select 1 from public.team_members m where m.team_id = r.team_id and m.user_id = r.rated_id)
    or not exists (select 1 from public.team_members m where m.team_id = r.team_id and m.user_id = r.rater_id);


-- 2. Estrutura (rode DEPOIS da migration; um bloco por vez)
-- 2a. esperado: 3 linhas
select conname from pg_constraint
 where conname in ('team_members_team_number_key', 'peer_ratings_rated_member_fkey', 'peer_ratings_rater_member_fkey');

-- 2b. esperado: number, position, slot (e só elas)
select column_name from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'team_members'
   and grantee = 'authenticated' and privilege_type = 'UPDATE'
 order by 1;

-- 2c. esperado: "dono escala" com with check preenchido; "dono remove ou jogador sai" com role <> 'owner'
select polname, pg_get_expr(polqual, polrelid) as using_expr, pg_get_expr(polwithcheck, polrelid) as with_check_expr
  from pg_policy
 where polrelid = 'public.team_members'::regclass
 order by polname;

-- 2d. esperado: false (a função roda como quem chamou)
select prosecdef from pg_proc where oid = 'public.set_lineup_slot(uuid, uuid, int)'::regprocedure;

-- 2e. esperado: anon = false, authenticated = true
select has_function_privilege('anon', 'public.set_lineup_slot(uuid, uuid, int)', 'execute') as anon,
       has_function_privilege('authenticated', 'public.set_lineup_slot(uuid, uuid, int)', 'execute') as authenticated;


-- 3. Dono troca (personificado) · esperado: PLAYER_A no slot 1; quem estava no 1 foi para o lugar antigo
--    de PLAYER_A; posição vazia ganhou o papel do slot (1 GOL, 2 FIX, 3/4 ALA, 5 PIV)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_lineup_slot('TEAM_ID', 'PLAYER_A', 1);
select user_id, slot, position from public.team_members where team_id = 'TEAM_ID' order by slot nulls last;
rollback;


-- 4. Membro bloqueado
-- 4a. esperado: ERRO 42501 forbidden
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.set_lineup_slot('TEAM_ID', 'MEMBER_ID', 5);
rollback;

-- 4b. esperado: 0 linhas
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
update public.team_members set slot = 5 where team_id = 'TEAM_ID' returning user_id;
rollback;


-- 5. Dono não troca papel · esperado: ERRO 42501 permissão negada
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.team_members set role = 'owner' where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
rollback;


-- 6. Dono não sai · esperado: 0 linhas
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'OWNER_ID' returning user_id;
rollback;


-- 7. Número único · esperado: ERRO 23505 em team_members_team_number_key (na segunda atualização)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.team_members set number = 7 where team_id = 'TEAM_ID' and user_id = 'PLAYER_A';
update public.team_members set number = 7 where team_id = 'TEAM_ID' and user_id = 'PLAYER_B';
rollback;


-- 8. Membro sai · esperado: 1 linha (o rollback desfaz)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID' returning user_id;
rollback;
