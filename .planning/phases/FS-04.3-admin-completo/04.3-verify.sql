-- F-sports · Fase 04.3 (Admin completo): SQL de conferência das migrations
-- 20261217100000_admin.sql, 20261218000000_modo_dois_times.sql e 20261219000000_ajustes_admin.sql (blocos 12a e 12b, no fim).
--
-- Você só precisa dos blocos 0 e 1 e, para a 20261219000000, dos 12a e 12b. Os outros são conferência extra.
--
-- Como usar (SQL Editor do Supabase, projeto usado pelo app):
--   * O editor mostra só o resultado da ÚLTIMA consulta: rode UM bloco por vez.
--   * Bloco 0 (ANTES de aplicar qualquer arquivo): diz o que fazer agora. Rode de novo depois de cada arquivo.
--     Ele só lê; não muda nada. A primeira linha do resultado é a resposta.
--   * Bloco 1 (DEPOIS dos dois arquivos): tem de responder TUDO CERTO. Se vier uma lista, cada linha diz o que falta.
--     Também só lê. Ele serve de novo no futuro: toda tabela ou função nova tem de passar por ele.
--   * Bloco 2 (só leitura) acha os ids para trocar nos marcadores dos blocos 3 a 11:
--       TEAM_ID   = um time de esporte com goleiro (futsal)
--       OWNER_ID  = o dono desse time
--       MEMBER_ID = outro jogador desse time, que NÃO seja admin
--       ADMIN_ID  = uma pessoa que seja admin (precisa de uma linha em public.admins)
--     Troque o texto entre aspas simples, nos blocos que for rodar. OWNER_ID e MEMBER_ID têm de ser pessoas diferentes.
--   * Todo bloco que escreve está entre begin; e rollback; e não deixa nada gravado.
--     Rode o bloco inteiro, com o rollback no fim.
--   * Se a personificação via set_config não surtir efeito (o auth.uid() continuar nulo),
--     use o seletor de papel/usuário do próprio editor para personificar o usuário.
--   * Blocos que esperam ERRO: o erro aborta a transação; rode "rollback;" sozinho em seguida
--     se o editor mantiver a sessão aberta.
--   * Nenhum resultado mostra e-mail de ninguém.
--
-- Marcadores dos resultados: "esperado:" diz o que cada bloco tem de mostrar.


-- 0. Pré-voo, ANTES de aplicar os arquivos · só lê · esperado: a primeira linha diz "PODE APLICAR a 20261217100000_admin.sql. Depois, a 20261218000000_modo_dois_times.sql."
--    (qualquer outra primeira linha diz o que fazer antes; "PARE" = mande o resultado antes de aplicar qualquer arquivo)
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


-- 1. Conferência, DEPOIS dos dois arquivos · só lê · esperado: uma linha só, "TUDO CERTO"
--    (toda outra linha é um problema: tabela sem a regra "conta bloqueada", função que não confere bloqueio,
--    função aberta a quem não entrou na conta, função que mostra e-mail ou autor de nota, função repetida,
--    time sem dono único, coluna de perfil aberta demais, regra que mostra notas de outra pessoa)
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


-- ───────── Daqui para baixo: conferência extra, DEPOIS das duas migrations ─────────

-- 2a. Achar os ids dos times · só lê · esperado: um time de futsal com você (ou quem for o dono) como owner e pelo menos um member com admin false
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


-- ───────── Conta bloqueada (D-02) ─────────

-- 3a. O admin bloqueia o membro e o membro lê tudo · esperado: 0 | 0 | 0 | 0 | true
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select public.set_user_blocked('MEMBER_ID', true);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select (select count(*) from public.profiles) as perfis, (select count(*) from public.teams) as times,
       (select count(*) from public.team_members) as elenco, (select count(*) from public.sports) as esportes,
       public.is_blocked() as bloqueado;
rollback;

