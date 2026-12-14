-- F-sports · Fase 04.1 (Campinho interativo e sorteio): SQL de conferência da migration
-- 20261214000000_campinho.sql.
--
-- ATENÇÃO: os blocos 2b, 3e, 4a, 4b, 4c e 6b só valem ANTES de 20261215000000_jogo.sql (fase 04.2), que tira o
-- limite do time e muda a assinatura de save_team_draw. Depois dela, use 04.2-verify.sql.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo app):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Essencial: blocos 0 e 1 antes da migration, 2a e 2b depois. Os outros são conferência extra.
--   * Troque os marcadores TEAM_ID, OWNER_ID e MEMBER_ID (dentro das aspas simples) pelos ids do
--     bloco 0. TEAM_ID é um time de esporte com goleiro e pelo menos 5 titulares (futsal) cujo dono é
--     você; OWNER_ID é você; MEMBER_ID é outro jogador desse time, que NÃO seja admin.
--   * Todo bloco que escreve está entre begin; e rollback; e não deixa nada gravado.
--     Rode o bloco inteiro, com o rollback no fim.
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.


-- 0. Achar ids · esperado: um time com tem_goleiro true, você como owner e pelo menos um member com admin false
select t.id as team_id, t.name as time, s.formation as formacao_do_esporte, s.has_goalkeeper as tem_goleiro,
       m.user_id, m.role, p.name as jogador,
       exists (select 1 from public.admins a where a.user_id = m.user_id) as admin
  from public.teams t
  join public.sports s on s.key = t.sport
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.id = m.user_id
 order by t.created_at, t.id, m.role desc, p.name;


-- 1. Pré-voo, ANTES da migration · esperado: true | true | 0 | false (se vier diferente, PARE e não aplique)
select current_setting('server_version_num')::int >= 150000 as pg15_ou_mais,
       exists (select 1 from pg_constraint
                where conrelid = 'public.team_members'::regclass
                  and conname = 'team_members_slot_fkey') as fk_antiga_existe,
       (select count(*) from public.team_members m
         where m.slot is not null
           and not exists (select 1 from public.sport_slots ss
                            where ss.sport = m.sport and ss.slot = m.slot)) as jogadores_sem_vaga,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'teams'
                  and column_name = 'formation') as ja_aplicada;


-- ───────── Daqui para baixo: DEPOIS da migration ─────────

-- 2a. Vagas e chaves · esperado: 0 | 0 | FOREIGN KEY (team_id, slot) … ON DELETE SET NULL (slot) | false | 3
select (select count(*) from public.teams t
         where (select count(*) from public.team_slots v where v.team_id = t.id)
               is distinct from public.team_starters(t.id)) as times_com_vagas_erradas,
       (select count(*) from public.team_members m
         where m.slot is not null
           and not exists (select 1 from public.team_slots v
                            where v.team_id = m.team_id and v.slot = m.slot)) as jogadores_sem_vaga,
       (select pg_get_constraintdef(oid) from pg_constraint
         where conrelid = 'public.team_members'::regclass
           and conname = 'team_members_team_slot_fkey') as fk_nova,
       exists (select 1 from pg_constraint
                where conrelid = 'public.team_members'::regclass
                  and conname = 'team_members_slot_fkey') as fk_antiga_existe,
       (select count(*) from pg_class
         where oid in ('public.team_slots'::regclass, 'public.team_draws'::regclass,
                       'public.team_draw_players'::regclass)
           and relrowsecurity) as tabelas_com_rls;

-- 2b. Privilégios · esperado: false | false | false | false | false | true | true | false | false | false
select has_table_privilege('authenticated', 'public.team_slots', 'insert') as grava_vaga,
       has_table_privilege('authenticated', 'public.team_draws', 'insert') as grava_sorteio,
       has_table_privilege('authenticated', 'public.team_draw_players', 'delete') as apaga_sorteado,
       has_column_privilege('authenticated', 'public.teams', 'formation', 'update') as edita_formacao,
       has_function_privilege('authenticated', 'public.team_starters(uuid)', 'execute') as usa_interna,
       has_column_privilege('authenticated', 'public.teams', 'name', 'update') as edita_nome,
       has_function_privilege('authenticated', 'public.set_team_formation(uuid, text)', 'execute') as usa_formacao,
       has_function_privilege('anon', 'public.set_team_formation(uuid, text)', 'execute') as anon_formacao,
       has_function_privilege('anon', 'public.save_team_draw(uuid, text, jsonb)', 'execute') as anon_sorteio,
       has_function_privilege('anon', 'public.teams_by_sport()', 'execute') as anon_times;

