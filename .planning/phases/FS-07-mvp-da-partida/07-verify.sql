-- F-sports · Fase 07 (MVP da partida): SQL de conferência da migration 20261223000000_mvp_da_partida.sql.
--
-- Você só precisa dos blocos 0 e 1. Os outros são conferência extra, uma regra por bloco.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo app):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Bloco 0 (ANTES de aplicar o arquivo): diz o que fazer agora. Só lê; não muda nada. A primeira linha do resultado
--     é a resposta. Rode de novo depois de colar o arquivo.
--   * Bloco 1 (DEPOIS do arquivo): tem de responder TUDO CERTO. Se vier uma lista, cada linha diz o que falta.
--     Também só lê. Ele serve de novo no futuro: toda tabela ou função nova tem de passar por ele.
--   * Bloco 2 (só leitura) acha os ids para trocar nos marcadores dos blocos 3 a 9:
--       TEAM_ID   = um time seu, de esporte com goleiro (futsal)
--       OWNER_ID  = o dono desse time
--       MEMBER_ID = outro jogador desse time, que NÃO seja admin
--       OTHER_ID  = mais um jogador desse time, que NÃO seja admin (diferente do MEMBER_ID e do OWNER_ID)
--       ADMIN_ID  = uma pessoa que seja admin (precisa de uma linha em public.admins)
--     Troque o texto entre aspas simples, nos blocos que for rodar.
--   * Todo bloco que escreve está entre begin; e rollback; e não deixa nada gravado.
--     Rode o bloco inteiro, com o rollback no fim. Os blocos criam o próprio jogo e a própria presença dentro da
--     transação; os outros jogos do time só mudam lá dentro (o rollback desfaz).
--   * Não rode os blocos 3 a 9 entre 23:50 e 00:10 (horário de Brasília): eles usam "um jogo que começou há um minuto".
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.
--   * Nenhum resultado mostra e-mail de ninguém.
--
-- Marcadores dos resultados: "esperado:" diz o que cada bloco tem de mostrar.


-- 0. Pré-voo, ANTES de aplicar o arquivo · só lê · esperado: a primeira linha diz "PODE APLICAR a 20261223000000_mvp_da_partida.sql"
--    (qualquer outra primeira linha diz o que fazer antes)
with estado as (
  select current_setting('server_version_num')::int >= 150000 as versao,
         to_regprocedure('public.roll_team_games(uuid)') is not null as semanal,
         to_regprocedure('public.team_player_ratings(uuid,uuid)') is not null as notas,
         to_regprocedure('public.draw_game_day(uuid)') is not null as sorteio,
         to_regclass('public.game_mvp_votes') is not null as mvp,
         exists (select 1 from public.admins) as tem_admin
)
select 1 as ordem, 'O que fazer agora' as item,
       case when mvp then 'JÁ APLICADA: rode o bloco 1'
            when not versao then 'PARE. Mande este resultado antes de aplicar o arquivo.'
            when not semanal then 'Aplique primeiro 20261220000000_jogo_semanal.sql (e depois 20261221000000_notas_gestores.sql e 20261222000000_sorteio_do_jogo.sql) e rode este bloco de novo.'
            when not notas then 'Aplique primeiro 20261221000000_notas_gestores.sql (e depois 20261222000000_sorteio_do_jogo.sql) e rode este bloco de novo.'
            when not sorteio then 'Aplique primeiro 20261222000000_sorteio_do_jogo.sql e rode este bloco de novo.'
            else 'PODE APLICAR a 20261223000000_mvp_da_partida.sql' end as resultado
  from estado
union all select 2, '20261220000000_jogo_semanal.sql', case when semanal then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 3, '20261221000000_notas_gestores.sql', case when notas then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 4, '20261222000000_sorteio_do_jogo.sql', case when sorteio then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 5, '20261223000000_mvp_da_partida.sql', case when mvp then 'aplicada' else 'ainda não aplicada' end from estado
union all select 6, 'Versão do Postgres (15 ou mais)', case when versao then 'ok' else 'PARE' end from estado
union all select 7, 'Existe pelo menos um admin', case when tem_admin then 'ok' else 'NÃO: ninguém vai abrir o painel' end from estado
order by ordem;


-- 1. Conferência, DEPOIS do arquivo (e da 20261224000000_mvp_congelado.sql) · só lê · esperado: uma linha só, "TUDO CERTO"
--    (toda outra linha é um problema: tabela sem a regra "conta bloqueada", função que não confere bloqueio,
--    função aberta a quem não entrou na conta, função que mostra e-mail ou autor de nota, função repetida,
--    time sem dono único, coluna de perfil aberta demais, regra que mostra notas de outra pessoa;
--    e do MVP: regra que mostra o voto de outra pessoa ou a contagem, tabela gravável direto, função interna aberta,
--    função que falta)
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
   where c.table_schema = 'public' and c.table_name = 'profiles' and c.column_name not in ('name', 'avatar_url')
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
)
select ordem, problema as resultado from problemas
union all
select 0, 'TUDO CERTO' where not exists (select 1 from problemas)
order by ordem;


-- ───────── Daqui para baixo: conferência extra, DEPOIS do arquivo ─────────