-- 3b. Bloqueia, desbloqueia e confere se tudo voltou · esperado: iguais true (antes e depois com os mesmos números)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.antes', (select count(*) from public.profiles) || ',' || (select count(*) from public.teams) || ','
                              || (select count(*) from public.team_members) || ',' || (select count(*) from public.sports), true);
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select public.set_user_blocked('MEMBER_ID', true);
select public.set_user_blocked('MEMBER_ID', false);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select current_setting('fs.antes') as antes,
       (select count(*) from public.profiles) || ',' || (select count(*) from public.teams) || ','
         || (select count(*) from public.team_members) || ',' || (select count(*) from public.sports) as depois,
       current_setting('fs.antes') = (select count(*) from public.profiles) || ',' || (select count(*) from public.teams) || ','
         || (select count(*) from public.team_members) || ',' || (select count(*) from public.sports) as iguais;
rollback;


-- ───────── Usuários (D-03) ─────────

-- 4. Só o admin lê a lista de usuários (só a contagem; nenhum e-mail aparece) · esperado: 0 | true
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.comum', (select count(*) from public.admin_users())::text, true);
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select current_setting('fs.comum') as linhas_para_o_membro, (select count(*) from public.admin_users()) > 0 as admin_ve_usuarios;
rollback;


-- ───────── Dono do time (D-05) ─────────

-- 5. O admin passa o time para o membro · esperado: 1 | true | true (um dono só, igual a teams.owner_id, e é o membro)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select public.admin_set_team_owner('TEAM_ID', 'MEMBER_ID');
reset role;
select (select count(*) from public.team_members where team_id = 'TEAM_ID' and role = 'owner') as donos,
       (select owner_id from public.teams where id = 'TEAM_ID')
         = (select user_id from public.team_members where team_id = 'TEAM_ID' and role = 'owner') as papel_acompanha,
       (select owner_id from public.teams where id = 'TEAM_ID') = 'MEMBER_ID' as dono_e_o_membro;
rollback;


-- ───────── Notas com autor (D-07) ─────────

-- 6. Só o admin vê quem deu a nota · esperado: 0 | 1 ou mais (o membro comum não vê nenhuma linha; o admin vê pelo menos o autor que o bloco criou)
begin;
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
select 'TEAM_ID', 'MEMBER_ID', 'OWNER_ID', k.key, 70
  from public.skills k where k.sport = (select sport from public.teams where id = 'TEAM_ID') limit 1
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.comum', (select count(*) from public.admin_player_ratings('TEAM_ID', 'OWNER_ID'))::text, true);
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select current_setting('fs.comum') as linhas_para_o_membro, count(*) as autores_para_o_admin
  from public.admin_player_ratings('TEAM_ID', 'OWNER_ID');
rollback;


-- ───────── Links de convite (D-08) ─────────

-- 7. Revogar um link devolve 1; revogar de novo devolve 0 · esperado: 1 | 0
begin;
insert into public.team_invites (token, team_id, created_by, expires_at)
values ('00000000-0000-4000-8000-0000000000a1', 'TEAM_ID', 'OWNER_ID', now() + interval '1 day');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ADMIN_ID', 'role', 'authenticated')::text, true);
select set_config('fs.primeira', public.admin_revoke_invites('TEAM_ID', '0000000000a1')::text, true);
select set_config('fs.segunda', public.admin_revoke_invites('TEAM_ID', '0000000000a1')::text, true);
select current_setting('fs.primeira') as primeira_vez, current_setting('fs.segunda') as segunda_vez;
rollback;


-- ───────── Sorteio com a lista de presença (PT412) ─────────

-- 8. Sorteio salvo com a lista de presença errada · esperado: ERRO PT412 (stale_presence)
begin;
delete from public.team_games where team_id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.jogo', public.open_team_game('TEAM_ID',
         (now() at time zone 'America/Sao_Paulo') + interval '3 days', 'Quadra', 4)::text, true);
select public.save_team_draw(
  p_team => 'TEAM_ID', p_mode => 'aleatorio',
  p_picks => '[{"user_id": "OWNER_ID", "side": 1, "slot": 1}]'::jsonb,
  p_formation => (select coalesce(t.formation, s.formation) from public.teams t join public.sports s on s.key = t.sport where t.id = 'TEAM_ID'),
  p_goalkeeper => (select s.has_goalkeeper from public.teams t join public.sports s on s.key = t.sport where t.id = 'TEAM_ID'),
  p_game => current_setting('fs.jogo')::uuid, p_presence => 'lista-que-nao-e-a-de-agora');