-- 2c. Policies · esperado: 4 linhas, todas SELECT (team_draw_players, team_draws, team_members, team_slots), nenhuma em teams
select tablename, policyname, cmd
  from pg_policies
 where schemaname = 'public'
   and (tablename in ('team_slots', 'team_draws', 'team_draw_players')
        or (tablename = 'team_members' and policyname = 'admin vê elenco')
        or (tablename = 'teams' and concat(qual, ' ', with_check) like '%is_admin%'))
 order by 1, 2;


-- 3. Formação e tamanho (cada bloco desfeito no rollback)
-- 3a. Dono diminui para 1-1 (+ goleiro = 3) com MEMBER_ID na vaga 5 · esperado: 3 | 1-1 | null
begin;
update public.team_members set slot = null where team_id = 'TEAM_ID';
update public.team_members set slot = 5 where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_formation('TEAM_ID', '1-1');
select (select count(*) from public.team_slots where team_id = 'TEAM_ID') as vagas,
       (select formation from public.teams where id = 'TEAM_ID') as formacao,
       (select slot from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID') as vaga_do_jogador;
rollback;

-- 3b. Formação igual à do esporte volta a seguir o esporte · esperado: null
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_formation('TEAM_ID', '1-1');
select public.set_team_formation('TEAM_ID',
         (select s.formation from public.sports s join public.teams t on t.sport = s.key where t.id = 'TEAM_ID'));
select formation from public.teams where id = 'TEAM_ID';
rollback;

-- 3c. 5-5-5 + goleiro = 16 titulares · esperado: ERRO 23514
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_formation('TEAM_ID', '5-5-5');
rollback;

-- 3d. Membro comum tenta trocar a formação · esperado: ERRO 42501
--     (só vale se MEMBER_ID não for admin; admin pode trocar)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.set_team_formation('TEAM_ID', '2-2');
rollback;

-- 3e. Dono grava reservas direto na tabela, sem a função · esperado: ERRO 42501
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
update public.teams set max_reserves = 5 where id = 'TEAM_ID';
rollback;


-- 4. Convite com o time cheio (cada bloco desfeito no rollback)
--    ATENÇÃO: a preparação destes 3 blocos desliga o goleiro do ESPORTE INTEIRO, deixa o time com limite
--    de 1 jogador e tira MEMBER_ID do time. Quem desfaz é o rollback: rode o bloco inteiro, com ele.
-- 4a. Quem está fora vê o time cheio · esperado: nome do time | 1 | true
begin;
update public.sports set has_goalkeeper = false
 where key = (select sport from public.teams where id = 'TEAM_ID');
update public.teams set formation = '1', max_reserves = 0 where id = 'TEAM_ID';
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
insert into public.team_invites (token, team_id, created_by)
values ('00000000-0000-4000-8000-000000000041', 'TEAM_ID', 'OWNER_ID');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select * from public.invite_team_status('00000000-0000-4000-8000-000000000041');
rollback;

-- 4b. Quem está fora tenta entrar · esperado: ERRO PT409 (team_full)
begin;
update public.sports set has_goalkeeper = false
 where key = (select sport from public.teams where id = 'TEAM_ID');
update public.teams set formation = '1', max_reserves = 0 where id = 'TEAM_ID';
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
insert into public.team_invites (token, team_id, created_by)
values ('00000000-0000-4000-8000-000000000041', 'TEAM_ID', 'OWNER_ID');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.accept_invite('00000000-0000-4000-8000-000000000041');
rollback;

-- 4c. Quem já é do time passa, mesmo cheio · esperado: TEAM_ID | false
begin;
update public.sports set has_goalkeeper = false
 where key = (select sport from public.teams where id = 'TEAM_ID');
update public.teams set formation = '1', max_reserves = 0 where id = 'TEAM_ID';
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
insert into public.team_invites (token, team_id, created_by)
values ('00000000-0000-4000-8000-000000000041', 'TEAM_ID', 'OWNER_ID');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.accept_invite('00000000-0000-4000-8000-000000000041') as time,
       (select st."full" from public.invite_team_status('00000000-0000-4000-8000-000000000041') st) as cheio;
rollback;


-- 5. Sorteio (cada bloco desfeito no rollback)
-- 5a. Dono salva e o membro lê · esperado: equilibrado | formação do time | 2
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.save_team_draw('TEAM_ID', 'equilibrado', jsonb_build_array(
         jsonb_build_object('user_id', 'OWNER_ID', 'side', 1, 'slot', 1),
         jsonb_build_object('user_id', 'MEMBER_ID', 'side', 2, 'slot', 1)));
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select d.mode, d.formation,
       (select count(*) from public.team_draw_players x where x.team_id = d.team_id) as jogadores
  from public.team_draws d
 where d.team_id = 'TEAM_ID';
rollback;

-- 5b. Quem saiu do time não lê mais o sorteio · esperado: 0 | 0
--     (só vale se MEMBER_ID não for admin; admin lê qualquer sorteio)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.save_team_draw('TEAM_ID', 'equilibrado', jsonb_build_array(
         jsonb_build_object('user_id', 'OWNER_ID', 'side', 1, 'slot', 1),
         jsonb_build_object('user_id', 'MEMBER_ID', 'side', 2, 'slot', 1)));
reset role;
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.team_draws where team_id = 'TEAM_ID') as sorteios,
       (select count(*) from public.team_draw_players where team_id = 'TEAM_ID') as jogadores;
