-- Protótipo de 2026-12-25: convidados e prioridade do mensalista na mesma fila (fases 13 e 16). Não é migration.
-- Roda num Postgres local já semeado e desfaz tudo no fim (rollback). Nunca no banco hospedado.
begin;
-- protótipo: convidados + prioridade do mensalista numa fila só
create table g_guest(id uuid primary key default gen_random_uuid(), game_id uuid, name text, answer text, queue bigint not null default nextval(pg_get_serial_sequence('team_game_players','queue')));
alter table team_games add priority_until timestamptz;
alter table team_game_players add regular boolean not null default false, add answered_at timestamptz not null default now();
create function game_queue_full(p_game uuid) returns table(user_id uuid,guest_id uuid,answer text,place int,wait int) language sql stable as $$
 with g as (select x.id,x.priority_until pu, s.line,s.goal from team_games x cross join lateral game_spots(x.id) s where x.id=p_game),
 a as (select p.user_id,null::uuid guest_id,p.queue,case when g.goal=0 then 'line' else p.answer end list,
         case when g.pu is null or (p.regular and p.answered_at<g.pu) then 0 else 1 end tier from team_game_players p, g where p.game_id=g.id and p.answer<>'out'
       union all select null,q.id,q.queue,case when g.goal=0 then 'line' else q.answer end,case when g.pu is null then 0 else 1 end from g_guest q,g where q.game_id=g.id),
 r as (select a.*,row_number() over(partition by list order by tier,queue)::int place,row_number() over(partition by list,tier order by queue)::int tp from a)
 select r.user_id,r.guest_id,r.list,r.place,
  case when g.pu is not null and now()<g.pu and r.tier=1 then greatest(r.tp, r.place-case when r.list='goal' then g.goal else g.line end)
       else greatest(0,r.place-case when r.list='goal' then g.goal else g.line end) end from r,g $$;
\set gid '''20000000-0000-4000-8000-000000000009'''
select 'sem convidado/prioridade, linhas diferentes da fila atual:', count(*) from (select user_id,answer,place,wait from game_queue(:gid) except select user_id,answer,place,wait from game_queue_full(:gid)) d;
update team_games set reserves=1, starts_at=now()+interval '2 day' where id=:gid; -- 9 na linha, 8 confirmados
insert into g_guest(game_id,name,answer) values(:gid,'Beto','line'),(:gid,'Nando','line');
select '2 convidados p/ 1 vaga', guest_id is not null conv,wait,count(*) from game_queue_full(:gid) where answer='line' group by 2,3 order by 3;
insert into team_game_players(game_id,team_id,user_id,answer,regular,answered_at) select :gid,'10000000-0000-4000-8000-000000000001',user_id,'line',true,now() from team_members where right(user_id::text,2)='01';
update team_game_players set regular=true where game_id=:gid;
update team_games set priority_until=now()+interval '1 day' where id=:gid;
select 'antes do prazo', guest_id is not null conv,wait,count(*) from game_queue_full(:gid) where answer='line' group by 2,3 order by 3;
update team_games set priority_until=now() where id=:gid; update team_game_players set answered_at=now()-interval '1h' where game_id=:gid;
select 'depois do prazo', guest_id is not null conv,wait,count(*) from game_queue_full(:gid) where answer='line' group by 2,3 order by 3;
update team_games set priority_until=null where id=:gid;
select 'se a regra só sumisse no prazo', guest_id is not null conv,wait,count(*) from game_queue_full(:gid) where answer='line' group by 2,3 order by 3;
rollback;