rollback;


-- ───────── Administrador do time (D-14) ─────────

-- 9a. O dono marca o membro como administrador do time · esperado: ok | 0 (muda a formação; não apaga a linha do dono)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_manager('TEAM_ID', 'MEMBER_ID', true);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.formacao', case when public.set_team_formation('TEAM_ID', null) >= 0 then 'ok' else 'erro' end, true);
with apagadas as (delete from public.team_members where team_id = 'TEAM_ID' and user_id = 'OWNER_ID' returning 1)
select current_setting('fs.formacao') as formacao_pelo_administrador, (select count(*) from apagadas) as linhas_do_dono_apagadas;
rollback;

-- 9b. O dono tira o papel e o membro tenta mudar a formação · esperado: ERRO 42501 (forbidden)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_manager('TEAM_ID', 'MEMBER_ID', true);
select public.set_team_manager('TEAM_ID', 'MEMBER_ID', false);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.set_team_formation('TEAM_ID', null);
rollback;


-- ───────── Notas abertas no time (D-15) ─────────

-- 10a. Chave desligada e depois ligada pelo dono · esperado: 0 | 1 ou mais | 0 | 0
--      (desligada: 0 linhas; ligada: só as notas que o membro RECEBEU, pelo menos a que o bloco criou; nenhuma linha em que o autor é o próprio membro;
--      nenhuma nota de outra pessoa na tabela para o membro)
begin;
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
select 'TEAM_ID', 'OWNER_ID', 'MEMBER_ID', k.key, 80
  from public.skills k where k.sport = (select sport from public.teams where id = 'TEAM_ID') limit 1
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score;
insert into public.peer_ratings (team_id, rater_id, rated_id, skill, score)
select 'TEAM_ID', 'MEMBER_ID', 'OWNER_ID', k.key, 60
  from public.skills k where k.sport = (select sport from public.teams where id = 'TEAM_ID') limit 1
on conflict (team_id, rater_id, rated_id, skill) do update set score = excluded.score;
update public.teams set ratings_visible = false where id = 'TEAM_ID';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select set_config('fs.desligada', (select count(*) from public.my_team_ratings('TEAM_ID'))::text, true);
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_ratings_visible('TEAM_ID', true);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select current_setting('fs.desligada') as linhas_com_a_chave_desligada,
       (select count(*) from public.my_team_ratings('TEAM_ID')) as linhas_com_a_chave_ligada,
       (select count(*) from public.my_team_ratings('TEAM_ID') where rater_id = 'MEMBER_ID') as linhas_em_que_o_autor_sou_eu,
       (select count(*) from public.peer_ratings where rater_id <> 'MEMBER_ID') as notas_de_outros_na_tabela;
rollback;

-- 10b. Com a chave ligada, o membro tenta desligar · esperado: ERRO 42501 (forbidden)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_ratings_visible('TEAM_ID', true);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.set_team_ratings_visible('TEAM_ID', false);
rollback;


-- ───────── Modo 1 time / 2 times ─────────

-- 11a. O administrador do time liga o modo 2 times · esperado: true
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_manager('TEAM_ID', 'MEMBER_ID', true);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.set_lineup_two('TEAM_ID', true);
select lineup_two as modo_2_times from public.teams where id = 'TEAM_ID';
rollback;

-- 11b. O administrador do time tenta ligar a chave das notas (só dono e admin) · esperado: ERRO 42501 (forbidden)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'OWNER_ID', 'role', 'authenticated')::text, true);
select public.set_team_manager('TEAM_ID', 'MEMBER_ID', true);
select set_config('request.jwt.claims', json_build_object('sub', 'MEMBER_ID', 'role', 'authenticated')::text, true);
select public.set_team_ratings_visible('TEAM_ID', true);
rollback;


-- ───────── Ajustes da revisão (20261219000000_ajustes_admin.sql) ─────────