rollback;

-- 5c. Membro comum tenta salvar sorteio · esperado: ERRO 42501
--     (só vale se MEMBER_ID não for admin; admin pode salvar)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.save_team_draw('TEAM_ID', 'aleatorio', jsonb_build_array(
         jsonb_build_object('user_id', 'MEMBER_ID', 'side', 1, 'slot', 1)));
rollback;


-- 6. Admin (cada bloco desfeito no rollback; MEMBER_ID vira admin só dentro do bloco)
-- 6a. Admin fora do time vê e ajusta, mas o time não entra em "Seus times" · esperado: 1 | 5 | 1 ou mais | 0
begin;
insert into public.admins (user_id) values ('MEMBER_ID') on conflict do nothing;
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.admin_team('TEAM_ID')) as time_no_painel,
       public.set_team_formation('TEAM_ID', '2-2') as titulares,
       (select count(*) from public.team_members where team_id = 'TEAM_ID') as elenco,
       (select count(*) from public.teams where id = 'TEAM_ID') as em_seus_times;
rollback;

-- 6b. Admin salva sorteio, define 3 reservas e apaga o sorteio · esperado: null | 5 | 8 | 0
--     (formação null vale para time que segue o esporte, como todos logo depois da migration)
begin;
insert into public.admins (user_id) values ('MEMBER_ID') on conflict do nothing;
delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'MEMBER_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.save_team_draw('TEAM_ID', 'melhores', jsonb_build_array(
         jsonb_build_object('user_id', 'OWNER_ID', 'side', 1, 'slot', 1)));
select public.set_team_reserves('TEAM_ID', 3);
select public.clear_team_draw('TEAM_ID');
select b.formation, b.starters, b.max_players,
       (select count(*) from public.team_draws where team_id = 'TEAM_ID') as sorteios
  from public.teams_by_sport() b
 where b.team_id = 'TEAM_ID';
rollback;

-- 6c. Quem não é admin não lê nada do painel · esperado: 0 | 0
--     (só vale se MEMBER_ID não for admin)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.admin_team('TEAM_ID')) as time_no_painel,
       (select count(*) from public.teams_by_sport()) as times_no_painel;
rollback;