-- 2a. Achar os ids dos times · só lê · esperado: um time de futsal com o dono (role owner) e pelo menos dois members com admin false
select t.id as team_id, t.name as time, t.sport as esporte, s.has_goalkeeper as tem_goleiro,
       m.user_id, m.role, p.name as jogador,
       exists (select 1 from public.admins a where a.user_id = m.user_id) as admin
  from public.teams t
  join public.sports s on s.key = t.sport
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.id = m.user_id
 order by t.created_at, t.id, m.role desc, p.name;

-- 2b. Achar o ADMIN_ID · só lê · esperado: pelo menos uma linha (se não vier nenhuma, ninguém vai abrir o painel)
select a.user_id as admin_id, p.name as nome
  from public.admins a
  join public.profiles p on p.id = a.user_id
 order by p.name;


-- ───────── Votar (D-01, D-05) ─────────

-- 3. Um jogador vota em outro durante a votação · esperado: open | 2 | 1 | true (fase aberta, 2 com vaga, 1 votou, o voto é em OTHER_ID)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', now() - interval '1 minute', 'Prova', 4, 'closed') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.vote_mvp(current_setting('fs.jogo')::uuid, 'OTHER_ID');
select m.phase, m.eligible, m.voters, m.my_vote = 'OTHER_ID' as meu_voto_e_o_outro from public.team_mvp('TEAM_ID') m;
rollback;

-- 4. Votar em si mesmo · esperado: ERRO 22023 (invalid_vote)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', now() - interval '1 minute', 'Prova', 4, 'closed') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.vote_mvp(current_setting('fs.jogo')::uuid, 'MEMBER_ID');
rollback;

-- 5. Voto secreto: o dono do time não vê o voto de outra pessoa · esperado: 0 | 0 (votos de MEMBER_ID que o dono enxerga | linhas da contagem)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', now() - interval '1 minute', 'Prova', 4, 'closed') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OWNER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.vote_mvp(current_setting('fs.jogo')::uuid, 'OTHER_ID');
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.game_mvp_votes where voter_id = 'MEMBER_ID') as votos_de_outra_pessoa,
       (select count(*) from public.game_mvp_tally) as linhas_da_contagem;
rollback;

-- 6. Votar num jogo de ontem · esperado: ERRO PT410 (vote_closed)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '20:00') at time zone 'America/Sao_Paulo',
          'Prova', 4, 'closed') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.vote_mvp(current_setting('fs.jogo')::uuid, 'OTHER_ID');
rollback;


-- ───────── Apurar e revelar (D-05, D-07) ─────────

-- 7. Jogo de ontem com votos, apurado por um jogador comum · esperado: 1 | closed | true | 3 | 2 | 1 | true
--    (jogos apurados agora | fase | apurado | com vaga | votantes | MVPs | o MVP é OTHER_ID)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '20:00') at time zone 'America/Sao_Paulo',
          'Prova', 4, 'closed') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OWNER_ID', 'line');
insert into public.game_mvp_votes (game_id, team_id, voter_id, voted_id)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'OTHER_ID'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OWNER_ID', 'OTHER_ID');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.apuradas', public.settle_team_mvps('TEAM_ID')::text, true);
select current_setting('fs.apuradas') as jogos_apurados,
       m.phase, m.settled, m.eligible, m.voters, jsonb_array_length(m.mvps) as mvps,
       m.mvps -> 0 ->> 'user_id' = 'OTHER_ID' as o_mvp_e_o_outro
  from public.team_mvp('TEAM_ID') m;
rollback;

-- 8. Cancelar um jogo com votos apaga os votos · esperado: 1 | 0 (votos antes | votos depois)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', now() - interval '1 minute', 'Prova', 4, 'open') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.vote_mvp(current_setting('fs.jogo')::uuid, 'OTHER_ID');
reset role;
select set_config('fs.antes', (select count(*) from public.game_mvp_votes where game_id = current_setting('fs.jogo')::uuid)::text, true);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.cancel_team_game(current_setting('fs.jogo')::uuid);
reset role;
select current_setting('fs.antes') as votos_antes,
       (select count(*) from public.game_mvp_votes where game_id = current_setting('fs.jogo')::uuid) as votos_depois;
rollback;


-- ───────── Admin (D-09, D-19) ─────────

-- 9. Quem votou em quem: só o admin · esperado: 0 | 1 (linhas para o jogador comum | linhas para o admin)
begin;
update public.team_games set status = 'cancelled' where team_id = 'TEAM_ID';
with j as (
  insert into public.team_games (team_id, starts_at, place, reserves, status)
  values ('TEAM_ID', now() - interval '1 minute', 'Prova', 4, 'closed') returning id)
select set_config('fs.jogo', (select id from j)::text, true);
insert into public.team_game_players (game_id, team_id, user_id, answer)
values (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'MEMBER_ID', 'line'),
       (current_setting('fs.jogo')::uuid, 'TEAM_ID', 'OTHER_ID', 'line');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.vote_mvp(current_setting('fs.jogo')::uuid, 'OTHER_ID');
select set_config('fs.comum', (select count(*) from public.admin_team_mvp_votes('TEAM_ID'))::text, true);
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select current_setting('fs.comum') as linhas_para_o_jogador, count(*) as linhas_para_o_admin
  from public.admin_team_mvp_votes('TEAM_ID');
rollback;