-- 12a. Pré-voo da 20261219000000_ajustes_admin.sql · só lê · esperado: a primeira linha diz "PODE APLICAR a 20261219000000_ajustes_admin.sql."
--      (qualquer outra primeira linha diz o que fazer antes; a própria 20261219000000 recusa ser colada duas vezes)
with estado as (
  select to_regclass('public.blocked_users') is not null as admin,
         coalesce((select p.prosrc ~ 'is_team_manager\(' and p.prosrc ~ 'for update' from pg_proc p
                    where p.oid = to_regprocedure('public.set_lineup_two(uuid,boolean)')), false) as modo_novo,
         exists (select 1 from pg_trigger where tgrelid = 'public.team_members'::regclass
                    and tgname = 'lock_member_ratings' and not tgisinternal) as ajustes
)
select 1 as ordem, 'O que fazer agora' as item,
       case when ajustes then 'JÁ APLICADA. Não cole de novo a 20261219000000_ajustes_admin.sql.'
            when not admin then 'Aplique primeiro a 20261217100000_admin.sql e a 20261218000000_modo_dois_times.sql e rode este bloco de novo.'
            when not modo_novo then 'Cole a 20261218000000_modo_dois_times.sql (a versão nova) e rode este bloco de novo.'
            else 'PODE APLICAR a 20261219000000_ajustes_admin.sql.' end as resultado
  from estado
union all select 2, '20261217100000_admin.sql', case when admin then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 3, '20261218000000_modo_dois_times.sql (versão nova)', case when modo_novo then 'aplicada' else 'FALTA APLICAR' end from estado
union all select 4, '20261219000000_ajustes_admin.sql', case when ajustes then 'aplicada' else 'ainda não aplicada' end from estado
order by ordem;

-- 12b. Conferência da 20261219000000_ajustes_admin.sql, DEPOIS dela · só lê · esperado: uma linha só, "TUDO CERTO"
--      (toda outra linha diz o que ficou de fora: bloqueio que aceita nulo, busca que não junta acento solto,
--      revogar convite sem o limite de data ou repetido, trava de notas (ao sair do time ou ao dar nota) que falta,
--      desligada ou aberta demais)
with problemas as (
  select 1 as ordem, 'set_user_blocked ainda aceita valor nulo' as problema
   where not coalesce((select p.prosrc ~ 'p_blocked is null' from pg_proc p
                        where p.oid = to_regprocedure('public.set_user_blocked(uuid,boolean)')), false)
  union all
  select 2, 'plain_text não junta acento solto e acento composto'
   where public.plain_text('Joa' || U&'\0303' || 'o') is distinct from 'joao'
      or public.plain_text('JOÃO Ção') is distinct from 'joao cao'
  union all
  select 3, 'admin_revoke_invites sem p_before, ou com mais de uma versão'
   where (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname = 'admin_revoke_invites') <> 1
      or not coalesce((select p.proargnames @> array['p_before'] from pg_proc p
                        where p.oid = to_regprocedure('public.admin_revoke_invites(uuid,text,timestamptz)')), false)
  union all
  select 4, 'gatilho lock_member_ratings ausente ou desligado em team_members'
   where not exists (select 1 from pg_trigger where tgrelid = 'public.team_members'::regclass
                        and tgname = 'lock_member_ratings' and tgenabled = 'O' and not tgisinternal)
  union all
  select 5, 'lock_member_ratings pode ser chamada por quem não é o banco'
   where exists (select 1 from pg_proc p where p.oid = to_regproc('public.lock_member_ratings')
                    and (has_function_privilege('anon', p.oid, 'execute')
                         or has_function_privilege('authenticated', p.oid, 'execute')))
  union all
  select 6, 'gatilho lock_rating_team ausente ou desligado em peer_ratings'
   where not exists (select 1 from pg_trigger where tgrelid = 'public.peer_ratings'::regclass
                        and tgname = 'lock_rating_team' and tgenabled = 'O' and not tgisinternal)
  union all
  select 7, 'lock_rating_team pode ser chamada por quem não é o banco'
   where exists (select 1 from pg_proc p where p.oid = to_regproc('public.lock_rating_team')
                    and (has_function_privilege('anon', p.oid, 'execute')
                         or has_function_privilege('authenticated', p.oid, 'execute')))
)
select ordem, problema as resultado from problemas
union all
select 0, 'TUDO CERTO' where not exists (select 1 from problemas)
order by ordem;
